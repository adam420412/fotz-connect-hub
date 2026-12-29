import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays, Clipboard, RefreshCw, Search, Sparkles } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { Lead, ContactHistory } from "@/hooks/useCRM";
import { AI, deskRows, labels, profile, thread, type DeskRow } from "@/lib/linkedinDesk";
import { norm } from "@/lib/linkedinCsv";
import { calendarDate, warsawToday } from "@/lib/workingDays";
import LinkedinImport from "./LinkedinImport";

type Props = {
  leads: Lead[];
  history: ContactHistory[];
  editLead: (id: string) => void;
  save: (id: string, subject: string, body: string) => Promise<unknown>;
};
const datePL = (date: string) => date ? calendarDate(date).split("-").reverse().join(".") : "Bez terminu";
const filters = { all: "Wszystkie", planned: "Terminy", check: "Do sprawdzenia", invitation: "Zaproszenia",
  wait: "Czekamy", hold: "Wstrzymane", closed: "Zamknięte", duplicate: "Możliwe duplikaty", request: "W kolejce AI", draft: "Szkice AI" };
function fits(r: DeskRow, key: string) {
  return key === "all" || r.group === key || (key === "duplicate" && r.duplicate) ||
    (key === "request" && r.request) || (key === "draft" && r.draft);
}
const prompt = "Obsłuż kolejkę LinkedIn w FOTZ Studio Hub według docs/linkedin.md z repozytorium fotz-connect-hub. Zapisz tylko oceny, szkice lub powody wstrzymania w CRM. Bez wysyłki.";
export default function LinkedinDesk({ leads, history, editLead, save }: Props) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [campaign, setCampaign] = useState("");
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const query = useQueryClient();
  const today = warsawToday();
  const rows = useMemo(() => deskRows(leads, history, today), [leads, history, today]);
  const csv = useMemo(() => {
    const groups = new Map(rows.map(r => [r.lead.id, labels[r.group]]));
    return leads.map(l => ({ name: l.name, company: l.company, profile: profile(l), stage: groups.get(l.id) || "inne źródło" }));
  }, [leads, rows]);
  const campaigns = Array.from(new Set(rows.map(r => r.campaign).filter(Boolean))).sort();
  const scope = rows.filter(r => (!campaign || r.campaign === campaign) &&
    norm([r.lead.name, r.lead.company, r.lead.email, r.lead.next_step, r.lead.external_url, r.campaign].join(" ")).includes(norm(search)));
  const visible = scope.filter(r => fits(r, filter));
  const active = visible.find(r => r.lead.id === id) || visible[0];
  const refresh = async () => {
    setBusy(true);
    try {
      await Promise.all(["leads","contact_history"].map(key => query.invalidateQueries({queryKey: [key]})));
    } finally { setBusy(false); }
  };

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="font-semibold text-xl">Relacje na LinkedIn</h2>
        <p className="text-sm text-muted-foreground">Dane z CRM · {rows.length} kart · bez automatycznej wysyłki</p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" asChild><Link to="/moj-dzien"><CalendarDays className="w-4 h-4 mr-2"/>Mój dzień</Link></Button>
        <Button size="sm" variant="outline" onClick={refresh} disabled={busy}><RefreshCw className="w-4 h-4 mr-2"/>Odśwież</Button>
      </div>
    </div>
    <div className="rounded-xl border bg-card p-4 space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 w-4 h-4 text-muted-foreground"/>
          <Input className="pl-9" placeholder="Osoba, firma, e-mail lub kolejny krok" aria-label="Szukaj w relacjach"
            value={search} onChange={e => setSearch(e.target.value)}/>
        </div>
        <select className="rounded-md border bg-background px-3 py-2 text-sm" aria-label="Kampania" value={campaign} onChange={e => setCampaign(e.target.value)}>
          <option value="">Wszystkie kampanie</option>
          {campaigns.map(c => <option key={c} value={c}>Kanbox · {c}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap gap-1">
        {Object.entries(filters).map(([key,title]) => <Button size="sm" key={key} aria-pressed={key === filter}
          className="text-xs h-8 gap-2 px-2.5" variant={key === filter ? "default" : "ghost"}
          onClick={() => {setFilter(key); setId("");}}>{title}<span className="opacity-70 tabular-nums">{scope.filter(r => fits(r,key)).length}</span></Button>)}
      </div>
    </div>
    {today < "2027-01-04" && <p className="text-sm border-l-2 border-amber-500 pl-3">Przerwa w kontakcie do 3 stycznia włącznie. Teraz tylko przegląd i przygotowanie szkiców.</p>}
    {active ? <div className="grid gap-4 lg:grid-cols-[minmax(260px,2fr)_minmax(0,3fr)]">
      <div className="rounded-xl border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b text-xs font-medium text-muted-foreground">Wyniki · {visible.length} z {rows.length}</div>
        <div className="divide-y overflow-y-auto max-h-[32vh] lg:max-h-[68vh]" key={filter + search + campaign}>
          {visible.map(r => <button key={r.lead.id} type="button" aria-pressed={r === active} onClick={() => setId(r.lead.id)}
            className={"block w-full text-left px-4 py-3 hover:bg-muted/70 border-l-2 " + (r === active ? "bg-primary/10 border-l-primary" : "border-l-transparent")}>
            <span className="block font-medium truncate">{r.lead.name}</span>
            <span className="block text-xs text-muted-foreground truncate pt-0.5">{r.lead.company || "Bez firmy"}</span>
            <span className="mt-2 flex flex-wrap gap-2 text-xs items-center">
              <Badge variant="secondary">{labels[r.group]}</Badge>
              {r.draft && <span className="text-primary">Szkic AI</span>}{r.request && <span>W kolejce</span>}
              {r.duplicate && <span>Sprawdź dane</span>}
              {r.date && <span className="ml-auto tabular-nums text-muted-foreground">{datePL(r.date)}</span>}
            </span>
          </button>)}
        </div>
      </div>
      <ContactPanel key={active.lead.id} row={active} save={save} editLead={editLead} />
    </div> : <div className="text-center rounded-xl border p-8">
      <p className="mb-3">Brak kart dla wybranych filtrów.</p>
      <Button variant="outline" onClick={() => {setSearch(""); setCampaign(""); setFilter("all");}}>Pokaż wszystkie</Button>
    </div>}
    <LinkedinImport base={csv} />
  </section>;
}

function ContactPanel({row, save, editLead}: Pick<Props, "save" | "editLead"> & {row: DeskRow}) {
  const {lead, group, draft, request, signal, canDraft, duplicate, overdue, changed} = row;
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const {toast} = useToast();
  const profileURL = profile(lead);
  const topic = thread(lead);
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast({title:"Skopiowano"}); }
    catch {toast({title:"Zaznacz i skopiuj tekst ręcznie."});}
  };
  const write = async (subject: string, body: string) => {
    if (lock.current || !body.trim()) return;
    if (subject === AI.request && (!canDraft || request || (draft && !changed))) return;
    lock.current = true;
    setSaving(true);
    try {
      await save(lead.id, subject, body.trim());
      if (subject === "LinkedIn · notatka wewnętrzna") setNote("");
    } catch { /* useCRM handles the error and the input remains editable. */ }
    finally { lock.current = false; setSaving(false); }
  };
  return <article className="min-w-0 rounded-xl bg-card border p-4 sm:p-5 space-y-4 [overflow-wrap:anywhere]">
    <div className="flex justify-between flex-wrap gap-3">
      <div><h3 className="font-semibold text-xl">{lead.name}</h3>
        <p className="text-muted-foreground text-sm">{lead.company || "Bez firmy"}{row.campaign && " · Kanbox " + row.campaign}</p>
      </div>
      <Button variant="outline" size="sm" onClick={() => editLead(lead.id)}>Otwórz kartę CRM</Button>
    </div>
    <div className="rounded-lg bg-muted/50 p-3 text-sm space-y-2">
      <div className="flex flex-wrap items-center gap-2"><Badge variant="secondary">{labels[group]}</Badge>
        <span className="font-medium">{datePL(row.date)}</span></div>
      <p>{lead.next_step || "Brak kolejnego kroku."}</p>
      {duplicate && <p className="font-medium">Podobne dane na innej karcie. Sprawdź osobę, firmę i historię.</p>}
      {overdue && <p>Termin minął. Sprawdź, co wydarzyło się później.</p>}
      {!canDraft && <p className="text-muted-foreground">Przygotowanie nowego szkicu jest wstrzymane. Sprawdź ustalenia w historii.</p>}
    </div>
    <div className="flex gap-2 flex-wrap">
      {[[profileURL,"Profil LinkedIn"],[topic,"Wątek LinkedIn"]].map(([href,label]) => href ?
        <Button variant="outline" size="sm" key={label} asChild><a href={href} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight className="w-4 h-4 ml-1"/></a></Button> : null)}
    </div>
    <div className="border rounded-lg p-4 space-y-3 text-sm">
      <h4 className="font-semibold flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary"/>Agent sprzedaży · {draft ? "szkic do oceny" : request ? "oczekuje na opracowanie" : signal?.subject === AI.checked ? "ocena sprawy" : "na żądanie"}</h4>
      {(draft || signal?.subject === AI.hold || signal?.subject === AI.checked) && <p className="whitespace-pre-line">{signal?.content}</p>}
      {draft && (changed || !canDraft) && <p className="font-medium">Szkic archiwalny. Sprawdź aktualne ustalenia.</p>}
      {draft && !changed && canDraft && <Button variant="outline" size="sm" onClick={() => copy(signal!.content)}><Clipboard className="mr-2 w-4 h-4"/>Kopiuj szkic</Button>}
      {group === "check" && !duplicate && !request && <Button size="sm" variant="outline" disabled={saving}
        onClick={() => write(AI.review, "Oceń aktualność sprawy i wskaż, co trzeba sprawdzić. Bez szkicu i wysyłki.")}>Poproś AI o ocenę sprawy</Button>}
      {canDraft && !request && (!draft || changed) && <Button size="sm" disabled={saving} onClick={() => write(AI.request, "Sprawdź historię i przygotuj jeden szkic do oceny. Bez wysyłki.")}>Dodaj do kolejki AI</Button>}
      {request && <Button size="sm" variant="outline" disabled={saving} onClick={() => write(AI.cancel, "Wycofano prośbę o szkic.")}>Wycofaj z kolejki</Button>}
      <details open={request}>
        <summary className="cursor-pointer text-muted-foreground">Jak uruchomić agenta?</summary>
        <p className="mt-2">Kolejka zapisuje prośby w CRM. Wklej poniższe polecenie w rozmowie z agentem FOTZ w ChatGPT, a po jego odpowiedzi odśwież widok.</p>
        <p className="my-2 rounded-md p-2 bg-muted">{prompt}</p>
        <Button size="sm" variant="outline" onClick={() => copy(prompt)}>Kopiuj polecenie</Button>
      </details>
    </div>
    {lead.notes && <details className="text-sm">
      <summary className="cursor-pointer font-medium">Ustalenia z karty CRM</summary>
      <div className="whitespace-pre-wrap pt-2">{lead.notes}</div>
    </details>}
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">Historia i notatki · {row.entries.length}</summary>
      <ol className="divide-y max-h-80 overflow-y-auto">{row.entries.map(h => <li key={h.id} className="py-3">
        <p className="text-xs text-muted-foreground mb-1">{datePL(h.contact_date)} · {h.subject || h.contact_type}</p>
        <p className="whitespace-pre-wrap">{h.content}</p>
      </li>)}</ol>
    </details>
    <div className="space-y-2">
      <Textarea value={note} maxLength={3000} onChange={e => setNote(e.target.value)} aria-label="Notatka wewnętrzna" placeholder="Notatka wewnętrzna dla zespołu CRM"/>
      <Button size="sm" variant="outline" disabled={saving || !note.trim()} onClick={() => write("LinkedIn · notatka wewnętrzna",note)}>Zapisz notatkę</Button>
    </div>
  </article>;
}
