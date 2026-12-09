import { expect } from "@std/expect/expect";
import { CODE_RE, redirectFor, resolveShortLink, shortLink } from "../src/lib/short-links.ts";

Deno.test("a short link leads to the full pass page until a week after the pass", async () => {
  const dir = await Deno.makeTempDir();
  Deno.env.set("DATA_DIR", dir);
  const full = "https://commonshub.brussels/pass#name=Leo&sig=0xabc&pass=room&room=Mush+Room";
  const until = new Date("2026-12-10T12:00:00Z");
  const short = await shortLink(full, until, new Date("2026-12-09T10:00:00Z"));
  expect(short).toMatch(/^https:\/\/commonshub\.brussels\/booking\/[A-Za-z0-9]{8}$/);
  const code = short.split("/").pop()!;
  expect(CODE_RE.test(code)).toBe(true);
  expect(await resolveShortLink(code, new Date("2026-12-10T13:00:00Z"))).toBe(full);
  expect(await resolveShortLink(code, new Date("2026-12-18T13:00:00Z"))).toBe(null);
  expect(await resolveShortLink("nope", new Date())).toBe(null);
  expect(await resolveShortLink("../../etc", new Date())).toBe(null);

  // Many at once: all kept, all different.
  const many = await Promise.all(Array.from({ length: 20 }, (_, i) => shortLink(`${full}&n=${i}`, until, new Date("2026-12-09T10:00:00Z"))));
  expect(new Set(many).size).toBe(20);
  for (const [i, s] of many.entries()) expect(await resolveShortLink(s.split("/").pop()!, new Date("2026-12-09T11:00:00Z"))).toBe(`${full}&n=${i}`);
  await Deno.remove(dir, { recursive: true });
});

Deno.test("a pass page learns its short code (to show it in the address bar); a door link goes as is; short links aren't shortened again", async () => {
  expect(redirectFor("abcdEFGH", "https://commonshub.brussels/pass#name=Leo&sig=0x1")).toBe("https://commonshub.brussels/pass#name=Leo&sig=0x1&s=abcdEFGH");
  expect(redirectFor("abcdEFGH", "https://door.commonshub.brussels/open?sig=0x1")).toBe("https://door.commonshub.brussels/open?sig=0x1");
  expect(await shortLink("https://commonshub.brussels/booking/abcdEFGH", new Date())).toBe("https://commonshub.brussels/booking/abcdEFGH");
});

Deno.test("passSummary: what and when, never who or the signature", async () => {
  const { passSummary } = await import("../src/lib/short-links.ts");
  const url = "https://commonshub.brussels/pass#name=Tree&host=Xavier&reason=guest&timestamp=1&startTime=1796821200&duration=240&pass=half-day&sig=abc";
  const s = passSummary(url);
  if (JSON.stringify(s) !== JSON.stringify({ kind: "coworking", length: "half-day", startTime: 1796821200, duration: 240 })) throw new Error(JSON.stringify(s));
  const room = passSummary("https://commonshub.brussels/pass#name=A&host=B&startTime=1&duration=60&pass=room&room=Ostrom");
  if (room?.kind !== "room" || room.room !== "Ostrom" || "name" in room) throw new Error(JSON.stringify(room));
  if (passSummary("https://door.commonshub.brussels/open?name=x&startTime=1&duration=60") !== null) throw new Error("door link");
});
