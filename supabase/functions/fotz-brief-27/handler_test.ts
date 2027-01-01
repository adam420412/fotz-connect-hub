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
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    handler(new Request("https://offline.invalid/fotz-brief-27", {
      method: "POST",
      headers: { origin: "https://fotz.pl", "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }));
  const send = (patch: Record<string, unknown> = {}, headers: Record<string, string> = {}, method = "POST") =>
    handler(new Request("https://offline.invalid/fotz-brief-27", {
      method,
      headers: { origin: "https://fotz.pl", "content-type": "application/json", ...headers },
      body: method === "POST" ? JSON.stringify({ ...valid, ...patch }) : undefined,
    }));
  return { send, post, calls };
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

const quick = {
  form_variant: "quick_www", offer_id: "WWW_2000", submission_id: id, segment: "local",
  landing_page: "https://fotz.pl/wycena-strony-firmowej/", phone: "+48 600 700 800",
  website: "", consent_ads: false,
};
const reel = {
  utm_source: "instagram", utm_medium: "organic_social", utm_campaign: "fotz_venon_www", utm_content: "venon01",
};

Deno.test("quick form without UTM saves only what the client gave", async () => {
  const { post, calls } = setup();
  const response = await post(quick);
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { success: true, submission_id: id, duplicate: false });
  const [{ headers, body }] = calls;
  assertEquals(headers.get("idempotency-key"), `brief27-${id}`);
  assertEquals(headers.get("x-webhook-secret"), "offline-secret");
  assertEquals(body.contact, {
    name: "Wycena WWW – usługi lokalne", email: null, phone: "+48 600 700 800", company: null,
  });
  assertEquals(body.custom_fields, {
    budget: null, timing: null, decision_role: null,
    goal: "Wycena strony firmowej, typ działalności: usługi lokalne",
  });
  assertEquals([body.source.channel, body.source.detail], ["website", "fotz-brief-27:WWW_2000"]);
  assertEquals(body.attribution.landing_page, quick.landing_page);
  assertEquals(body.consent, { marketing: false, ad_user_data: false });
});

Deno.test("quick form accepts an email instead of a phone and names each segment", async () => {
  const { post, calls } = setup();
  const names = { local: "usługi lokalne", products: "sprzedaż produktów", b2b: "usługi dla firm (B2B)" };
  for (const [segment, label] of Object.entries(names)) {
    assertEquals((await post({ ...quick, segment, phone: undefined, email: "Jan@Example.invalid" })).status, 200);
    const { body } = calls.at(-1)!;
    assertEquals([body.contact.name, body.contact.email, body.contact.phone],
      [`Wycena WWW – ${label}`, "jan@example.invalid", null]);
    assertEquals(body.message.includes(label) && body.custom_fields.goal.includes(label), true);
  }
});

Deno.test("organic reels are recognised only by the complete UTM set", async () => {
  const { post, calls } = setup();
  const titles = {
    venon01: "Instagram • VENON 01 – od rolki do wyceny",
    venon02: "Instagram • VENON 02 – wybór wzoru",
    venon03: "Instagram • VENON 03 – cena strony",
  };
  for (const [utm_content, title] of Object.entries(titles)) {
    await post({ ...quick, ...reel, utm_content });
    const { body } = calls.at(-1)!;
    assertEquals([body.source.channel, body.source.detail],
      ["website", `fotz-brief-27:WWW_2000:instagram:${utm_content}`]);
    assertEquals(body.message.split("\n")[0], title);
    const { utm_source, utm_medium, utm_campaign } = body.attribution;
    assertEquals({ utm_source, utm_medium, utm_campaign, utm_content: body.attribution.utm_content },
      { ...reel, utm_content });
  }
  for (const patch of [
    { utm_source: "facebook" }, { utm_medium: "paid_social" }, { utm_campaign: "other" },
    { utm_content: "venon04" }, { utm_content: "VENON01" }, { utm_content: "constructor" }, { utm_medium: undefined },
  ]) {
    await post({ ...quick, ...reel, ...patch }, { "cf-connecting-ip": "inconsistent" });
    const { body } = calls.at(-1)!;
    assertEquals([body.source.channel, body.source.detail], ["website", "fotz-brief-27:WWW_2000"]);
    assertEquals(body.message.includes("VENON"), false);
  }
  assertEquals(calls.length, 10);
});

Deno.test("quick form keeps paid WWW campaigns and click consent", async () => {
  const { post, calls } = setup();
  for (const [utm_campaign, channel, consent_ads] of [
    ["fotz_2701_search_www", "google_ads", true],
    ["fotz_2701_meta_www", "meta_ads", false],
    ["fotz_2701_meta_video", "website", false],
  ]) {
    await post({ ...quick, utm_campaign, consent_ads, gclid: "G1", fbclid: "F1" });
    const { body } = calls.at(-1)!;
    assertEquals(body.source.channel, channel);
    assertEquals([body.attribution.gclid, body.attribution.fbclid],
      consent_ads ? ["G1", "F1"] : [undefined, undefined]);
  }
});

Deno.test("invalid quick submissions never reach the CRM", async () => {
  const { post, calls } = setup();
  const patches: Record<string, unknown>[] = [
    { phone: undefined }, { email: "jan@example.invalid" }, { phone: "12345678" }, { phone: "1234567890123456" },
    { phone: "600700800 abc" }, { phone: undefined, email: "x" }, { segment: "other" }, { segment: undefined },
    { offer_id: "WWW_6000" }, { submission_id: "1" }, { website: "bot" }, { website: undefined },
    { consent_ads: "true" }, { consent_ads: undefined }, { landing_page: "https://fotz.pl/" },
    { landing_page: "https://fotz.pl/wycena-strony-firmowej/?utm_source=x" },
    // Without the exact variant the full brief validation applies.
    { form_variant: undefined }, { form_variant: "QUICK_WWW" },
  ];
  for (const [index, patch] of patches.entries()) {
    const response = await post({ ...quick, ...patch }, { "cf-connecting-ip": String(index) });
    assertEquals(response.status, 400, JSON.stringify(patch));
    assertEquals(await response.json(), { success: false });
  }
  for (const origin of ["https://www.fotz-studio.pl", "https://fotz-studio.pl"]) {
    assertEquals((await post(quick, { origin })).status, 403);
  }
  assertEquals((await post(null)).status, 400);
  assertEquals(calls.length, 0);
});

Deno.test("quick form reports duplicates and unconfirmed saves like the full brief", async () => {
  const duplicate = setup(() => Response.json({ ...saved, duplicate_event: true }));
  assertEquals(await (await duplicate.post(quick)).json(), { success: true, submission_id: id, duplicate: true });
  const unconfirmed = setup(() => Response.json({ success: true, event_id: "e" }));
  const response = await unconfirmed.post(quick);
  assertEquals([response.status, await response.json()], [502, { success: false }]);
});
