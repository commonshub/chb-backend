/**
 * Short links to share a pass: https://commonshub.brussels/booking/<code> instead of the pass
 * page with the whole signed door link in its fragment. The website only forwards the code here
 * (GET /p/<code>), and this answers with a redirect to the full pass page: the signed link never
 * reaches the website's server (it stays in the fragment, as before).
 *
 * Kept in DATA_DIR/short-links.json until a week after the pass ends.
 */

import { getEnv } from "./utils.ts";

export const SHORT_LINK_BASE = "https://commonshub.brussels/booking";
const ALPHABET = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/l/I
const LENGTH = 8;
const KEEP_AFTER_MS = 7 * 24 * 3600_000;
export const CODE_RE = /^[A-Za-z0-9]{6,8}$/;

type Entry = { url: string; expiresAt: string };
const file = () => `${getEnv("DATA_DIR") || "/data"}/short-links.json`;

let lock: Promise<unknown> = Promise.resolve();

async function load(): Promise<Record<string, Entry>> {
  try {
    return JSON.parse(await Deno.readTextFile(file()));
  } catch {
    return {};
  }
}

function newCode(taken: Record<string, Entry>): string {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(LENGTH));
    const code = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
    if (!taken[code]) return code;
  }
}

/** A short link to `url`, working until a week after `until`. On any failure, the full url. */
export function shortLink(url: string, until: Date, now = new Date()): Promise<string> {
  if (url.startsWith(`${SHORT_LINK_BASE}/`)) return Promise.resolve(url);
  const run = lock.then(async () => {
    const all = await load();
    for (const [k, e] of Object.entries(all)) if (new Date(e.expiresAt).getTime() < now.getTime()) delete all[k];
    const code = newCode(all);
    all[code] = { url, expiresAt: new Date(until.getTime() + KEEP_AFTER_MS).toISOString() };
    const path = file();
    await Deno.writeTextFile(`${path}.tmp`, JSON.stringify(all));
    await Deno.rename(`${path}.tmp`, path);
    return `${SHORT_LINK_BASE}/${code}`;
  });
  lock = run.catch(() => {});
  return run.catch((e) => {
    console.error("[short-links] could not shorten, sharing the full link:", e);
    return url;
  });
}

/** Door links (one per occurrence, null when none could be made), each short until its occurrence ends. */
export const shortLinks = (links: (string | null)[], ends: Date[]): Promise<(string | null)[]> =>
  Promise.all(links.map((l, i) => (l ? shortLink(l, ends[i] ?? ends[ends.length - 1]) : Promise.resolve(null))));

/**
 * Where to send a code's visitor: its link, and for a pass page the code too (`s=` in the
 * fragment), so the page can show the short address in the browser instead of the long one.
 */
export function redirectFor(code: string, url: string): string {
  return url.includes("#") ? `${url}&s=${code}` : url;
}

/** Where a code leads, or null (unknown or expired). */
export async function resolveShortLink(code: string, now = new Date()): Promise<string | null> {
  if (!CODE_RE.test(code)) return null;
  const e = (await load())[code];
  return e && new Date(e.expiresAt).getTime() >= now.getTime() ? e.url : null;
}

/** What a pass link is, for a link preview: no names, no signature, nothing to open the door with. */
export interface PassSummary {
  kind: "coworking" | "room";
  /** Coworking: "half-day" or "day". */
  length?: "half-day" | "day";
  room?: string;
  /** Unix seconds, and minutes: the booking itself (the door opens a little before and after). */
  startTime: number;
  duration: number;
}

/** The summary of a pass page url (/pass#…), or null for anything else (a door link, a shift). */
export function passSummary(url: string): PassSummary | null {
  const i = url.indexOf("#");
  if (i < 0 || !/\/pass\/?$/.test(url.slice(0, i).replace(/\?.*$/, ""))) return null;
  const q = new URLSearchParams(url.slice(i + 1));
  const startTime = Number(q.get("startTime")), duration = Number(q.get("duration"));
  if (!Number.isFinite(startTime) || !(duration > 0)) return null;
  if (q.get("pass") === "room") return { kind: "room", room: (q.get("room") || "A room").slice(0, 80), startTime, duration };
  return { kind: "coworking", length: q.get("pass") === "day" ? "day" : "half-day", startTime, duration };
}
