import React, { useMemo, useRef, useState } from "react";
import {
  MapPin,
  Search,
  ArrowUpRight,
  ArrowLeft,
  ChevronRight,
  Minus,
  Plus,
  LocateFixed,
  Download,
  CalendarDays,
  Upload,
  SlidersHorizontal,
} from "lucide-react";
import geo from "./polska.json";
import "./SalesAtlas.css";

// PRG / GUGiK via ppatrzyk/polska-geojson. Place centroids derived from GeoNames PL (CC BY 4.0).
type Town = [string, number, number, number, number];
const areas = geo.areas as [string, string, number[]][];
const towns = geo.cities as Town[];
const norm = (s = "") =>
  s
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const townKey = (t: Town) => t[0] + " · " + areas[t[1]][0];
const index = new Map(towns.map((t) => [townKey(t), t]));
const db = new Map<string, Town | null>();
for (const t of towns) {
  const k = norm(t[0]);
  if (db.has(k)) db.set(k, null);
  else db.set(k, t);
}
const exactTown = (name: string) =>
  !name
    ? undefined
    : index.get(name) ||
      db.get(norm(name)) ||
      towns.find(
        (t) => t[0] === name && towns.filter((a) => a[0] === name).length === 1,
      );
const avoid = new Set([
  "czarne",
  "ksiazki",
  "wiosna",
  "wschod",
  "zachod",
  "polnoc",
  "zlotow",
  "sklep",
  "zabki",
  "dobre",
  "nowy",
  "osiek",
  "rynek",
  "skoki",
  "rybnik park",
  "wola",
  "dobra",
  "nowa",
  "gora",
  "police",
  "marki",
  "stare",
  "piatek",
  "kolo",
  "las",
  "mosty",
  "rynek",
  "centrum",
  "sroda",
  "reda",
  "ustron",
  "ochota",
  "hel",
  "kosy",
  "skala",
  "pilica",
  "buk",
  "opalenie",
  "brzeg",
  "lask",
  "kety",
  "pila",
  "sady",
  "sala",
  "osie",
  "ryki",
  "frysztak",
  "wiry",
  "wysoka",
  "wschowa",
  "radlin",
  "rybno",
  "jezioro",
  "biala",
  "sucha",
  "bialy",
  "zamek",
  "spala",
  "lipno",
  "brzeziny",
  "zgoda",
  "nowe",
  "odolanow",
  "miasto",
  "podwale",
  "praga",
  "rydzyna",
]);
function infer(s: string) {
  const ws = norm(s.replace(/https?:\S+|\S+@\S+/g, ""))
    .replace(/\bsroda wlkp\b/g, "sroda wielkopolska")
    .split(" ");
  const hits = new Set<Town>();
  for (let i = 0; i < ws.length; i++)
    for (let n = Math.min(4, ws.length - i); n > 0; n--) {
      const k = ws.slice(i, i + n).join(" "),
        t = db.get(k);
      if (t && !avoid.has(k) && (t[4] > 4000 || k.length >= 6)) {
        hits.add(t);
        i += n - 1;
        break;
      }
    }
  return hits.size === 1 ? [...hits][0] : undefined;
}
type LeadRow = {
  id: string;
  name: string;
  company?: string | null;
  source_channel?: string;
  source_detail?: string | null;
  source?: string;
  status: string;
  notes?: string | null;
  next_step_date?: string | null;
  next_step?: string | null;
  external_url?: string | null;
  created_at?: string;
  client?: boolean;
  metadata?: Record<string, unknown>;
};
type DealRow = {
  id: string;
  lead_id?: string | null;
  title: string;
  stage: string;
  value: number;
  currency?: string;
  next_step_date?: string | null;
  next_step?: string | null;
  notes?: string | null;
  probability: number;
  company?: string;
  city?: string;
};
type ProjectRow = {
  id: string;
  name: string;
  status: string;
  city?: string;
  lead_id?: string;
  client_id?: string | null;
};
export type GeoHints = {
  lead?: Record<string, string>;
  deal?: Record<string, string>;
  project?: Record<string, string>;
  internal?: string[];
};
function suggested(name: string, dict?: Record<string, string>) {
  const k = Object.keys(dict || {}).find((prefix) =>
    name.toLowerCase().startsWith(prefix.toLowerCase()),
  );
  return k && dict ? exactTown(dict[k]) : undefined;
}
export type Bid = {
  price?: number;
  code: string;
  title: string;
  city: string;
  info: string;
  cityType?: string;
  buyer: string;
  deadline: string;
  ref: string;
  market: boolean;
  unit: string;
  units: number;
  rate: number;
  extra: number;
};
type Props = {
  leads: LeadRow[];
  deals: DealRow[];
  projects: ProjectRow[];
  hints?: GeoHints;
  bids?: Bid[];
  storageId?: string;
  snapshot?: string;
  extraTools?: React.ReactNode;
  editLead?: (id: string) => void;
  editDeal?: (id: string) => void;
  history?: {
    deal_id?: string | null;
    lead_id: string | null;
    subject?: string | null;
    contact_type?: string;
    content: string;
    contact_date: string;
  }[];
};
const cats = [
  "Przetargi",
  "Rozeznania",
  "Klienci",
  "Oferty",
  "Rozmowy",
  "Pozostałe",
  "Archiwum",
  "Projekty wewnętrzne",
];
const hues = [
  "#6247df",
  "#c66b12",
  "#007965",
  "#135ec2",
  "#bd437b",
  "#798697",
  "#87909c",
  "#645b77",
];
const stages: Record<string, string> = {
  contacted: "Po kontakcie",
  nurture: "Do powrotu",
  qualified: "Kwalifikacja",
  qualification: "Kwalifikacja",
  won: "Wygrane",
  lost: "Przegrane",
  proposal: "Oferta",
  negotiation: "Negocjacje",
  new: "Nowy",
  project: "Projekt",
  active: "W realizacji",
  paused: "Wstrzymany",
  completed: "Zakończony",
};
function source(l?: LeadRow) {
  const s = l?.source_channel || l?.source || "";
  const names: Record<string, string> = {
    existing_client: "Obecny klient",
    meta_ads: "Meta Ads",
    phone: "Telefon",
    referral: "Polecenie",
    outbound: "Kontakt wychodzący",
    partner: "Partner",
    tender: "Przetarg",
    useme: "Useme",
    website: "Strona WWW",
  };
  if (names[s]) return names[s];
  return /instagram/i.test(s)
    ? "Instagram"
    : /linkedin|kanbox/i.test(s)
      ? "LinkedIn"
      : /mail/i.test(s)
        ? "E-mail"
        : /facebook|messenger/i.test(s)
          ? "Facebook"
          : /manual/.test(s)
            ? "CRM"
            : s.replace(/_/g, " ") || "CRM";
}
type Item = {
  key: string;
  cat: number;
  title: string;
  subtitle: string;
  state: string;
  city?: Town;
  basis: string;
  lead?: LeadRow;
  deal?: DealRow;
  bid?: Bid;
  tip: string;
  amount?: number;
  channel: string;
};
const creationKey = (item: Item) => {
  const raw = item.lead?.created_at || "";
  return /^\d{1,2}\.\d{1,2}\.\d{4}$/.test(raw)
    ? raw
        .split(".")
        .reverse()
        .map((v) => v.padStart(2, "0"))
        .join("-")
    : raw;
};
const money = (n: number) => Math.round(n).toLocaleString("pl-PL") + " zł";
const safe = (u?: string | null) =>
  u && /^https:\/\//i.test(u) ? u : undefined;
