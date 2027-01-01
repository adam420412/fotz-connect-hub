// No network. A form ID is set by the operator after creating a new Meta form.
export function routeForm(base: Readonly<Record<string,string>>, id: string, www?: string, video?: string): string | undefined {
  if (Object.hasOwn(base,id)) return base[id];
  if (!/^\d{6,30}$/.test(id) || www === video) return;
  if (id === www) return 'meta:lead-form:www-b2b-2027';
  if (id === video) return 'meta:lead-form:wideo-b2b-2027';
}

export function budgetFloor(input: string | null): number | null {
  if (!input) return null;
  const s=input.toLowerCase().trim().replace(/[\u00A0\u202F]/g,' ').replace(/(\d) (?=\d{3}\b)/g,'$1');
  if (/^(?:do\b|mniej|poniżej|ponizej|<|maks|około|ok\.|brak|nie)/.test(s)) return null;
  const m=s.match(/^(?:od\s*|powyżej\s*|powyzej\s*|>\s*)?(\d+(?:[.,]\d{1,2})?)\s*(k|tys\.?)?\s*(?:(?:-|–|—|do)\s*(\d+(?:[.,]\d{1,2})?)\s*(k|tys\.?)?)?\s*\+?\s*(?:zł|zl|pln)?\s*(?:netto)?$/);
  if (!m) return null;
  const min=Number(m[1].replace(',','.'));
  const floor=min*((m[2] || (m[4] && min<100))?1000:1);
  if(m[3] && Number(m[3].replace(',','.'))*(m[4]?1000:1)<floor) return null;
  return floor;
}
export function fitsBudget(value:string|null, offer: string|null, detail:string, legacy:boolean):boolean {
  const floor=budgetFloor(value);
  // Form route wins over any client-provided offer identifier.
  if(detail==='meta:lead-form:www-b2b-2027') return floor!==null && floor>=(offer==='WWW_2000'?2000:6000);
  if(detail==='meta:lead-form:wideo-b2b-2027') return floor!==null && floor>=4990;
  if(offer==='WWW_2000') return floor!==null && floor>=2000;
  if(offer==='WWW_6000') return floor!==null && floor>=6000;
  if(offer==='VIDEO_4990') return floor!==null && floor>=4990;
  return legacy;
}
