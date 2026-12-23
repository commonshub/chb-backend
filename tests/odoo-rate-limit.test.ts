import { assertEquals, assertRejects } from "jsr:@std/assert";
import { _setOdooPause, odooFromEnv } from "../src/lib/odoo.ts";
import { euroHistory, personContacts } from "../src/lib/euro-history.ts";

Deno.env.set("ODOO_URL", "https://x.odoo.test");
Deno.env.set("ODOO_DB", "x");
Deno.env.set("ODOO_API_KEY", "k");
const tooFast = () => new Response("<html>Rate limit exceeded</html>", { status: 429 });

Deno.test("Odoo: a call refused for coming too fast is asked again, a few at a time", async () => {
  _setOdooPause(() => Promise.resolve());
  let calls = 0, open = 0, most = 0;
  const fetcher = async () => {
    const n = ++calls;
    most = Math.max(most, ++open);
    await new Promise((r) => setTimeout(r, 1));
    open--;
    return n <= 5 ? tooFast() : new Response("[1]");
  };
  const odoo = odooFromEnv(fetcher as typeof fetch);
  const all = await Promise.all(Array.from({ length: 12 }, () => odoo("res.partner", "search")));
  assertEquals(all, Array.from({ length: 12 }, () => [1]));
  assertEquals(calls, 17);
  assertEquals(most, 4);
  _setOdooPause();
});

Deno.test("Odoo: still refused after the last try is an error; another error is not tried again", async () => {
  _setOdooPause(() => Promise.resolve());
  let calls = 0;
  await assertRejects(() => odooFromEnv((() => (calls++, Promise.resolve(tooFast()))) as typeof fetch)("a", "b"));
  assertEquals(calls, 5);
  calls = 0;
  await assertRejects(() => odooFromEnv((() => (calls++, Promise.resolve(new Response("no", { status: 500 })))) as typeof fetch)("a", "b"));
  assertEquals(calls, 1);
  _setOdooPause();
});

Deno.test("personContacts: a contact ticked as a company counts only when nothing else is theirs", async () => {
  const contacts = (rows: unknown[], linked: unknown[] = []) => ((_m: string, _f: string, a: { domain: unknown[][] }) => Promise.resolve(a.domain[0][0] === "email" ? rows : linked)) as never;
  const company = { id: 155, email: "Ann@x.org", is_company: true };
  assertEquals(await personContacts(contacts([company]), { email: "ann@x.org" }), [155]);
  assertEquals(await personContacts(contacts([company, { id: 7, email: "ann@x.org", is_company: false }]), { email: "ann@x.org" }), [7]);
  assertEquals(await personContacts(contacts([company], [{ id: 9 }]), { email: "ann@x.org", discordId: "12345" }), [9]);
});

Deno.test("euroHistory: says when a source couldn't be read", async () => {
  let failed = 0;
  assertEquals(await euroHistory((() => Promise.reject(new Error("down"))) as never, { email: "a@x.org", stripe: false }, () => failed++), []);
  assertEquals(failed, 1);
});