const full = [0, 0, 685, 650];
const nice = (s: string) => s[0].toUpperCase() + s.slice(1);
const dateLabel = (s: string) =>
  s.slice(8, 10) +
  "." +
  s.slice(5, 7) +
  "." +
  s.slice(0, 4) +
  " · " +
  s.slice(11, 16);
const nowPL = () =>
  new Date()
    .toLocaleString("sv-SE", { timeZone: "Europe/Warsaw" })
    .replace(" ", "T")
    .slice(0, 16);
function listRows(p: Props, bids: Bid[], stamp: string): Item[] {
  const result: Item[] = [];
  const leads = new Map(p.leads.map((l) => [l.id, l]));
  const linked = new Set<string>();
  const sourceTown = (l?: LeadRow) => {
    const raw = l?.source_detail || "";
    if (/Poznań\/Warszawa|Cold mail agencje/i.test(raw)) return;
    const hint = raw + " " + (l?.notes || "").slice(0, 240);
    const name = /Ptak Warsaw Expo|Nadarzyn/i.test(hint)
      ? "Nadarzyn"
      : /MTP Poznań|BUDMA 2027|HobbyCon 2026|TRŁ Poznań|Polagra Premiery/i.test(
            hint,
          )
        ? "Poznań"
        : /HORECA\/ENOEXPO/i.test(hint)
          ? "Kraków"
          : /Dach Forum/i.test(hint)
            ? "Kielce"
            : /PKiN Warszawa/i.test(hint)
              ? "Warszawa"
              : "";
    return name ? db.get(norm(name)) : infer(raw);
  };
  const place = (l?: LeadRow) => {
    const raw = l?.metadata?.city;
    return (
      (typeof raw === "string" ? exactTown(raw) : null) ||
      suggested(l?.company || "", p.hints?.lead) ||
      infer(l?.company || "") ||
      infer(l?.name || "") ||
      sourceTown(l) ||
      undefined
    );
  };
  for (const b of bids) {
    result.push({
      key: "b" + b.code,
      cat: b.deadline <= stamp ? 6 : b.market ? 1 : 0,
      title: b.title,
      subtitle: b.buyer + " · " + b.code,
      state: b.deadline <= stamp ? "Termin minął" : dateLabel(b.deadline),
      city: exactTown(b.city) || undefined,
      basis: b.cityType || "Dokumentacja",
      bid: b,
      tip: b.info,
      channel: "Ogłoszenie",
    });
  }
  for (const d of p.deals) {
    const l = leads.get(d.lead_id || ""),
      won = d.stage === "won",
      lost = d.stage === "lost";
    if (l && !lost) linked.add(l.id);
    const tender =
      l?.source_channel === "tender" ||
      /przetarg|zapytanie ofertowe|\bmtp\/|\bbk\s*\d{5}|zamówienie publiczne/i.test(
        d.title,
      );
    const city =
      (d.city && exactTown(d.city)) ||
      (typeof l?.metadata?.city === "string"
        ? exactTown(l.metadata.city)
        : null) ||
      suggested(d.title, p.hints?.deal) ||
      infer(d.title) ||
      suggested(l?.company || "", p.hints?.lead) ||
      infer(l?.company || "") ||
      infer(l?.name || "") ||
      undefined;
    const date = d.next_step?.match(
      /(?:ofert\w* .*?\bdo|termin\w*|składani\w* ofert)\s+(\d{1,2})\.(\d{1,2})\.(20\d\d)(?:\s+(\d\d?:\d\d))?/i,
    );
    const due =
      date &&
      [date[3], date[2].padStart(2, "0"), date[1].padStart(2, "0")].join("-") +
        "T" +
        (date[4] || "23:59").padStart(5, "0");
    const expired =
      tender &&
      !won &&
      (/termin minął/i.test(d.next_step || "") || !!(due && due <= stamp));
    result.push({
      key: "d" + d.id,
      cat: lost || expired ? 6 : won ? 2 : tender ? 0 : 3,
      title: d.title,
      subtitle:
        [l?.company || d.company, l?.name].filter(Boolean).join(" · ") || "CRM",
      state: expired ? "Termin minął" : stages[d.stage] || d.stage,
      city,
      basis:
        d.city || suggested(d.title, p.hints?.deal)
          ? "Firma lub realizacja"
          : "Dopasowanie po nazwie lub firmie",
      tip: d.next_step || "",
      lead: l,
      deal: d,
      amount:
        d.value > 0 && (!d.currency || d.currency === "PLN")
          ? Number(d.value)
          : undefined,
      channel: source(l),
    });
  }
  for (const project of p.projects) {
    const internal = p.hints?.internal?.some((prefix) =>
      project.name.startsWith(prefix),
    );
    const known = !!(
      project.client_id ||
      project.lead_id ||
      suggested(project.name, p.hints?.project) ||
      p.deals.some((d) =>
        norm(d.title).startsWith(norm(project.name.split(":")[0]) + " "),
      ) ||
      p.leads.some(
        (l) => norm(l.company || "") === norm(project.name.split(":")[0]),
      )
    );
    const client = leads.get(project.lead_id || "");
    if (client) linked.add(client.id);
    result.push({
      lead: client,
      key: "p" + project.id,
      cat: internal ? 7 : known ? 2 : 5,
      title: project.name,
      subtitle:
        client?.name ||
        (internal
          ? "Projekt wewnętrzny"
          : project.client_id
            ? "Projekt klienta"
            : "Projekt CRM"),
      state: stages[project.status] || project.status,
      city:
        exactTown(project.city || "") ||
        suggested(project.name, p.hints?.project) ||
        infer(project.name),
      basis: "Projekt",
      tip: "",
      channel: "Projekty",
    });
  }
  for (const l of p.leads) {
    if (linked.has(l.id)) continue;
    const blocked = /Niedostarczona\. Profil|nie przyjmuje DM/i.test(
      (l.notes || "") + (l.next_step || ""),
    );
    result.push({
      key: "l" + l.id,
      cat:
        l.status === "lost"
          ? 6
          : l.status === "won" ||
              l.client ||
              l.source_channel === "existing_client" ||
              /klient istniejący|rolka dostarczona/i.test(l.source_detail || "")
            ? 2
            : l.source_channel === "tender"
              ? 0
              : l.status === "new" || blocked
                ? 5
                : 4,
      title: l.company || l.name,
      subtitle: l.company && l.name !== l.company ? l.name : source(l),
      state: blocked
        ? "Niedostarczona"
        : l.status === "contacted" &&
            /Automatyczne potwierdzenie odbioru/.test(l.notes || "")
          ? "Automat • bez odpowiedzi osoby"
          : l.status === "contacted" &&
              /Brak odpowiedzi od osoby/.test(l.notes || "")
            ? "Wysłano • bez odpowiedzi"
            : stages[l.status] || l.status,
      city: place(l),
      basis:
        !suggested(l.company || "", p.hints?.lead) &&
        !infer(l.company || "") &&
        !infer(l.name) &&
        sourceTown(l) === place(l)
          ? "Źródło lub wydarzenie"
          : "Dane kontaktu",
      lead: l,
      tip: l.next_step || "",
      channel: source(l),
    });
  }
  return result;
}
function download(bids: Bid[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(bids, null, 2)], { type: "application/json" }),
  );
  a.download = "FOTZ-przetargi.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function estimate(item: Item, data?: string[]) {
  const b = item.bid,
    base = b?.units
      ? b.market && b.price
        ? [b.units, b.rate, b.extra, 0, 30, b.price]
        : [b.units, b.rate, b.extra, 10, 25, ""]
      : ["", "", "", 0, 25, item.amount || ""];
  const f = data || base.map(String),
    [units, rate, extra, res, margin, sell] = f.map(Number);
  const cost =
    f[0] && f[1] && f[2] && units > 0 && rate > 0 && extra >= 0 && res >= 0
      ? Math.round((units * rate + extra) * (1 + res / 100))
      : null;
  const price = f[5]
    ? sell >= 0
      ? sell
      : null
    : cost && f[4] && margin >= 0 && margin < 100
      ? Math.round(cost / (1 - margin / 100))
      : null;
  const profit = price !== null && cost !== null ? price - cost : null;
  return { cost, price, profit, f, base };
}
function Calc({
  item,
  save,
  data,
}: {
  item: Item;
  save: (a: string[]) => void;
  data?: string[];
}) {
  const b = item.bid;
  const { cost, price, profit, f, base } = estimate(item, data);
  return (
    <details className="sa-calc" open={!!b}>
      <summary>Symulacja zysku przed podatkiem</summary>
      <p>
        {b?.market && b.price
          ? "Robocza wycena netto. Dodatki w wariancie bazowym to limit na pozostałe koszty wraz z rezerwą przy celu 30% marży. Wynik pokazuje cel, bez gwarancji zamówienia."
          : b?.units
            ? "Przykładowy wariant FOTZ. Nakład, stawki i dodatki to założenia. Budżet zamawiającego jest nieznany."
            : "Wpisz nakład i koszty, aby oszacować wynik. Sprawdź, czy kwota CRM jest netto."}
      </p>
      <div className="sa-fields">
        {[
          "Liczba " + (b?.unit || "jednostek"),
          "Koszt jedn. (zł)",
          "Dodatki (zł)",
          "Rezerwa (%)",
          "Cel marży (%)",
          "Własna cena netto",
        ].map((s, i) => (
          <label key={s}>
            {s}
            <input
              type="number"
              min="0"
              max={i === 4 ? 99.9 : undefined}
              placeholder={i === 5 ? "z marży" : "wpisz"}
              value={f[i]}
              onChange={(e) =>
                save(f.map((x, j) => (j === i ? e.target.value : x)))
              }
            />
          </label>
        ))}
      </div>
      <div className="sa-yield">
        {[
          ["Koszt", cost],
          ["Cena", price],
          ["Wynik", profit],
        ].map(([k, n]) => (
          <div key={k}>
            {k}
            <strong>{typeof n === "number" ? money(n) : "—"}</strong>
          </div>
        ))}
      </div>
      <p>
        Wynik przed podatkiem = cena netto − koszt z rezerwą. Własna cena
        zastępuje wyliczenie z marży. Uwzględnij koszty stałe w dodatkach.
      </p>
      {b?.market && price !== null && +f[4] >= 0 && +f[4] < 100 && (
        <p>
          Limit pozostałych kosztów z rezerwą przy marży {f[4]}% •{" "}
          {money(
            price * (1 - Number(f[4]) / 100) - Number(f[0]) * Number(f[1]),
          )}
        </p>
      )}
      <button onClick={() => save(base.map(String))}>Przywróć założenia</button>
    </details>
  );
}
export default function SalesAtlas(p: Props) {
  const key = p.storageId ? "fotz-atlas-v3:" + p.storageId : "";
  const [initial] = useState(() => {
    try {
      if (!key) return {};
      const stored = JSON.parse(localStorage.getItem(key) || "{}");
      if (
        (stored.bids !== undefined && !Array.isArray(stored.bids)) ||
        (stored.bids &&
          !stored.bids.every(
            (b: Bid) =>
              typeof b?.city === "string" &&
              typeof b?.deadline === "string" &&
              typeof b?.title === "string",
          )) ||
        !stored.calc ||
        !stored.changes ||
        !Object.values(stored.calc).every(
          (a) =>
            Array.isArray(a) &&
            a.length === 6 &&
            a.every((x) => typeof x === "string"),
        )
      )
        return {};
      return stored;
    } catch {
      return {};
    }
  });
  const [localBids, setBids] = useState<Bid[] | undefined>(initial.bids),
    bids = useMemo(() => localBids || p.bids || [], [localBids, p.bids]),
    [scope, setScope] = useState(-1),
    [q, setQ] = useState(""),
    [via, setVia] = useState(""),
    [region, setRegion] = useState(-1),
    [town, setTown] = useState(""),
    [only, setOnly] = useState(false),
    [selected, select] = useState(""),
    [over, setOver] = useState(""),
    [error, setError] = useState("");
  const [changes, setChanges] = useState<Record<string, string>>(
      initial.changes || {},
    ),
    [calc, setCalc] = useState<Record<string, string[]>>(initial.calc || {});
  const [sort, setSort] = useState("default");
  const [saved, setSaved] = useState("");
  const [hideEvents, setHideEvents] = useState(false);
  const saveLocal = () => {
    try {
      if (!key) return;
      localStorage.setItem(
        key,
        JSON.stringify({
          bids: p.snapshot ? localBids : undefined,
          changes,
          calc,
        }),
      );
      setSaved("Zapisano lokalizacje i obliczenia w tej przeglądarce.");
    } catch {
      setError("Nie udało się zapisać ustawień w tej przeglądarce.");
    }
  };
  const estimateFor = (r: Item) => estimate(r, calc[r.key]).profit;
  const projected = (r: Item) => {
    if (r.bid?.market && r.bid.price) return "Wycena " + money(r.bid.price);
    const v = estimateFor(r);
    return v === null
      ? "Do wyceny"
      : (v < 0 ? "Strata w modelu " : "Zysk w modelu ") + money(Math.abs(v));
  };
  const [box, setBox] = useState(full),
    svg = useRef<SVGSVGElement>(null),
    drag = useRef<number[]>([]),
    moved = useRef(false);
  const [stamp, setStamp] = useState(nowPL);
  React.useEffect(() => {
    const t = setInterval(() => setStamp(nowPL()), 30000);
    return () => clearInterval(t);
  }, []);
  const { leads, deals, projects, snapshot, hints } = p;
  const all = useMemo(
    () =>
      listRows({ leads, deals, projects, snapshot, hints }, bids, stamp).map(
        (r) =>
          changes[r.key] === undefined
            ? r
            : { ...r, city: index.get(changes[r.key]), basis: "Wybór ręczny" },
      ),
    [leads, deals, projects, snapshot, hints, bids, changes, stamp],
  );
  const geoFilter = (r: Item) =>
    only
      ? !r.city
      : town
        ? !!r.city && townKey(r.city) === town
        : region < 0 || r.city?.[1] === region;
  const matches = all
    .filter((r) => !hideEvents || r.basis !== "Źródło lub wydarzenie")
    .filter(
      (r) =>
        (!via || via === r.channel) &&
        (!q ||
          norm(
            [
              r.title,
              r.subtitle,
              r.tip,
              r.city?.[0],
              r.city && areas[r.city[1]][0],
              r.channel,
              r.state,
              r.lead?.external_url,
              r.lead?.name,
              r.lead?.company,
              r.lead?.source_detail,
              r.lead?.notes?.match(/@[a-zA-Z0-9._]+/)?.[0],
            ].join(" "),
          ).includes(norm(q))),
    );
  const within = matches.filter((r) =>
    scope === -2 ? true : scope < 0 ? r.cat < 5 : r.cat === scope,
  );
  const list = within
    .filter(geoFilter)
    .sort(
      (a, b) =>
        (sort === "value"
          ? (b.amount || b.bid?.price || 0) - (a.amount || a.bid?.price || 0)
          : sort === "profit"
            ? (estimateFor(b) ?? -Infinity) - (estimateFor(a) ?? -Infinity)
            : sort === "time"
              ? creationKey(b).localeCompare(creationKey(a))
              : 0) ||
        a.cat - b.cat ||
        (a.bid && b.bid ? a.bid.deadline.localeCompare(b.bid.deadline) : 0) ||
        (b.amount || 0) - (a.amount || 0),
    );
  const current = list.find((r) => r.key === selected);
  const inView = matches.filter(geoFilter);
  const total = (cat: number) =>
    inView.reduce((s, r) => s + (r.cat === cat ? r.amount || 0 : 0), 0);
  const stats = cats.map((_, i) => inView.filter((r) => r.cat === i).length);
  const forecast = inView
    .filter((r) => r.cat === 0)
    .map(estimateFor)
    .filter((n): n is number => n !== null);
  const modelTotal = forecast.reduce((a, b) => a + b, 0);
  const [x, y, w, h] = box,
    scale = 685 / w;
  const at = (cx: number, cy: number, width: number) => {
    const a = Math.max(16, Math.min(685, width)),
      b = (a * 650) / 685;
    setBox([cx - a / 2, cy - b / 2, a, b]);
  };
  function focus(i: number, t?: Town) {
    setOver("");
    setRegion(i);
    setTown(t ? townKey(t) : "");
    select("");
    setOnly(false);
    if (t) at(t[2], t[3], 30);
    else if (i < 0) setBox(full);
    else {
      const [a, b, c, d] = areas[i][2];
      at(a + c / 2, b + d / 2, Math.max(c, (d * 685) / 650) * 1.2);
    }
  }
  const reset = () => {
    setHideEvents(false);
    setSort("default");
    setQ("");
    setScope(-1);
    setVia("");
    focus(-1);
  };
  const points = new Map<Town, Item[]>();
  for (const r of within)
    if (!only && r.city && (region < 0 || r.city[1] === region))
      points.set(r.city, [...(points.get(r.city) || []), r]);
  const ordered = [...points].sort((a, b) => b[1].length - a[1].length);
  const placed: number[][] = [];
  const used: number[][] = [];
  // Separate nearby towns on smaller scales. Thin lines connect displaced pins to their true location.
  const dots = ordered
    .map(([t, items]) => {
      const [, i, c, d] = t;
      const px = (c - x) * scale,
        py = (d - y) * scale;
      let a = px,
        b = py;
      for (
        let n = 0;
        n < 100 && placed.some(([u, v]) => Math.hypot(u - a, v - b) < 28);
        n++
      ) {
        const k = Math.atan2(py - placed[0][1], px - placed[0][0]) + n * 2.4;
        a = px + (12 + 4 * Math.sqrt(n) * 1.8) * Math.cos(k);
        b = py + (12 + 4 * Math.sqrt(n) * 1.8) * Math.sin(k);
      }
      placed.push([a, b]);
      const label =
        !used.some(([u, v]) => Math.abs(u - a) < 108 && Math.abs(v - b) < 36) &&
        !placed
          .slice(0, -1)
          .some(([u, v]) => Math.abs(u - a) < 49 && Math.abs(v - b + 24) < 15);
      if (label) used.push([a, b]);
      const color = hues[Math.min(...items.map((r) => r.cat))];
      const value = items
        .filter((r) => r.cat === 3)
        .reduce((a, r) => a + (r.amount || 0), 0);
      const models = items
        .filter((r) => r.cat === 0)
        .map(estimateFor)
        .filter((n): n is number => n !== null);
      const pointSummary = [
        t[0],
        items.length + " kart",
        value ? "oferty " + money(value) : "",
        models.length
          ? "wynik przetargów w modelu " +
            money(models.reduce((a, b) => a + b, 0))
          : "",
      ]
        .filter(Boolean)
        .join(" · ");
      return (
        <g
          key={townKey(t)}
          transform={
            "translate(" +
            (x + a / scale) +
            " " +
            (y + b / scale) +
            ") scale(" +
            1 / scale +
            ")"
          }
          onClick={() => {
            if (!moved.current) focus(i, t);
          }}
          role="button"
          aria-label={t[0] + " • " + items.length}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter") focus(i, t);
          }}
          className="sa-pin"
          onMouseEnter={() => setOver(pointSummary)}
          onMouseLeave={() => setOver("")}
        >
          <title>{pointSummary}</title>
          {(a !== px || b !== py) && (
            <line
              x2={px - a}
              y2={py - b}
              stroke="#658198"
              strokeWidth="1"
              pointerEvents="none"
            />
          )}
          {(label || town === townKey(t)) && (
            <text y="-20" textAnchor="middle">
              {t[0]}
            </text>
          )}
          <circle r={items.length > 1 ? 16 : 10} fill={color} opacity=".16" />
          <circle
            r={items.length > 1 ? 12 : 6.5}
            fill={color}
            stroke="white"
            strokeWidth="2"
          />
          {items.length > 1 && (
            <text textAnchor="middle" y="4" className="sa-num">
              {items.length}
            </text>
          )}
        </g>
      );
    })
    .reverse();
  const readFile = async (file: File) => {
    try {
      const a = JSON.parse(await file.text());
      if (
        !Array.isArray(a) ||
        !a.length ||
        a.length > 5000 ||
        !a.every(
          (t) =>
            [
              "title",
              "city",
              "code",
              "ref",
              "deadline",
              "buyer",
              "info",
              "unit",
            ].every((k) => typeof t?.[k] === "string") &&
            ["units", "rate", "extra"].every(
              (k) =>
                typeof t[k] === "number" && Number.isFinite(t[k]) && t[k] >= 0,
            ) &&
            typeof t.market === "boolean" &&
            (t.price === undefined ||
              (typeof t.price === "number" && t.price >= 0)) &&
            (t.cityType === undefined || typeof t.cityType === "string") &&
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t.deadline),
        ) ||
        new Set(a.map((t) => t.code)).size !== a.length
      )
        throw Error();
      setSaved("");
      setBids(a);
      setError("");
      reset();
      setCalc((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(([id]) => !id.startsWith("b")),
        ),
      );
      setChanges((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(([id]) => !id.startsWith("b")),
        ),
      );
    } catch {
      setError(
        "Nieprawidłowy plik przetargów. Dotychczasowe dane pozostały na mapie.",
      );
    }
  };
  const url = safe(current?.bid?.ref || current?.lead?.external_url);
  const chat = current?.lead?.notes?.match(
    /https:\/\/www\.instagram\.com\/direct\/t\/\d+\//,
  )?.[0];
  const entries = (p.history || [])
    .filter(
      (h) =>
        current &&
        ((current.deal && h.deal_id === current.deal.id) ||
          (current.lead && h.lead_id === current.lead.id)),
    )
    .sort((a, b) => b.contact_date.localeCompare(a.contact_date));
  const orphans = useMemo(() => {
    const ids = new Set([...leads, ...deals].map((x) => x.id));
    return (p.history || []).filter(
      (h) => !ids.has(h.lead_id || "") && !ids.has(h.deal_id || ""),
    );
  }, [leads, deals, p.history]);
  const timeline = (rows: typeof entries) =>
    rows.map((h, i) => (
      <div className="sa-entry" key={i}>
        <b>
          {new Date(h.contact_date).toLocaleString("pl-PL", {
            timeZone: "Europe/Warsaw",
            dateStyle: "short",
            timeStyle: "short",
          })}{" "}
          ·{" "}
          {(
            {
              note: "Notatka",
              email: "E-mail",
              call: "Telefon",
              phone: "Telefon",
              meeting: "Spotkanie",
              message: "Wiadomość",
            } as Record<string, string>
          )[h.contact_type || ""] || h.contact_type}
        </b>
        <strong>{h.subject}</strong>
        {h.subject && <br />}
        {h.content}
      </div>
    ));
  const nextDate =
    current?.deal?.next_step_date || current?.lead?.next_step_date;
  const delta = (cx: number, cy: number) => {
    const rect = svg.current!.getBoundingClientRect();
    const k = Math.max(w / rect.width, h / rect.height);
    return [
      (cx - rect.x - rect.width / 2) * k,
      (cy - rect.y - rect.height / 2) * k,
    ];
  };
  return (
    <section className="sa">
      <header>
        <div>
          <div className="sa-kicker">FOTZ STUDIO / CRM / POLSKA</div>
          <h2>Mapa sprzedaży</h2>
        </div>
        <div className="sa-actions">
          {p.extraTools}
          {key && (
            <button
              title="Zapisz w tej przeglądarce na tym urządzeniu"
              onClick={saveLocal}
            >
              Zapisz lokalnie
            </button>
          )}
          <span>{p.snapshot ? "Stan na " + p.snapshot : "Dane CRM"}</span>
          {bids.length > 0 && (
            <button
              title="Pobierz dane źródłowe przetargów bez lokalnych zmian wyceny"
              onClick={() => download(bids)}
            >
              <Download size={15} /> Eksport przetargów
            </button>
          )}
          {p.snapshot && (
            <label>
              <Upload size={15} /> Wczytaj przetargi
              <input
                hidden
                type="file"
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) readFile(f);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
      </header>
      {saved && <p role="status">{saved}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="sa-coverage">
        <span>{leads.length} leadów</span>
        <span>{deals.length} transakcji</span>
        <span>{projects.length} projektów</span>
        <span>{p.history?.length || 0} wpisów historii</span>
        {orphans.length > 0 && (
          <details>
            <summary>Historia bez powiązania ({orphans.length})</summary>
            {timeline(orphans)}
          </details>
        )}
      </div>
      <div className="sa-kpis">
        {[
          [0, "Przetargi", stats[0], "Aktywne postępowania"],
          [
            0,
            "Zysk z przetargów",
            forecast.length ? money(modelTotal) : "—",
            "Symulacja • " + forecast.length + " z " + stats[0],
          ],
          [
            1,
            "Rozeznania rynku",
            stats[1] && inView.some((r) => r.cat === 1 && r.bid?.price)
              ? money(
                  inView.reduce(
                    (n, r) => n + (r.cat === 1 ? r.bid?.price || 0 : 0),
                    0,
                  ),
                )
              : "—",
            stats[1] + " • wyceny netto",
          ],
          [
            3,
            "Otwarte oferty",
            money(total(3)),
            stats[3] + " • bez przetargów",
          ],
          [
            2,
            "Wygrane w CRM",
            money(total(2)),
            inView.filter((r) => r.cat === 2 && r.deal?.stage === "won")
              .length + " • transakcje",
          ],
          [4, "Kontakty", stats[4], "Bez nowych i przegranych"],
        ].map(([i, k, v, s]) => (
          <button
            key={k}
            style={{ borderTopColor: hues[+i] }}
            onClick={() => {
              if (k === "Zysk z przetargów") setSort("profit");
              setScope(+i);
              select("");
            }}
          >
            <span>{k}</span>
            <b>{v}</b>
            <small>{s}</small>
          </button>
        ))}
      </div>
      <div className="sa-tools">
        <label>
          <Search size={16} />
          <input
            aria-label="Wyszukiwanie"
            type="search"
            value={q}
            placeholder="Firma, osoba, miasto, numer…"
            onChange={(e) => {
              setQ(e.target.value);
              if (e.target.value && scope === -1) setScope(-2);
              select("");
            }}
          />
        </label>
        <select
          aria-label="Województwo"
          value={region}
          onChange={(e) => focus(+e.target.value)}
        >
          <option value="-1">Cała Polska</option>
          {areas.map(([n], i) => (
            <option key={i} value={i}>
              {nice(n)}
            </option>
          ))}
        </select>
        <select
          aria-label="Miasto"
          value={town}
          onChange={(e) => {
            const t = index.get(e.target.value);
            focus(t ? t[1] : region, t);
          }}
        >
          <option value="">Wszystkie miasta</option>
          {ordered.map(([t, s]) => (
            <option key={townKey(t)} value={townKey(t)}>
              {t[0]} ({s.length})
            </option>
          ))}
          {town && !ordered.some(([t]) => townKey(t) === town) && (
            <option value={town}>{town}</option>
          )}
        </select>
        <select
          aria-label="Kanał"
          value={via}
          onChange={(e) => {
            setVia(e.target.value);
            select("");
          }}
        >
          <option value="">Wszystkie kanały</option>
          {[...new Set(all.map((r) => r.channel))].sort().map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Kolejność"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            select("");
          }}
        >
          <option value="default">Według kategorii</option>
          <option value="profit">Największy zysk</option>
          <option value="value">Wartość lub wycena</option>
          <option value="time">Najnowsze kontakty</option>
        </select>
        <button
          aria-pressed={hideEvents}
          onClick={() => {
            setHideEvents(!hideEvents);
            select("");
          }}
          title="Ukryj lokalizacje dopasowane tylko po źródle kontaktu"
        >
          Bez dopasowań ze źródła
        </button>
        <button onClick={reset}>Wyczyść</button>
      </div>
      <div className="sa-chips">
        <button
          aria-pressed={scope === -2}
          onClick={() => {
            setScope(-2);
            select("");
          }}
        >
          Cała baza <small>{inView.length}</small>
        </button>
        {["Przegląd", ...cats].map((c, j) => (
          <button
            key={c}
            aria-pressed={scope === j - 1}
            onClick={() => {
              setScope(j - 1);
              select("");
            }}
          >
            {j > 0 && <i style={{ background: hues[j - 1] }} />}
            {c} {j > 0 && <small>{stats[j - 1]}</small>}
          </button>
        ))}
      </div>
      <div className="sa-grid">
        <div className="sa-map">
          <div className="sa-bc">
            <button onClick={() => focus(-1)}>Polska</button>
            {region >= 0 && (
              <>
                <ChevronRight size={14} />
                <button onClick={() => focus(region)}>
                  {nice(areas[region][0])}
                </button>
              </>
            )}
            {town && (
              <>
                <ChevronRight size={14} />
                {town.split(" · ")[0]}
              </>
            )}
          </div>
          <svg
            ref={svg}
            className="sa-svg"
            viewBox={box.join(" ")}
            onPointerDown={(e) => {
              drag.current = [e.clientX, e.clientY, x, y];
              moved.current = false;
            }}
            onPointerMove={(e) => {
              if (!drag.current.length || !e.buttons) return;
              const [px, py, a, b] = drag.current;
              if (Math.hypot(e.clientX - px, e.clientY - py) < 4) return;
              moved.current = true;
              const [u, v] = delta(e.clientX, e.clientY),
                [r, s] = delta(px, py);
              setBox([a - u + r, b - v + s, w, h]);
            }}
            onPointerUp={() => (drag.current = [])}
            onPointerLeave={() => {
              drag.current = [];
              setOver("");
            }}
            onWheel={(e) => {
              if (!e.ctrlKey && !e.shiftKey) return;
              const [a, b] = delta(e.clientX, e.clientY),
                k = e.deltaY > 0 ? 1.3 : 0.76;
              at(x + w / 2 + a * (1 - k), y + h / 2 + b * (1 - k), w * k);
            }}
          >
            {areas.map(([n, d], i) => (
              <path
                key={i}
                fillRule="evenodd"
                d={d}
                role="button"
                aria-label={"Województwo " + n}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") focus(i);
                }}
                className={region === i ? "sel" : region >= 0 ? "dim" : ""}
                vectorEffect="non-scaling-stroke"
                onClick={() => {
                  if (!moved.current) focus(i);
                }}
                onMouseEnter={() => setOver(nice(n))}
                onMouseLeave={() => setOver("")}
              >
                <title>{nice(n)}</title>
              </path>
            ))}
            {scale > 1.45 &&
              towns
                .filter(
                  (t) =>
                    t[2] > x &&
                    t[2] < x + w &&
                    t[3] > y &&
                    t[3] < y + h &&
                    !points.has(t) &&
                    t[4] > 150000 / scale ** 1.5 &&
                    !used.some(
                      ([u, v]) =>
                        Math.abs(u - (t[2] - x) * scale) < 86 &&
                        Math.abs(v - (t[3] - y) * scale) < 32,
                    ),
                )
                .slice(0, 26)
                .map((t) => (
                  <text
                    className="sa-place"
                    x={t[2]}
                    y={t[3]}
                    fontSize={11 / scale}
                    key={townKey(t)}
                  >
                    {t[0]}
                  </text>
                ))}
            {dots}
          </svg>
          <div className="sa-zoom">
            <button
              aria-label="Powiększ"
              onClick={() => at(x + w / 2, y + h / 2, w / 1.65)}
            >
              <Plus size={18} />
            </button>
            <button
              aria-label="Pomniejsz"
              onClick={() =>
                w > 500 ? focus(-1) : at(x + w / 2, y + h / 2, w * 1.65)
              }
            >
              <Minus size={18} />
            </button>
            <button aria-label="Cała Polska" onClick={() => focus(-1)}>
              <LocateFixed size={18} />
            </button>
          </div>
          <div className="sa-caption">
            {over ||
              (only
                ? "Pozycje bez miasta na liście"
                : town
                  ? "Punkt oznacza środek miejscowości"
                  : ordered.length +
                    " miejscowości • kliknij region lub punkt")}
          </div>
        </div>
        <aside>
          <div className="sa-top">
            <b>{current ? "Szczegóły" : "Wyniki · " + list.length}</b>
            {current ? (
              <button onClick={() => select("")}>
                <ArrowLeft size={15} /> Lista
              </button>
            ) : (
              <button
                aria-pressed={only}
                onClick={() => {
                  focus(-1);
                  setOnly(!only);
                }}
              >
                {only
                  ? "Wszystkie lokalizacje"
                  : "Bez miasta · " + within.filter((r) => !r.city).length}
              </button>
            )}
          </div>
          <div
            className="sa-scroll"
            key={(current?.key || "") + scope + region + q + town + via + only}
          >
            {!current &&
              list.map((r) => (
                <button
                  key={r.key}
                  className="sa-row"
                  onClick={() => select(r.key)}
                >
                  <span>
                    <i style={{ background: hues[r.cat] }} />
                    {cats[r.cat]} · {r.city?.[0] || "Brak miasta"}
                    {r.city && r.basis === "Źródło lub wydarzenie"
                      ? " • wg źródła"
                      : ""}
                  </span>
                  <strong>{r.title}</strong>
                  <small>
                    {r.subtitle}
                    {r.bid?.cityType ? " • " + r.bid.cityType : ""}
                  </small>
                  <div>
                    <span>{r.state}</span>
                    <b>
                      {r.deal && estimateFor(r) !== null
                        ? projected(r)
                        : r.amount
                          ? money(r.amount)
                          : r.bid
                            ? projected(r)
                            : r.channel}
                    </b>
                    <ChevronRight size={14} />
                  </div>
                </button>
              ))}
            {!list.length && (
              <div className="sa-detail">
                <p>Brak pozycji dla tego wyboru.</p>
                <button onClick={reset}>Pokaż całą Polskę</button>
              </div>
            )}
            {current && (
              <div className="sa-detail">
                <span style={{ color: hues[current.cat] }}>
                  {cats[current.cat]} · {current.state}
                </span>
                <h3>{current.title}</h3>
                <p>
                  {current.subtitle} • {current.channel}
                </p>
                {current.city && (
                  <button
                    onClick={() => {
                      if (current.city) {
                        focus(current.city[1], current.city);
                        select(current.key);
                      }
                    }}
                  >
                    <MapPin size={14} />
                    {current.city[0]} · pokaż na mapie
                  </button>
                )}
                {current.bid && (
                  <p>
                    <CalendarDays size={14} /> {dateLabel(current.bid.deadline)}{" "}
                    • czas polski
                  </p>
                )}
                {current.amount && (
                  <h3>
                    {money(current.amount)} <small>wartość CRM</small>
                  </h3>
                )}
                {current.lead?.created_at && (
                  <p>
                    Kontakt dodano{" "}
                    {current.lead.created_at
                      .slice(0, 10)
                      .split("-")
                      .reverse()
                      .join(".")}
                  </p>
                )}
                {nextDate && (
                  <p>
                    Następny krok •{" "}
                    {nextDate.slice(0, 10).split("-").reverse().join(".")}
                  </p>
                )}
                {current.bid?.cityType && (
                  <p>
                    {current.bid.cityType} • {current.bid.city}
                  </p>
                )}
                {current.tip && <p className="sa-note">{current.tip}</p>}
                {current.lead?.notes && (
                  <p>
                    {current.lead.notes.replace(
                      /https:\/\/www.instagram.com\/direct\/t\/\d+\//g,
                      "",
                    )}
                  </p>
                )}
                {current.deal?.notes && (
                  <details>
                    <summary>Notatki transakcji</summary>
                    <p>{current.deal.notes}</p>
                  </details>
                )}
                {entries.length > 0 && (
                  <details>
                    <summary>
                      Historia kontaktu ({entries.length}) •{" "}
                      {entries[0].contact_date.slice(0, 10)}
                    </summary>
                    {timeline(entries)}
                  </details>
                )}
                {current.bid?.market && current.bid.price && (
                  <h3>
                    {money(current.bid.price)} <small>roboczo netto</small>
                  </h3>
                )}
                <div className="sa-links">
                  {url && (
                    <a href={url} target="_blank" rel="noreferrer">
                      {current.bid ? "Ogłoszenie" : "Profil"}{" "}
                      <ArrowUpRight size={14} />
                    </a>
                  )}
                  {chat && (
                    <a href={chat} target="_blank" rel="noreferrer">
                      Rozmowa <ArrowUpRight size={14} />
                    </a>
                  )}
                  {current.lead && p.editLead && (
                    <button onClick={() => p.editLead?.(current.lead!.id)}>
                      Karta leada
                    </button>
                  )}
                  {current.deal && p.editDeal && (
                    <button onClick={() => p.editDeal?.(current.deal!.id)}>
                      Karta transakcji
                    </button>
                  )}
                </div>
                {(current.bid || current.deal) && (
                  <Calc
                    item={current}
                    data={calc[current.key]}
                    save={(a) => {
                      setSaved("");
                      setCalc({ ...calc, [current.key]: a });
                    }}
                  />
                )}
                <details>
                  <summary>
                    <SlidersHorizontal size={14} /> Lokalizacja •{" "}
                    {current.city ? current.basis : "do uzupełnienia"}
                  </summary>
                  <p>
                    Wybierz miasto i kliknij „Zapisz lokalnie”. Zmiana nie
                    edytuje CRM.
                  </p>
                  <input
                    list="sa-cities"
                    key={current.key}
                    placeholder="Wpisz miejscowość"
                    onChange={(e) => {
                      const v = e.target.value;
                      if (index.has(v)) {
                        setSaved("");
                        setChanges({ ...changes, [current.key]: v });
                        focus(-1);
                        select(current.key);
                      }
                    }}
                  />
                  <datalist id="sa-cities">
                    {towns.map((t) => (
                      <option key={townKey(t)} value={townKey(t)} />
                    ))}
                  </datalist>
                </details>
              </div>
            )}
          </div>
        </aside>
      </div>
      <footer>
        <span>
          Przegląd pomija archiwum, projekty wewnętrzne i pozostałe kontakty.
          Cała baza pokazuje wszystkie karty. Punkty pokazują miasta firm,
          wydarzeń lub projektów. Linie łączą rozsunięte punkty z ich
          lokalizacją. Dopasowania po nazwie i źródle wymagają potwierdzenia.
          Liczby oznaczają karty. Kwoty CRM nie potwierdzają płatności. Przycisk
          „Zapisz lokalnie” zachowuje założenia i miasta tylko na tym
          urządzeniu.
        </span>
        <span>
          Granice{" "}
          <a
            href="https://github.com/ppatrzyk/polska-geojson"
            target="_blank"
            rel="noreferrer"
          >
            GUGiK / PRG
          </a>{" "}
          · miejscowości{" "}
          <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
            GeoNames
          </a>{" "}
          ·{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
        </span>
      </footer>
    </section>
  );
}
