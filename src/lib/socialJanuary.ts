import type { Lead, Deal } from "@/hooks/useCRM";
import { related, type Prospect, type RadarData } from "./salesRadar";
import { norm } from "./linkedinCsv";
const offers = {
  targi: {
    name: "Film ze stoiska",
    url: "https://fotz.pl/film-i-fotografia-dla-firm/filmowanie-eventow-poznan/",
    key: "TARGI",
    ask: "nazwę targów i termin",
    question:
      "Co będziecie pokazywać na żywo i który moment warto zachować do rozmów z klientami?",
  },
  meble: {
    name: "Film produktowy dla producenta mebli",
    url: "https://fotz.pl/filmy-produktowe-poznan/",
    key: "MEBLE",
    ask: "link do modelu",
    question: "Co ma zobaczyć klient, czego nie widać na zdjęciu katalogowym?",
  },
  auto: {
    name: "Spot dla motoryzacji",
    url: "https://fotz.pl/film-i-fotografia-dla-firm/filmy-reklamowe/",
    key: "AUTO",
    ask: "model i miasto",
    question: "Promujecie konkretny model, premierę czy cały salon?",
  },
  event: {
    name: "Relacja z wydarzenia",
    url: "https://fotz.pl/film-i-fotografia-dla-firm/filmowanie-eventow-poznan/",
    key: "EVENT",
    ask: "termin i miasto",
    question:
      "Kto będzie oglądał materiał po wydarzeniu i kiedy ma być gotowy?",
  },
  detail: {
    name: "Rolki dla studia detailingu",
    url: "https://fotz.pl/film-i-fotografia-dla-firm/rolki-dla-firm/",
    key: "DETAIL",
    ask: "miasto i usługę",
    question:
      "Możemy pokazać to samo auto przed usługą i po niej w identycznym świetle?",
  },
  log: {
    name: "Film rekrutacyjny dla logistyki",
    url: "https://fotz.pl/film-i-fotografia-dla-firm/film-rekrutacyjny/",
    key: "TRANSPORT",
    ask: "stanowisko i lokalizację bazy",
    question:
      "Co kandydat powinien wiedzieć o typowym dniu pracy przed wysłaniem CV?",
  },
  dom: {
    name: "Prezentacja nieruchomości",
    url: "https://fotz.pl/film-i-fotografia-dla-firm/zdjecia-inwestycji-deweloperskiej/",
    key: "LOKAL",
    ask: "lokalizację i metraż",
    question: "Pokazujemy gotowe wnętrze, otoczenie czy postęp inwestycji?",
  },
  fpv: {
    name: "Przelot FPV po lokalu",
    url: "https://fotz.pl/film-i-fotografia-dla-firm/nagrania-z-drona/",
    key: "FPV",
    ask: "adres lokalu",
    question: "Co gość powinien zobaczyć w jednym przelocie od wejścia?",
  },
  www: {
    name: "Strona dla obiektu",
    url: "https://fotz.pl/strony-internetowe/",
    key: "WWW",
    ask: "adres obecnej strony",
    question: "Jaką czynność ma wykonać klient po wejściu na stronę?",
  },
  produkcja: {
    name: "Strona dla przemysłu",
    url: "https://fotz.pl/strony-internetowe/strony-internetowe-dla-firm-produkcyjnych/",
    key: "KATALOG",
    ask: "link do oferty",
    question: "Które parametry produktu są potrzebne handlowcowi do wyceny?",
  },
  edu: {
    name: "Film dla uczelni",
    url: "https://fotz.pl/film-i-fotografia-dla-firm/film-wizerunkowy-dla-firmy/",
    key: "UCZELNIA",
    ask: "kierunek i termin rekrutacji",
    question:
      "Które zajęcia najlepiej pokazują przyszłym studentom ten kierunek?",
  },
  hotel: {
    name: "Social media dla hotelu",
    url: "https://fotz.pl/social-media-dla-hoteli/",
    key: "HOTEL",
    ask: "link do obiektu",
    question: "Który pakiet pobytowy chcecie teraz promować?",
  },
  beauty: {
    name: "Rolki dla salonu beauty",
    url: "https://fotz.pl/social-media-dla-salonow-beauty/",
    key: "SALON",
    ask: "miasto i zabieg",
    question: "Którą usługę chcecie częściej widzieć w kalendarzu rezerwacji?",
  },
  team: {
    name: "Prezentacja zespołu",
    url: "https://fotz.pl/film-i-fotografia-dla-firm/film-wizerunkowy-dla-firmy/",
    key: "ZESPÓŁ",
    ask: "liczbę osób i miasto",
    question:
      "Gdzie materiał będzie używany i czy potrzebujemy wypowiedzi do kamery?",
  },
  fab: {
    name: "Film z zakładu produkcyjnego",
    url: "https://fotz.pl/filmy-przemyslowe-poznan/",
    key: "HALA",
    ask: "branżę i miasto",
    question: "Który etap produkcji warto pokazać i czego nie możemy nagrywać?",
  },
  food: {
    name: "Rolki dla restauracji",
    url: "https://fotz.pl/social-media-dla-restauracji-poznan/",
    key: "MENU",
    ask: "link do menu",
    question: "Które danie pokażemy od pierwszego składnika do podania?",
  },
};
export const channels = {
  IG: "Instagram",
  YT: "YouTube",
  TT: "TikTok",
  FB: "Facebook",
  LI: "LinkedIn",
};
type Channel = keyof typeof channels;
const campaign = "fotz_2027_01";
const slots: [number, string, Channel, string, keyof typeof offers, string][] =
  [
    [1, "1200", "YT", "Lech Poznań", "event", "vxUpSAfypCI"],
    [1, "1215", "IG", "Dzień meczowy", "event", "-"],
    [1, "1615", "IG", "Maraton", "event", "-"],
    [1, "2015", "IG", "Hotel", "hotel", "-"],
    [2, "0915", "LI", "Enea Stadion · WWW", "www", "-"],
    [2, "1045", "IG", "Fryzjer", "beauty", "-"],
    [2, "1100", "TT", "Destini", "meble", "7724717167320534294"],
    [2, "1515", "IG", "Osiedle", "dom", "-"],
    [2, "1900", "FB", "CUPRA", "auto", "-"],
    [2, "1945", "IG", "Barber", "beauty", "-"],
    [3, "1045", "IG", "Zlot aut", "auto", "-"],
    [3, "1200", "YT", "Dawid Podsiadło", "event", "Q9eUbLDo4NQ"],
    [3, "1515", "IG", "Targi terrarystyczne", "targi", "-"],
    [3, "1830", "TT", "Auto Spa", "detail", "7724721191482641686"],
    [3, "1945", "IG", "Dzień Zdrowia", "event", "-"],
    [4, "0915", "LI", "ELMEX", "log", "-"],
    [4, "1145", "IG", "Ratio Legal", "team", "-"],
    [4, "1545", "IG", "WSB Merito", "edu", "-"],
    [4, "1900", "FB", "Spomlek", "targi", "-"],
    [4, "1945", "IG", "DATECS", "targi", "-"],
    [5, "1145", "IG", "Manicure", "beauty", "-"],
    [5, "1200", "YT", "DATECS", "targi", "LNIcFvwfZJU"],
    [5, "1545", "IG", "Hala przemysłowa", "fab", "-"],
    [5, "1730", "TT", "ELMEX", "log", "7724721206737276182"],
    [5, "1945", "IG", "Volvo", "auto", "-"],
    [6, "0915", "LI", "Gierky", "fpv", "-"],
    [6, "1145", "IG", "Drukarnia", "fab", "-"],
    [6, "1545", "IG", "Kuchnia", "food", "-"],
    [6, "1900", "FB", "B17", "event", "-"],
    [6, "1945", "IG", "Trybuny", "event", "-"],
    [7, "1200", "YT", "WSB Merito", "edu", "b2cQMYTvt70"],
    [7, "1900", "TT", "City Park", "dom", "7724721216082185494"],
    [8, "0915", "LI", "Konferencja HoReCa", "event", "-"],
    [8, "1900", "FB", "Enea Stadion · WWW", "www", "-"],
    [9, "1200", "YT", "B17", "event", "AvS8RRnK09s"],
    [9, "1830", "TT", "WSB Merito", "edu", "7724730096883518723"],
    [9, "1900", "FB", "Auto Spa", "detail", "-"],
    [10, "0915", "LI", "CUPRA", "auto", "-"],
    [10, "1200", "YT", "Destini", "meble", "A2TAsHsJiSs"],
    [10, "1830", "TT", "Gierky", "fpv", "7724724089360993539"],
    [11, "0915", "LI", "City Park", "dom", "-"],
    [11, "1900", "FB", "DATECS", "targi", "-"],
    [12, "1200", "YT", "Enea Stadion · WWW", "www", "TeiJDCDMZl8"],
    [12, "1830", "TT", "DATECS", "targi", "7724730102927412502"],
    [13, "0915", "LI", "WSB Merito", "edu", "-"],
    [13, "1830", "TT", "DSK", "event", "7724724539107675414"],
    [13, "1900", "FB", "sanah", "event", "-"],
    [14, "1200", "YT", "Spomlek", "targi", "8R5KqCdYcm8"],
    [15, "0915", "LI", "DSK", "event", "-"],
    [15, "1830", "TT", "Siatkówka plażowa", "event", "7724730113895435542"],
    [15, "1900", "FB", "FPS Poznań", "produkcja", "-"],
    [16, "1200", "YT", "Siatkówka plażowa", "event", "xEDrc1nYCg8"],
    [16, "1830", "TT", "B17", "event", "7724724559676525846"],
    [16, "1900", "FB", "Gierky", "fpv", "-"],
    [17, "0915", "LI", "DATECS", "targi", "-"],
    [17, "1200", "YT", "ELMEX", "log", "G8lh4bl4SzU"],
    [18, "0915", "LI", "Auto Spa", "detail", "-"],
    [18, "1830", "TT", "Spomlek", "targi", "7724730118903434518"],
    [18, "1900", "FB", "DSK", "event", "-"],
    [19, "1200", "YT", "NETROS", "targi", "9ZBqsHFUvL0"],
    [19, "1830", "TT", "FPS Poznań", "produkcja", "7724724566274116886"],
    [20, "0915", "LI", "Siatkówka plażowa", "event", "-"],
    [20, "1900", "FB", "WSB Merito", "edu", "-"],
    [21, "1200", "YT", "DSK", "event", "fURD7dge9ow"],
    [21, "1830", "TT", "Enea Stadion · WWW", "www", "7724730105657937174"],
    [22, "0915", "LI", "Spomlek", "targi", "-"],
    [22, "1900", "FB", "Destini", "meble", "-"],
    [23, "1200", "YT", "Gierky · WWW", "www", "IXO39yeymaE"],
    [23, "1830", "TT", "sanah", "event", "7724724549744397590"],
    [23, "1900", "FB", "ELMEX", "log", "-"],
    [24, "0915", "LI", "B17", "event", "-"],
    [24, "1200", "YT", "City Park", "dom", "n7woXOHUyYw"],
    [25, "0915", "LI", "FPS Poznań", "produkcja", "-"],
    [25, "1830", "TT", "Konferencja HoReCa", "event", "7724730099869748502"],
    [25, "1900", "FB", "NETROS", "targi", "-"],
    [26, "1200", "YT", "Konferencja HoReCa", "event", "51xEScJhlBE"],
    [26, "1900", "FB", "Lech Poznań", "event", "-"],
    [27, "0915", "LI", "NETROS", "targi", "-"],
    [27, "1200", "FB", "Siatkówka plażowa", "event", "-"],
    [27, "1830", "TT", "NETROS", "targi", "7724730126033849622"],
    [28, "1200", "YT", "sanah", "event", "HPttDadoO1c"],
    [28, "1230", "TT", "Lech Poznań", "event", "7724724692824771862"],
    [29, "0915", "LI", "Gierky · WWW", "www", "-"],
    [29, "1900", "FB", "Konferencja HoReCa", "event", "-"],
    [30, "1200", "YT", "FPS Poznań", "produkcja", "I_fuYPJQQgk"],
    [30, "1830", "TT", "Gierky · WWW", "www", "-"],
    [31, "0915", "LI", "Lech Poznań", "event", "-"],
    [31, "1200", "YT", "Gierky", "fpv", "qHEHbfEf6v8"],
    [31, "1900", "FB", "Gierky · WWW", "www", "-"],
  ];
