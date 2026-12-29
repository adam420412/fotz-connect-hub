import type { Lead, ContactHistory } from "@/hooks/useCRM";
import { calendarDate, warsawToday } from "@/lib/workingDays";
import { normalizeLegacySource } from "@/lib/growthSources";
import { norm, profileKey } from "@/lib/linkedinCsv";

export const AI = {
  request: "FOTZ AI · prośba o szkic",
  review: "FOTZ AI · prośba o weryfikację",
  checked: "FOTZ AI · ocena",
  draft: "FOTZ AI · szkic",
  hold: "FOTZ AI · wstrzymane",
  cancel: "FOTZ AI · anulowano",
};
export const labels = {
  planned: "Terminy", check: "Do sprawdzenia", invitation: "Zaproszenia",
  wait: "Czekamy", hold: "Wstrzymane", closed: "Zamknięte",
};
export type Group = keyof typeof labels;

export function isLinkedin(l: Lead) {
  const source = l.source_channel || l.source || "";
  return ["linkedin", "kanbox", "linkedin_kanbox"].includes(norm(source)) ||
    (!l.source_channel && normalizeLegacySource(source) === "linkedin_kanbox");
}

export function groupFor(l: Lead): Group {
  const step = norm(l.next_step);
  if (["lost", "won", "converted", "closed"].includes(l.status)) return "closed";
  const evidence = step + " " + norm(l.notes);
  if (/nie pisac(?! mailem)|nie kontaktowac|nie wracac|nie zyczy sobie|nie (?:jestem |jest )?zainteresowan|odmowa|rezygnuje|\bstop\b/.test(evidence))
    return "hold";
  if (/duplikat|odseparowac|bez wznowienia/.test(step)) return "hold";
  if (/stan zaproszenia|sprawdzic zaproszenie/.test(step)) return "invitation";
  if (/^(po)?czeka(c|my|m)\b/.test(step) && !/jesli cisza/.test(step)) return "wait";
  if (/nie pisac|nie ponawiac|bez ponawiania na linkedin/.test(evidence)) return "hold";
  if (!l.next_step_date || !step || step === "brak" || /weryfikuje|do weryfikacji/.test(step)) return "check";
  return "planned";
}

// Undated reviews and checks of invitations belong in the desk, never on a call list.
export function skipDaily(l: Lead) {
  if (!isLinkedin(l)) return false;
  const g = groupFor(l);
  return g === "closed" || g === "hold" || g === "wait" || g === "invitation";
}

export function profile(l: Lead): string | null {
  const supplied = l.external_url?.trim() || "";
  const original = l.notes?.match(/oryginalny adres\)\s+(https:\/\/[^\s]+)/i)?.[1];
  const raw = original && profileKey(original) && profileKey(original) === profileKey(supplied) ? original : supplied;
  const key = profileKey(raw);
  if (!key || key === "." || key === "..") return null;
  const slug = raw.split(/\/in\//i)[1].split(/[?#/]/)[0];
  return "https://www.linkedin.com/in/" + encodeURIComponent(decodeURIComponent(slug)) + "/";
}
export function thread(l: Lead) {
  return l.notes?.match(/(?:^|\s)(https:\/\/www\.linkedin\.com\/messaging\/thread\/[A-Za-z0-9_=-]+\/?)(?=\s|$)/)?.[1];
}
function keys(l: Lead) {
  const p = profileKey(profile(l)), n = norm(l.name), e = norm(l.email);
  return [p && "p:" + p, n && "n:" + n, e.includes("@") && "e:" + e].filter(Boolean) as string[];
}
export function deskRows(leads: Lead[], history: ContactHistory[], today = warsawToday()) {
  const matches = new Map<string, Set<string>>();
  const byLead = new Map<string, ContactHistory[]>();
  for (const l of leads) for (const key of keys(l)) {
    if (!matches.has(key)) matches.set(key, new Set());
    matches.get(key)!.add(l.id);
  }
  for (const h of history) if (h.lead_id) {
    if (!byLead.has(h.lead_id)) byLead.set(h.lead_id, []);
    byLead.get(h.lead_id)!.push(h);
  }
  return leads.filter(isLinkedin).map(lead => {
    const initial = groupFor(lead);
    const date = lead.next_step_date ? calendarDate(lead.next_step_date) : "";
    const entries = (byLead.get(lead.id) || []).sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
    const signal = entries.find(x => x.contact_type === "note" && Object.values(AI).includes(x.subject || ""));
    const request = signal?.subject === AI.request || signal?.subject === AI.review;
    const draft = signal?.subject === AI.draft;
    const changed = Boolean(signal && (Date.parse(lead.updated_at) > Date.parse(signal.created_at) ||
      entries.some(x => x.contact_type !== "note" && Date.parse(x.created_at) > Date.parse(signal.created_at))));
    const duplicate = keys(lead).some(k => (matches.get(k)?.size || 0) > 1);
    const campaign = lead.notes?.match(/Weryfikacja Kanbox (\d+)/i)?.[1] || "";
    const overdue = initial === "planned" && date < today;
    const group = overdue ? "check" as const : initial;
    const canDraft = group === "planned" && !duplicate && !overdue && !/czekamy|jesli cisza|do potwierdzenia|bez ponaglen|decyduje/.test(norm(lead.next_step));
    const rank = draft && !changed && canDraft ? 0 : request ? 1 :
      group === "planned" && !overdue ? 2 : group === "check" || overdue ? 3 :
      group === "invitation" ? 4 : group === "wait" ? 5 : group === "hold" ? 6 : 7;
    return { lead, group, date, entries, signal, request, draft, duplicate, campaign, overdue, canDraft, changed, rank };
  }).sort((a,b) => a.rank-b.rank || a.date.localeCompare(b.date) || a.lead.name.localeCompare(b.lead.name,"pl"));
}
export type DeskRow = ReturnType<typeof deskRows>[number];
