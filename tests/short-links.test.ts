import { expect } from "@std/expect/expect";
import { CODE_RE, resolveShortLink, shortLink } from "../src/lib/short-links.ts";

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
