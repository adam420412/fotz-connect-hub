import type {Lead, CreateLeadInput} from "@/hooks/useCRM";
import {norm} from "./linkedinCsv";

export type Prospect={
  name:string; id:string; segment:string; city:string|null; event:string; year:number|null; source:string; url:string|null;
  signal:string; stand:string|null; domain:string; cls:string; score:number; parts:number[]; offer:string; question:string;
  example:string; compare:string; check:string; status:"research"; place:string|null;
};
export type Revisit={company:string;lead_id:string|null;thread_url:string;date:string;fact:string;next:string;hold:boolean;reason:string};
export type RadarData={items:Prospect[];returns:Revisit[];date:string};

export function decodeRadar(entries: {key:string;payload:unknown}[]): RadarData {
  const values:RadarData={items:[],returns:[],date:""};
  const unique=new Set<string>();
  for (const {key,payload} of entries) {
    if (!key.startsWith("radar:27:")) continue;
    const block=payload as {schema:number;date:string;items?:Prospect[];returns?:Revisit[]};
    if (block?.schema!==1||!block.date||(values.date&&block.date!==values.date)) throw Error("Niezgodne wersje danych");
    values.date=block.date;
    for(const x of block.items||[]){
      if (!x.id||unique.has(x.id)||!x.name||!x.source||x.status!=="research"||!Number.isInteger(x.score)||x.score<0||x.score>100||
        x.parts?.length!==5||x.parts.reduce((n,k)=>n+k,0)!==x.score) throw Error("Sprawdź pochodzenie i ocenę firm");
      values.items.push(x);unique.add(x.id);
    }
    values.returns.push(...(block.returns||[]));
  }
  if(!values.items.length)throw Error("Brak dostępu do listy firm");
  return values;
}

export function linkOf(s?:string|null){
  try{const u=new URL(s||"");return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?u.href:undefined;}catch{return undefined}
}

const clean=(s?:string|null)=>norm(s||"").replace(/\b(spolka|polska|poland|sa|sp|gmbh|ltd|z o o)\b/g,"").replace(/[^a-z0-9]/g,"");
export function related(p:Prospect, leads:Lead[]){
  const n=clean(p.name);
  return leads.filter(l=>{
    if(l.source_provider==="sales_radar"&&l.external_id===p.id)return true;
    const domain=(l.email||"").toLowerCase().split("@")[1];
    if(p.domain&&domain&&(domain===p.domain||domain.endsWith("."+p.domain)))return true;
    return [l.company,l.name].some(v=>{const s=clean(v);return !!s&&!!n&&(s===n||Math.min(s.length,n.length)>=6&&(s.includes(n)||n.includes(s)))});
  });
}
export function fits(p:Prospect,term:string,group:string,place:string){
 return (!group||group===p.cls)&&(!place||place===p.place)&&norm([p.name,p.domain,p.cls,p.event,p.signal,p.place,p.segment,p.stand].join(" ")).includes(norm(term));
}
export function asBrief(p:Prospect){
 if (p.status!=="research")throw Error("Niewłaściwy etap");
 return {schema:"fotz-radar/1",name:p.name,segment:p.segment,signal:p.signal,offer:p.offer,question:p.question,example:p.example,status:p.status,score:p.score,source:p.source,send:false};
}

export function asLead(p:Prospect,person:string,evidence:string):CreateLeadInput {
 if(!person.trim()||!evidence.trim()||p.status!=="research")throw Error("Wymagana weryfikacja");
 return {name:person.trim(),company:p.name,source:"manual",source_channel:"manual",source_provider:"sales_radar",external_id:p.id,
  source_detail:p.event,external_url:linkOf(p.url)||linkOf(p.source)||null,status:"new",next_step_date:null,
  next_step:"Zweryfikować kanał i zgodę na kolejny krok. Bez automatycznej wysyłki.",
  notes:[p.signal,p.source,"Weryfikacja zespołu",evidence.trim(),"Kierunek rozmowy",p.offer,p.question].join("\n")};
}

export function reviewText(p:Prospect){
 return ["Sprawdź firmę "+p.name+" przed kontaktem.",p.signal,p.source,
 "Pomysł do sprawdzenia — "+p.offer+".",p.question,p.check,
 "Zapisz w CRM wynik, źródło i jeden kolejny krok. Bez wysyłek i rezerwacji."].join("\n");
}
