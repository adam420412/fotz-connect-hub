import { z } from "npm:zod@3.25.76";

const ALLOWED_ORIGINS = new Set([
  "https://fotz.pl",
  "https://www.fotz-studio.pl",
  "https://fotz-studio.pl",
]);

const MAX_BODY_BYTES = 16_000;
const WINDOW_MS = 10 * 60_000;
const MAX_PER_CLIENT = 10;
const MAX_FORWARDED = 60;
const MAX_TRACKED_CLIENTS = 5_000;
const FORWARD_TIMEOUT_MS = 20_000;

const CAMPAIGNS: Readonly<Record<string, { channel: string; offers: readonly string[] }>> = {
  fotz_2701_search_www: { channel: "google_ads", offers: ["WWW_2000", "WWW_6000"] },
  fotz_2701_meta_www: { channel: "meta_ads", offers: ["WWW_2000", "WWW_6000"] },
  fotz_2701_meta_video: { channel: "meta_ads", offers: ["VIDEO_4990"] },
};

// Control, zero-width and text-direction characters have no place in plain text.
// deno-lint-ignore no-control-regex
const HIDDEN_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const singleLine = (value: string) => value.replace(HIDDEN_CHARS, "").replace(/\s+/g, " ").trim();
const multiLine = (value: string) => value.replace(HIDDEN_CHARS, "").replace(/\r\n?/g, "\n").trim();

const required = (max: number) =>
  z.string().max(max).transform(singleLine).pipe(z.string().min(1));
const optional = (max: number) =>
  z.string().max(max).nullish().transform((value) => singleLine(value ?? "") || null);

