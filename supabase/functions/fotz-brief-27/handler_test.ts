import { assertEquals } from "jsr:@std/assert@1";
import { createHandler } from "./handler.ts";

// Offline: the CRM call is a stub and the test needs no network permission.
const id = "0b9f2c1e-5a43-4a53-9d1f-0c7f5b0a2701";
const valid = {
  submission_id: id, offer_id: "WWW_6000", name: "Offline", email: "offline@example.invalid",
  company: "Offline", phone: "", budget: "od 6000 zł", timing: "30 dni", goal: "Nowa strona",
  landing_page: "https://fotz.pl/brief", utm_source: "google", utm_medium: "cpc",
  utm_campaign: "fotz_2701_search_www", utm_content: "", utm_term: "",
  consent_ads: false, gclid: "G1", fbclid: "F1", website: "",
};
const saved = { success: true, event_id: "e", lead_id: "private-lead", new_lead: true };

function setup(crm: () => Response | Promise<Response> = () => Response.json(saved, { status: 201 })) {
  // deno-lint-ignore no-explicit-any
  const calls: { url: string; headers: Headers; body: any }[] = [];
  const handler = createHandler({
    env: (name) => ({ SUPABASE_URL: "https://offline.invalid", CRM_WEBHOOK_SECRET: "offline-secret" })[name],
    now: () => Date.UTC(2027, 0, 1),
    fetch: (url, init) => {
      calls.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      return Promise.resolve(crm());
    },
  });
  const send = (patch: Record<string, unknown> = {}, headers: Record<string, string> = {}, method = "POST") =>
    handler(new Request("https://offline.invalid/fotz-brief-27", {
      method,
      headers: { origin: "https://fotz.pl", "content-type": "application/json", ...headers },
      body: method === "POST" ? JSON.stringify({ ...valid, ...patch }) : undefined,
    }));
  return { send, calls };
}

Deno.test("confirmed save returns only the agreed fields and forwards the CRM contract", async () => {
  const { send, calls } = setup();
  const response = await send();
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { success: true, submission_id: id, duplicate: false });
  const [{ url, headers, body }] = calls;
  assertEquals(url, "https://offline.invalid/functions/v1/crm-webhook");
  assertEquals(headers.get("idempotency-key"), `brief27-${id}`);
  assertEquals(headers.get("x-webhook-secret"), "offline-secret");
  assertEquals(body.event_type, "lead.captured");
  assertEquals(body.source.provider, "fotz_brief27");
  assertEquals(body.offer_id, "WWW_6000");
  assertEquals(body.custom_fields.budget, "od 6000 zł");
  assertEquals(body.consent.marketing, false);
});

Deno.test("confirmed duplicate is reported as duplicate", async () => {
  const { send } = setup(() => Response.json({ ...saved, duplicate_event: true }));
  assertEquals(await (await send()).json(), { success: true, submission_id: id, duplicate: true });
});

Deno.test("channel needs an exact campaign and a matching offer", async () => {
  const cases: [string, string, string][] = [
    ["fotz_2701_search_www", "WWW_6000", "google_ads"],
    ["fotz_2701_meta_www", "WWW_6000", "meta_ads"],
    ["fotz_2701_search_www", "WWW_2000", "google_ads"],
    ["fotz_2701_meta_www", "WWW_2000", "meta_ads"],
    ["fotz_2701_meta_video", "VIDEO_4990", "meta_ads"],
    ["fotz_2701_meta_video", "WWW_6000", "website"],
    ["fotz_2701_meta_video", "WWW_2000", "website"],
    ["fotz_2701_search_www", "VIDEO_4990", "website"],
    ["FOTZ_2701_META_WWW", "WWW_6000", "website"],
    ["constructor", "WWW_6000", "website"],
    ["", "WWW_6000", "website"],
  ];
  const { send, calls } = setup();
  for (const [index, [utm_campaign, offer_id]] of cases.entries()) {
    await send({ utm_campaign, offer_id }, { "cf-connecting-ip": String(index) });
  }
  assertEquals(calls.map((call) => call.body.source.channel), cases.map((item) => item[2]));
});

