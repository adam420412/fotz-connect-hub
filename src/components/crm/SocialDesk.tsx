import { useMemo, useState } from "react";
import type { Lead, Deal } from "@/hooks/useCRM";
import {
  attributed,
  channels,
  example,
  posts,
  shortlist,
} from "../../lib/socialJanuary";
import { linkOf, type RadarData, type Prospect } from "../../lib/salesRadar";
import { norm } from "../../lib/linkedinCsv";

function Copy({ label, value }: { label: string; value: string }) {
  const [done, set] = useState("");
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set("Gotowe");
          } catch {
            set("Zaznacz tekst");
          }
        }}
      >
        {done || label}
      </button>
      {done === "Zaznacz tekst" && (
        <textarea
          readOnly
          aria-label={label}
          value={value}
          onFocus={(e) => e.target.select()}
        />
      )}
    </>
  );
}
type Props = {
  data: RadarData;
  leads: Lead[];
  deals?: Deal[];
  edit?: (id: string) => void;
  select?: (p: Prospect) => void;
  offline?: boolean;
};
export default function SocialDesk({
  data,
  leads,
  deals,
  edit,
  select,
  offline,
}: Props) {
  const [search, query] = useState(""),
    [ch, channel] = useState(""),
    [code, pick] = useState(""),
    [state, filter] = useState(""),
    [company, choose] = useState("");
  const hits = useMemo(() => attributed(leads, deals || []), [leads, deals]);
  const review = useMemo(
    () => attributed(leads, deals || [], true),
    [leads, deals],
  );
  const firms = useMemo(() => shortlist(data, leads), [data, leads]);
  const rows = posts.filter(
    (p) =>
      (!ch || ch === p.channel) &&
      norm(
        [p.code, p.date + ".01", p.project, p.offer.key, p.offer.name].join(
          " ",
        ),
      ).includes(norm(search)) &&
      (!state ||
        (state === "brak"
          ? p.pending
          : state === "gotowe"
            ? !p.pending
            : hits.some((h) => h.post === p))),
  );
  const current = rows.find((p) => p.code === code) || rows[0];
  const matched = hits.filter((h) => rows.some((p) => p.code === h.post.code));
  const firm = firms.find((p) => p.id === company) || firms[0];
  const demo =
    firm &&
    posts.find(
      (p) =>
        p.project === example(firm) && !p.pending && p.channel === "YouTube",
    );
  const pln = (value: number) =>
    value.toLocaleString("pl-PL", { style: "currency", currency: "PLN" });
  return (
    <div className="f27">
      <style>{styles}</style>
      <header>
        <span>FOTZ STUDIO　 /　 01.2027</span>
        <strong>Od filmu do zapytania</strong>
        <p>
          Stan planu z 29.12.2026 · czas polski. 68 wpisów na czterech kanałach,
          18 prób IG i 3 terminy do uzupełnienia. To zapis planu bez
          synchronizacji z kolejkami.
        </p>
      </header>
      <div className="stats">
        <div>
          <b>{rows.length}</b>pozycji w filtrze
        </div>
        <div>
          <b>{rows.filter((p) => p.pending).length}</b>do zaplanowania
        </div>
        {offline ? (
          <>
            <div>
              <b>{new Set(rows.map((p) => p.offer.key)).size}</b>ofert w filtrze
            </div>
            <div>
              <b>{firms.length}</b>firm do oceny
            </div>
          </>
        ) : (
          <>
            <div>
              <b>{matched.length}</b>przypisanych kontaktów
            </div>
            <div>
              <b>
                {deals ? pln(matched.reduce((s, h) => s + h.value, 0)) : "—"}
              </b>
              wygrane w PLN · widoczne dane
            </div>
          </>
        )}
      </div>
      <div className="line">
        <input
          type="search"
          aria-label="Szukaj publikacji"
          placeholder="Projekt, branża, kod lub data, np. 09.01"
          value={search}
          onChange={(e) => query(e.target.value)}
        />
        <select
          aria-label="Kanał"
          value={ch}
          onChange={(e) => channel(e.target.value)}
        >
          <option value="">Wszystkie kanały</option>
          {Object.values(channels).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select
          aria-label="Stan planu"
          value={state}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Cały plan</option>
          <option value="gotowe">W kolejce wg planu</option>
          <option value="brak">Do zaplanowania</option>
          {!offline && <option value="wynik">Z kontaktem</option>}
        </select>
        <button
          type="button"
          onClick={() => {
            query("");
            filter("");
            channel("");
            pick("");
          }}
        >
          Wyczyść
        </button>
      </div>
      {current ? (
        <div className="pair">
          <div className="list">
            {rows.map((p) => (
              <button
                type="button"
                key={p.code}
                aria-pressed={p === current}
                onClick={() => pick(p.code)}
              >
                <small>
                  {p.date}.01　{p.clock}　·　{p.channel}
                  {p.channel === "Instagram" ? " / próba" : ""}
                  {p.pending ? " / do wpisania" : ""}
                </small>
                <b>{p.project}</b>
              </button>
            ))}
          </div>
          <article key={current.code}>
            <span>
              {current.code}　 /　 {current.project}
            </span>
            <h3>{current.offer.name}</h3>
            {current.pending && (
              <p>
                Ten termin wymaga potwierdzenia w kolejce. Do tego czasu jest
                wyłączony z pomiaru.
              </p>
            )}
            <blockquote>{current.cta}</blockquote>
            <p>
              <b>Pierwsze pytanie</b>　{current.offer.question}
            </p>
            <div className="line">
              <Copy label="Kopiuj zachętę" value={current.cta} />
              <Copy label="Kopiuj pytanie" value={current.offer.question} />
              <Copy label="Kopiuj link UTM" value={current.link} />
              <Copy label="Kopiuj kod CRM" value={current.tag} />
            </div>
            <div className="line">
              <a href={current.offer.url} target="_blank" rel="noreferrer">
                Oferta bez UTM ↗
              </a>
              {current.watch && (
                <a href={current.watch} target="_blank" rel="noreferrer">
                  Film po publikacji ↗
                </a>
              )}
            </div>
            <p>
              Link do oferty stosuj w odpowiedziach dotyczących tego filmu. Przy
              potwierdzonym zapytaniu bez UTM wklej {current.tag} do notatki
              nowego kontaktu. Samo hasło „{current.offer.key}” nie wskazuje
              konkretnego filmu.
            </p>
            {!offline &&
              matched
                .filter((h) => h.post === current)
                .map(({ lead, value }) => (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => edit?.(lead.id)}
                  >
                    {lead.company || lead.name} · {lead.status} · {pln(value)}
                  </button>
                ))}
          </article>
        </div>
      ) : (
        <p>Brak wyników. Zmień filtr lub wyczyść wyszukiwanie.</p>
      )}
      <details>
        <summary>Jak odczytywać wyniki</summary>
        <p>
          Linki i opisy są przygotowane do użycia. Wcześniejsze publikacje
          zachowują swoje opisy. CRM wymaga danych UTM kampanii fotz_2027_01 i
          zgodnego kodu albo jednoznacznego znacznika w notatce. Pomijamy
          konflikty, znane płatne źródła i kontakty utworzone przed planowaną
          godziną. Liczymy raz każdy identyfikator kontaktu i każdą powiązaną
          wygraną w PLN. Sprawdź rzeczywisty moment emisji. Kwoty oznaczają
          wartość transakcji.
          {offline
            ? " Ten plik działa bez dostępu do danych klientów CRM."
            : ""}
        </p>
      </details>
      {!offline && review.length > 0 && (
        <details>
          <summary>
            Do sprawdzenia poza wynikiem planu · {review.length} kontaktów
          </summary>
          <p>
            Wszystkie kanały, niezależnie od filtrów. Kody dodatkowych
            publikacji i trzech terminów oczekujących na wpisanie. Przed
            rozliczeniem sprawdź czas emisji, materiał i źródło zapytania.
            Poniższe wartości są oddzielone od sumy powyżej.
          </p>
          <div className="line">
            {review.map(({ post, lead, value }) => (
              <button
                type="button"
                key={lead.id}
                onClick={() => edit?.(lead.id)}
              >
                {post.code} · {post.channel} · {lead.company || lead.name} ·{" "}
                {lead.status} · {pln(value)}
              </button>
            ))}
          </div>
        </details>
      )}
      {firm && (
        <>
          <h3>Firmy do weryfikacji　 /　{firms.length}</h3>
          <p>
            Pierwszeństwo mają styczniowe targi. Lista pochodzi z Radaru.{" "}
            {offline
              ? "Przed kontaktem sprawdź kartę CRM i historię rozmów."
              : "Pominięto rozpoznane kontakty i firmy z listy powrotów."}{" "}
            Wybór filmu jest propozycją do oceny.
          </p>
          <div className="pair">
            <div className="list">
              {firms.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  aria-pressed={firm === p}
                  onClick={() => choose(p.id)}
                >
                  <small>{p.event}</small>
                  <b>{p.name}</b>
                </button>
              ))}
            </div>
            <article key={firm.id}>
              <span>{firm.segment}</span>
              <h3>{firm.name}</h3>
              <p>{firm.signal}</p>
              <blockquote>{firm.offer}</blockquote>
              <p>{firm.question}</p>
              <div className="line">
                {linkOf(firm.source) && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={linkOf(firm.source)}
                  >
                    Źródło ↗
                  </a>
                )}
                {linkOf(firm.url) && (
                  <a target="_blank" rel="noreferrer" href={linkOf(firm.url)}>
                    Strona firmy ↗
                  </a>
                )}
              </div>
              <div className="line">
                {demo && (
                  <button
                    type="button"
                    onClick={(e) => {
                      query(demo.project);
                      channel("");
                      pick(demo.code);
                      filter("");
                      e.currentTarget.closest(".f27")?.scrollIntoView();
                    }}
                  >
                    Zobacz plan · {demo.project}
                  </button>
                )}
                {select && (
                  <button type="button" onClick={() => select(firm)}>
                    Otwórz w Radarze
                  </button>
                )}
                <Copy
                  label="Kopiuj brief"
                  value={[
                    firm.name,
                    firm.signal,
                    firm.source,
                    firm.offer,
                    firm.question,
                    "Przykład FOTZ · " + example(firm),
                    firm.check,
                    "Do sprawdzenia. Bez wysyłki.",
                  ].join("\n")}
                />
              </div>
            </article>
          </div>
        </>
      )}
    </div>
  );
}
const styles = `
.f27{--ink:#182d32;--paper:#f0f3f1;--teal:#086654;--line:#d6e0db;display:grid;gap:16px;min-width:0;grid-template-columns:100%;font:15px/1.5 system-ui,sans-serif;color:var(--ink);background:var(--paper);border-radius:18px;padding:clamp(12px,2vw,24px);overflow-wrap:anywhere;color-scheme:light;container-type:inline-size}
.f27 *{box-sizing:border-box}
.f27 header{background:#122c31;color:#f5fff8;border-radius:14px;padding:clamp(18px,3vw,34px)}
.f27 header strong{display:block;font-size:clamp(26px,4vw,48px);letter-spacing:-.05em;line-height:1.13;margin:14px 0}
.f27 p,.f27 blockquote,.f27 h3{margin:0}
.f27 header p{max-width:720px;color:#c5dad6}
.f27 span,.f27 small{font-weight:650;font-size:12px;letter-spacing:.045em}
.f27 header span{color:#bbf986}
.f27 .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;font-size:13px}
.f27 .stats div,.f27 article,.f27 .list{background:white;border:1px solid var(--line);border-radius:14px;padding:16px;min-width:0}
.f27 .stats b{font-size:clamp(22px,2.4vw,32px);display:block;letter-spacing:-.05em}
.f27 .line{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.f27 :is(input,textarea,select,button){border-radius:9px;padding:10px 12px;color:var(--ink);font:inherit;font-size:14px;border:1px solid var(--line);background:white;min-width:0;max-width:100%}
.f27 :is(input,textarea){flex:1 1 270px}
.f27 :is(button,a,summary){cursor:pointer;font-weight:600}
.f27 button:hover,.f27 button[aria-pressed=true]{background:var(--teal);color:white}
.f27 a{color:var(--teal);text-decoration:underline;text-underline-offset:3px;margin-right:10px}
.f27 .pair{display:grid;grid-template-columns:minmax(0, .83fr) minmax(0,1.4fr);gap:14px}
.f27 .list{max-height:490px;overflow:auto;padding:6px}
.f27 .list button{display:grid;gap:3px;text-align:left;width:100%;border:0;padding:13px}
.f27 .list small{opacity:.83}
.f27 article{display:grid;gap:15px;align-content:start;padding:clamp(14px,2.5vw,28px)}
.f27 article span{color:var(--teal)}
.f27 h3{font-size:24px;line-height:1.2;letter-spacing:-.035em;font-weight:700}
.f27 blockquote{font-size:17px;padding:14px 16px;border-radius:4px 12px 12px 4px;background:#edf8e7;border-left:4px solid #78bc56;font-weight:550}
.f27 article p:last-child,.f27 details{font-size:14px;color:#476365}
.f27 details p{padding:10px 0}
@container(max-width:700px){.f27 .stats{grid-template-columns:1fr 1fr}.f27 .pair{grid-template-columns:100%}.f27 .list{max-height:210px}.f27 .stats div{padding:10px}}
`;