export const posts = slots.map(([day, time, network, project, kind, id]) => {
  const date = String(day).padStart(2, "0"),
    clock = time.slice(0, 2) + ":" + time.slice(2);
  const code = network + "27-" + date + "-" + time;
  const channel = channels[network],
    offer = offers[kind];
  const pending = ["FB27-29-1900", "FB27-31-1900", "TT27-30-1830"].includes(
    code,
  );
  const url = new URL(offer.url);
  url.search = new URLSearchParams({
    utm_source: channel.toLowerCase(),
    utm_medium: "organic_social",
    utm_campaign: campaign,
    utm_content: code,
  }).toString();
  const watch =
    id === "-"
      ? ""
      : network === "TT"
        ? "https://www.tiktok.com/@fotz_studio/video/" + id
        : "https://www.youtube.com/shorts/" + id;
  return {
    code,
    date,
    clock,
    channel,
    kind,
    project,
    pending,
    watch,
    offer,
    link: url.href,
    tag: "[FOTZ:" + code + "]",
    cta:
      "Napisz „" +
      offer.key +
      "” i podaj " +
      offer.ask +
      ". Zaproponujemy, jak pokazać Twoją ofertę.",
    start: Date.parse("2027-01-" + date + "T" + clock + ":00+01:00"),
  };
});
const byCode = new Map(posts.map((p) => [p.code, p]));
function extraSlot(code: string) {
  const match =
    /^(IG|TT|FB|YT|LI)27-(0[1-9]|[12][0-9]|3[01])-([01][0-9]|2[0-3])([0-5][0-9])$/.exec(
      code,
    );
  if (!match) return;
  const [, network, date, hour, minute] = match;
  const clock = hour + ":" + minute;
  return {
    code,
    date,
    clock,
    channel: channels[network as Channel],
    start: Date.parse("2027-01-" + date + "T" + clock + ":00+01:00"),
    pending: true,
  };
}
export function matchPost(l: Lead, review = false) {
  if (
    l.gclid ||
    l.msclkid ||
    /paid|cpc|ppc|cpm|_ads|ads_/i.test(
      [l.utm_medium, l.source_channel, l.source_provider].join(" "),
    )
  )
    return;
  const codes = new Set(
    Array.from(
      (l.notes || "").toUpperCase().matchAll(/\[FOTZ:([^\]]+)\]/g),
      (m) => m[1],
    ),
  );
  if (l.utm_campaign || l.utm_content || l.utm_medium) {
    if (
      l.utm_campaign !== campaign ||
      l.utm_medium !== "organic_social" ||
      !l.utm_content
    )
      return;
    codes.add(l.utm_content.toUpperCase());
  }
  if (codes.size !== 1) return;
  const code = [...codes][0];
  const post = byCode.get(code) ?? (review ? extraSlot(code) : undefined);
  if (
    !post ||
    post.pending !== review ||
    !(Date.parse(l.created_at) >= post.start) ||
    (l.utm_source && l.utm_source.toLowerCase() !== post.channel.toLowerCase())
  )
    return;
  return post;
}
export function attributed(leads: Lead[], deals: Deal[], review = false) {
  const unique = new Map(leads.map((l) => [l.id, l]));
  const won = new Map<string, number>();
  for (const d of new Map(deals.map((d) => [d.id, d])).values()) {
    if (
      !d.lead_id ||
      d.stage !== "won" ||
      d.currency !== "PLN" ||
      !Number.isFinite(Number(d.value))
    )
      continue;
    const lead = unique.get(d.lead_id);
    if (!lead || !(Date.parse(d.created_at) >= Date.parse(lead.created_at)))
      continue;
    won.set(d.lead_id, (won.get(d.lead_id) || 0) + Number(d.value));
  }
  return [...unique.values()].flatMap((lead) => {
    const post = matchPost(lead, review);
    return post ? [{ post, lead, value: won.get(lead.id) || 0 }] : [];
  });
}
export function example(p: Prospect) {
  if (/logist/i.test(p.segment)) return "ELMEX";
  if (/mebl/i.test(p.segment)) return "Destini";
  if (/dewelop/i.test(p.segment)) return "City Park";
  if (/hotele/i.test(p.segment)) return "Gierky";
  if (/agencje|multimedia|organizatorzy/i.test(p.segment))
    return "Konferencja HoReCa";
  if (/maszyny|biomasa|budownictwo/i.test(p.segment)) return "NETROS";
  return "DATECS";
}
export function shortlist(data: RadarData, leads: Lead[], limit = 30) {
  const omit = new Set(data.returns.map((x) => norm(x.company)));
  const seen = new Set<string>(),
    counts = new Map<string, number>(),
    list: Prospect[] = [];
  const priority = (p: Prospect) =>
    p.score + (/BUDMA|WINDOOR|Progetto/i.test(p.event) ? 15 : 0);
  const ordered = [...data.items].sort(
    (a, b) => priority(b) - priority(a) || a.name.localeCompare(b.name, "pl"),
  );
  for (const cap of [6, limit])
    for (const p of ordered) {
      if (list.length >= limit) return list;
      const name = norm(p.name),
        domain = norm(p.domain).replace(/^www\./, ""),
        n = counts.get(p.segment) || 0;
      if (
        n >= cap ||
        !name ||
        omit.has(name) ||
        seen.has(name) ||
        (domain && seen.has(domain)) ||
        related(p, leads).length
      )
        continue;
      seen.add(name);
      if (domain) seen.add(domain);
      counts.set(p.segment, n + 1);
      list.push(p);
    }
  return list;
}