Deno.test("WWW_2000 forwards new budget ranges unchanged with no marketing consent", async () => {
  for (const budget of ["2 000–3 000 zł", "2–3 tys. zł", "2000 zł netto", "1999 zł"]) {
    const { send, calls } = setup();
    const response = await send({ offer_id: "WWW_2000", budget });
    assertEquals(response.status, 200);
    assertEquals(calls.length, 1);
    assertEquals(calls[0].body.offer_id, "WWW_2000");
    assertEquals(calls[0].body.custom_fields.budget, budget);
    assertEquals(calls[0].body.source.channel, "google_ads");
    assertEquals(calls[0].body.consent.marketing, false);
  }
});

Deno.test("click identifiers are forwarded only with advertising consent", async () => {
  const { send, calls } = setup();
  await send();
  await send({ consent_ads: true });
  assertEquals([calls[0].body.attribution.gclid, calls[0].body.attribution.fbclid], [undefined, undefined]);
  assertEquals([calls[1].body.attribution.gclid, calls[1].body.attribution.fbclid], ["G1", "F1"]);
});

Deno.test("invalid submissions are rejected without reaching the CRM", async () => {
  const { send, calls } = setup();
  const patches: Record<string, unknown>[] = [
    { website: "bot" }, { submission_id: "1" }, { offer_id: "WWW_1" }, { email: "x" }, { name: "  " },
    { company: undefined }, { goal: "x".repeat(1001) }, { consent_ads: "true" }, { phone: "abc" },
    { landing_page: "https://fotz.pl/?a=1" }, { landing_page: "https://fotz.pl.evil.pl/" },
    { landing_page: "http://fotz.pl/" }, { landing_page: "javascript:alert(1)" },
  ];
  for (const [index, patch] of patches.entries()) {
    const response = await send(patch, { "cf-connecting-ip": String(index) });
    assertEquals(response.status, 400, JSON.stringify(patch).slice(0, 80));
    assertEquals(await response.json(), { success: false });
  }
  assertEquals((await send({ goal: "x".repeat(17_000) })).status, 413);
  assertEquals((await send({}, { "content-type": "text/plain" })).status, 415);
  assertEquals((await send({}, {}, "GET")).status, 405);
  assertEquals(calls.length, 0);
});

Deno.test("only the three agreed origins are allowed", async () => {
  const { send, calls } = setup();
  for (const origin of ["https://fotz.pl", "https://www.fotz-studio.pl", "https://fotz-studio.pl"]) {
    const response = await send({}, { origin }, "OPTIONS");
    assertEquals([response.status, response.headers.get("access-control-allow-origin")], [204, origin]);
  }
  for (const origin of ["https://www.fotz.pl", "http://fotz.pl", "null"]) {
    const response = await send({}, { origin });
    assertEquals([response.status, response.headers.get("access-control-allow-origin")], [403, null]);
  }
  assertEquals(calls.length, 0);
});

Deno.test("unconfirmed CRM results return an error without details", async () => {
  const results: (() => Response | Promise<Response>)[] = [
    () => Response.json({ success: false, error: "EVENT_PROCESSING", event_id: "e" }, { status: 409 }),
    () => Response.json({ success: true, event_id: "e" }),
    () => new Response("ok"),
    () => Promise.reject(new Error("private details")),
  ];
  for (const result of results) {
    const response = await setup(result).send();
    assertEquals(response.status, 502);
    assertEquals(await response.json(), { success: false });
  }
});

Deno.test("the eleventh submission from one client in ten minutes is refused", async () => {
  const { send, calls } = setup();
  for (let i = 0; i < 10; i++) assertEquals((await send()).status, 200);
  assertEquals((await send()).status, 429);
  assertEquals(calls.length, 10);
});