const isAllowedLandingPage = (value: string): boolean => {
  if (/[?#\\\s]/.test(value)) return false;
  try {
    const url = new URL(value);
    return ALLOWED_ORIGINS.has(url.origin) && !url.username && !url.password;
  } catch {
    return false;
  }
};

const BriefSchema = z.object({
  submission_id: z.string().uuid().transform((value) => value.toLowerCase()),
  offer_id: z.enum(["WWW_2000", "WWW_6000", "VIDEO_4990"]),
  name: required(120),
  email: z.string().trim().max(254).email().transform((value) => value.toLowerCase()),
  company: required(200),
  phone: optional(40).refine((value) => {
    if (value === null) return true;
    const digits = value.replace(/\D/g, "").length;
    return /^[+\d\s().-]+$/.test(value) && digits >= 7 && digits <= 15;
  }),
  budget: required(120),
  timing: required(120),
  goal: z.string().max(1000).transform(multiLine).pipe(z.string().min(1)),
  decision_role: optional(120),
  landing_page: z.string().max(500).refine(isAllowedLandingPage),
  utm_source: optional(200),
  utm_medium: optional(200),
  utm_campaign: optional(200),
  utm_content: optional(200),
  utm_term: optional(200),
  consent_ads: z.boolean(),
  gclid: optional(300),
  fbclid: optional(300),
  website: z.literal("").nullish(),
});

type Brief = z.infer<typeof BriefSchema>;

const QUICK_ORIGIN = "https://fotz.pl";

const SEGMENTS = {
  local: "usługi lokalne",
  products: "sprzedaż produktów",
  b2b: "usługi dla firm (B2B)",
} as const;

const REELS: Readonly<Record<string, string>> = {
  venon01: "Instagram • VENON 01 – od rolki do wyceny",
  venon02: "Instagram • VENON 02 – wybór wzoru",
  venon03: "Instagram • VENON 03 – cena strony",
};

const QuickSchema = z.object({
  form_variant: z.literal("quick_www"),
  submission_id: BriefSchema.shape.submission_id,
  offer_id: z.literal("WWW_2000"),
  landing_page: z.literal("https://fotz.pl/wycena-strony-firmowej/"),
  segment: z.enum(["local", "products", "b2b"]),
  phone: optional(40).refine((value) => {
    if (value === null) return true;
    const digits = value.replace(/\D/g, "").length;
    return /^\+?[\d\s().-]+$/.test(value) && digits >= 9 && digits <= 15;
  }),
  // A blank value counts as omitted, as in the full brief.
  email: optional(254).pipe(BriefSchema.shape.email.nullable()),
  utm_source: BriefSchema.shape.utm_source,
  utm_medium: BriefSchema.shape.utm_medium,
  utm_campaign: BriefSchema.shape.utm_campaign,
  utm_content: BriefSchema.shape.utm_content,
  utm_term: BriefSchema.shape.utm_term,
  consent_ads: BriefSchema.shape.consent_ads,
  gclid: BriefSchema.shape.gclid,
  fbclid: BriefSchema.shape.fbclid,
  website: z.literal(""),
}).refine((value) => (value.phone === null) !== (value.email === null));

type QuickBrief = z.infer<typeof QuickSchema>;

const channelFor = (brief: Brief | QuickBrief): string => {
  const campaign = brief.utm_campaign && Object.hasOwn(CAMPAIGNS, brief.utm_campaign)
    ? CAMPAIGNS[brief.utm_campaign]
    : null;
  return campaign?.offers.includes(brief.offer_id) ? campaign.channel : "website";
};

const attributionFor = (brief: Brief | QuickBrief) => ({
  utm_source: brief.utm_source,
  utm_medium: brief.utm_medium,
  utm_campaign: brief.utm_campaign,
  utm_content: brief.utm_content,
  utm_term: brief.utm_term,
  landing_page: brief.landing_page,
  // Click identifiers leave this function only with advertising consent.
  ...(brief.consent_ads ? { gclid: brief.gclid, fbclid: brief.fbclid } : {}),
});

const toQuickCrmEvent = (brief: QuickBrief, now: number) => {
  // Only the complete, exact set of UTM values identifies an organic reel.
  const reel = brief.utm_source === "instagram"
      && brief.utm_medium === "organic_social"
      && brief.utm_campaign === "fotz_venon_www"
      && brief.utm_content && Object.hasOwn(REELS, brief.utm_content)
    ? brief.utm_content
    : null;
  const segment = SEGMENTS[brief.segment];
  const goal = `Wycena strony firmowej, typ działalności: ${segment}`;

  return {
    event_type: "lead.captured",
    occurred_at: new Date(now).toISOString(),
    source: {
      provider: "fotz_brief27",
      channel: channelFor(brief),
      detail: `fotz-brief-27:${brief.offer_id}${reel ? `:instagram:${reel}` : ""}`,
      external_event_id: brief.submission_id,
    },
    offer_id: brief.offer_id,
    form_name: "fotz-brief-27:quick_www",
    contact: {
      name: `Wycena WWW – ${segment}`,
      email: brief.email,
      phone: brief.phone,
      company: null,
    },
    custom_fields: { budget: null, timing: null, goal, decision_role: null },
    message: [
      reel ? REELS[reel] : null,
      `Szybka wycena WWW: ${brief.offer_id}`,
      `Typ działalności: ${segment}`,
      "Cena i budżet: nie podane przez klienta",
    ].filter(Boolean).join("\n"),
    attribution: attributionFor(brief),
    consent: { marketing: false, ad_user_data: brief.consent_ads },
  };
};

const toCrmEvent = (brief: Brief, now: number) => {
  return {
    event_type: "lead.captured",
    occurred_at: new Date(now).toISOString(),
    source: {
      provider: "fotz_brief27",
      channel: channelFor(brief),
      detail: `fotz-brief-27:${brief.offer_id}`,
      external_event_id: brief.submission_id,
    },
    offer_id: brief.offer_id,
    form_name: "fotz-brief-27",
    contact: {
      name: brief.name,
      email: brief.email,
      phone: brief.phone,
      company: brief.company,
    },
    custom_fields: {
      budget: brief.budget,
      timing: brief.timing,
      goal: brief.goal,
      decision_role: brief.decision_role,
    },
    message: [
      `Brief FOTZ 27: ${brief.offer_id}`,
      `Cel: ${brief.goal}`,
      `Budżet: ${brief.budget}`,
      `Termin: ${brief.timing}`,
      brief.decision_role ? `Rola w decyzji: ${brief.decision_role}` : null,
    ].filter(Boolean).join("\n"),
    attribution: attributionFor(brief),
    consent: { marketing: false, ad_user_data: brief.consent_ads },
  };
};

const readBody = async (req: Request): Promise<string | null> => {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
};

type Dependencies = {
  env: (name: string) => string | undefined;
  fetch: typeof fetch;
  now: () => number;
};

export const createHandler = ({ env, fetch, now }: Dependencies) => {
  // Limits live in instance memory: they reset with the instance and are not shared.
  const hits = new Map<string, { count: number; resetAt: number }>();
  const exceeds = (key: string, limit: number): boolean => {
    const time = now();
    const current = hits.get(key);
    if (current && current.resetAt > time) {
      current.count += 1;
      return current.count > limit;
    }
    if (hits.size >= MAX_TRACKED_CLIENTS) {
      for (const [key, entry] of hits) if (entry.resetAt <= time) hits.delete(key);
      if (hits.size >= MAX_TRACKED_CLIENTS) return true;
    }
    hits.set(key, { count: 1, resetAt: time + WINDOW_MS });
    return false;
  };

  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin");
    const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : null;
    const headers: Record<string, string> = {
      "Vary": "Origin",
      "Cache-Control": "no-store",
      ...(allowedOrigin ? {
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      } : {}),
    };
    const reply = (status: number, body: Record<string, unknown> = { success: false }) =>
      new Response(JSON.stringify(body), {
        status,
        headers: {
          ...headers,
          "Content-Type": "application/json",
          ...(status === 429 ? { "Retry-After": String(WINDOW_MS / 1000) } : {}),
        },
      });

    if (!allowedOrigin) return reply(403);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (req.method !== "POST") return reply(405);

    const client = req.headers.get("cf-connecting-ip")
      ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim()
      ?? "unknown";
    if (exceeds(`client:${client}`, MAX_PER_CLIENT)) return reply(429);

    const contentType = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") return reply(415);

    try {
      const raw = await readBody(req);
      if (raw === null) return reply(413);

      let input: unknown;
      try {
        input = JSON.parse(raw);
      } catch {
        return reply(400);
      }
      let event: ReturnType<typeof toCrmEvent> | ReturnType<typeof toQuickCrmEvent>;
      if ((input as { form_variant?: unknown } | null)?.form_variant === "quick_www") {
        if (allowedOrigin !== QUICK_ORIGIN) return reply(403);
        const parsed = QuickSchema.safeParse(input);
        if (!parsed.success) return reply(400);
        event = toQuickCrmEvent(parsed.data, now());
      } else {
        const parsed = BriefSchema.safeParse(input);
        if (!parsed.success) return reply(400);
        event = toCrmEvent(parsed.data, now());
      }
      const submissionId = event.source.external_event_id;

      if (exceeds("forwarded", MAX_FORWARDED)) return reply(429);

      const baseUrl = env("SUPABASE_URL");
      const secret = env("CRM_WEBHOOK_SECRET");
      if (!baseUrl || !secret) return reply(503);

      const response = await fetch(`${baseUrl}/functions/v1/crm-webhook`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": secret,
          "idempotency-key": `brief27-${submissionId}`,
        },
        body: JSON.stringify(event),
      });
      const result = await response.json().catch(() => null);
      // Only a stored event linked to a lead counts as a confirmed save.
      if (!response.ok || result?.success !== true || !result.event_id || !result.lead_id) {
        console.error("[fotz-brief-27] save not confirmed", { status: response.status });
        return reply(502);
      }
      return reply(200, {
        success: true,
        submission_id: submissionId,
        duplicate: result.duplicate_event === true,
      });
    } catch (error) {
      console.error("[fotz-brief-27] failed", { error: error instanceof Error ? error.name : "unknown" });
      return reply(502);
    }
  };
};
