import SocialDesk from "./SocialDesk";
import { useMemo, useState } from "react";
import { MapPinned, Search, Download, Clipboard, RefreshCw, ExternalLink, ChevronDown } from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import type {Lead,Deal,ContactHistory,CreateLeadInput} from "@/hooks/useCRM";
import {asBrief,asLead,fits,related,reviewText,linkOf,type Prospect,type RadarData} from "@/lib/salesRadar";
import {norm} from "@/lib/linkedinCsv";
import RadarQuote from "./RadarQuote";
import geo from "./polska.json";

type Props={data:RadarData;leads:Lead[];deals?:Deal[];history:ContactHistory[];edit?:(id:string)=>void;create?:(v:CreateLeadInput)=>Promise<unknown>;refresh?:()=>void;rytm?:string};
const card="rounded-xl border bg-card p-4 space-y-3 min-w-0";
const muted="text-sm text-muted-foreground";
const label="text-xs font-semibold tracking-wider uppercase text-muted-foreground";
const select="appearance-none w-full min-w-0 rounded-lg bg-background border pl-3 pr-9 h-10 text-sm";
function Pick({value,set,options,placeholder}:{value:string;set:(v:string)=>void;options:string[];placeholder:string}) {
  return <div className="relative min-w-0"><select aria-label={placeholder} value={value} onChange={e=>set(e.target.value)} className={select}>
    <option value="">{placeholder}</option>{options.map(x=><option key={x}>{x}</option>)}</select>
    <ChevronDown className="pointer-events-none absolute right-3 top-3 h-4 w-4"/></div>
}
function External({url,children}:{url?:string|null;children:string}){
 const href=linkOf(url);
 return href?<a className="inline-flex items-center gap-1 underline underline-offset-4 text-sm font-medium" href={href} target="_blank" rel="noopener noreferrer">{children}<ExternalLink size={14}/></a>:null;
}
function Copy({value,title}:{value:string;title:string}){
 const [msg,set]=useState("");
 return <><Button size="sm" variant="outline" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(value);set("Skopiowano")}catch{set("Zaznacz tekst ręcznie")}}}><Clipboard size={15} className="mr-1"/>{title}</Button>{msg&&<span className={muted} role="status">{msg}</span>}{msg==="Zaznacz tekst ręcznie"&&<Textarea readOnly value={value} onFocus={e=>e.target.select()}/>}</>;
}
function download(p:Prospect){
 const url=URL.createObjectURL(new Blob([JSON.stringify(asBrief(p),null,2)],{type:"application/json"}));
 const a=document.createElement("a");a.href=url;a.download=p.id.replace(/[^a-z0-9-]/gi,"")+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}

function MiniMap({items,place,set}:{items:Prospect[];place:string;set:(n:string)=>void}){
 const towns=geo.cities as [string,number,number,number,number][];
 const sites=Array.from(new Set(items.map(x=>x.place).filter(Boolean))).map(s=>{
 const t=towns.filter(a=>norm(a[0])===norm(s));
 const point=t.length===1?t[0]:undefined;return {s,point,count:items.filter(x=>x.place===s).length};
 }).sort((a,b)=>b.count-a.count);
 return <div className={card}>
 <div className="flex items-center justify-between flex-wrap gap-2"><h3 className="font-semibold">Miejsca realizacji</h3><button className="underline text-sm" onClick={()=>set("")}>Wszystkie miasta</button></div>
 <div className="grid gap-4 sm:grid-cols-2 items-center">
 <svg className="max-h-72 mx-auto w-full" viewBox="-12 -12 710 675" role="group" aria-label="Mapa miejscowości z listy firm">
 {geo.areas.map(([name,path])=><path key={String(name)} fill="currentColor" fillOpacity=".095" stroke="currentColor" strokeOpacity=".25" strokeWidth="1.6" d={String(path)}/>)}
 {sites.map(({s,point:t,count})=>t&&<g key={s} transform={"translate("+t[2]+","+t[3]+")"} role="button" tabIndex={0} aria-label={s+" · "+count} style={{cursor:"pointer"}} onClick={()=>set(s)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();set(s)}}}>
 <title>{s+" · "+count}</title><circle r={9+Math.min(14,Math.sqrt(count)*1.5)} fill={place===s?"#d23665":"#0b766b"} stroke="white" strokeWidth={3}/>
 {count>3&&<text x={25} y={7} fontSize={23} stroke="white" strokeWidth={5} paintOrder="stroke" fill="#123548" fontWeight={700}>{s}</text>}</g>)}
 </svg><div className="grid grid-cols-2 gap-1">{sites.map(x=><button type="button" key={x.s} onClick={()=>set(x.s===place?"":x.s)} aria-pressed={x.s===place} className={"flex gap-2 justify-between rounded-md px-2 py-2 text-sm text-left "+(x.s===place?"bg-primary text-primary-foreground":"hover:bg-muted")}><span>{x.s}</span><b>{x.count}</b></button>)}</div></div>
 <p className={muted}>Dla wystawców wskazujemy miejsce targów, dla pozostałych firm miasto z katalogu. Niejednoznaczne miejscowości są tylko na liście. Granice PRG/GUGiK, współrzędne GeoNames PL (CC BY 4.0).</p></div>
}

function Assistant({p,rytm}:{p:Prospect;rytm?:string}){
 const [brief,set]=useState(["Do sprawdzenia przed pierwszą rozmową. Brak zapytania od klienta.",p.segment,p.offer,p.question].join("\n"));
 const [result,show]=useState(""),[busy,wait]=useState(false),[service,pick]=useState(p.cls==="Deweloperzy"?"www":"video");
 async function run(){
   wait(true);show("");
   try{
    const clean=brief.replace(/[\w.+-]+@[\w.-]+|https?:\/\/\S+|(?:\+?\d[ .()-]*){8,}/gi,"[kontakt]").slice(0,2000);
    const r=await fetch("http://127.0.0.1:39127/ads",{method:"POST",headers:{"Content-Type":"application/json","X-FOTZ-Ads":"v1"},body:JSON.stringify({service,brief:clean}),credentials:"omit",redirect:"error",signal:AbortSignal.timeout(90000)});
    if(!r.ok)throw Error();const v=await r.json();if(typeof v.result!=="string"||!v.result.trim())throw Error();show(v.result.slice(0,6000));
   }catch{show("Lokalny Handlowiec nie odpowiada. Na komputerze z Handlowcem sprawdź START-ADS.cmd i dostęp przeglądarki do usługi lokalnej. Alternatywnie pobierz kartę JSON.")}
   finally{wait(false)}
 }
 return <div className={card}>
 <h3 className="font-semibold">Handlowiec AI i Rytm</h3>
 <p className={muted}>Analiza na żądanie na tym komputerze. Sprawdź treść przed przekazaniem. Model nie potwierdza cen ani terminów.</p>
 <div className="flex gap-2">{["video","www"].map(v=><Button variant={service===v?"default":"outline"} size="sm" disabled={busy} key={v} onClick={()=>{pick(v);show("")}}>{v==="www"?"WWW":"Wideo"}</Button>)}</div>
 <Textarea className="min-h-28" maxLength={2000} value={brief} disabled={busy} aria-label="Treść dla lokalnego Handlowca" onChange={e=>{set(e.target.value);show("")}}/>
 <div className="flex items-center flex-wrap gap-2">
 <Button size="sm" disabled={busy||brief.trim().length<5} onClick={run}>{busy?"Analizuję…":"Analizuj lokalnie"}</Button>
 <Button variant="outline" size="sm" onClick={()=>download(p)}><Download size={15} className="mr-1"/>Karta JSON</Button></div>
 {result&&<div className="text-sm whitespace-pre-wrap break-words bg-muted rounded-lg p-3" role="status">{result}</div>}
 <div className="border-t pt-3 space-y-2"><p className={muted}>Ręczne przekazanie do Rytmu. Skopiuj treść, następnie wklej ją w Rytmie. Żadne zadanie nie powstaje automatycznie.</p>
 <div className="flex gap-3 flex-wrap items-center"><Copy title="Kopiuj do Rytmu" value={reviewText(p)}/><External url={rytm}>Otwórz Rytm</External></div></div>
 </div>
}

function Register({p,create}:{p:Prospect;create:Props["create"]}){
 const [person,set]=useState(""),[why,note]=useState(""),[ok,tick]=useState(false),[state,status]=useState("");
 if(!create)return null;
 return <details className={card}><summary className="font-semibold cursor-pointer">Dodaj kontakt po weryfikacji</summary>
 <Input placeholder="Zweryfikowana osoba i rola" aria-label="Osoba i rola" maxLength={160} value={person} onChange={e=>set(e.target.value)}/>
 <Textarea placeholder="Źródło i potwierdzony powód rozmowy" aria-label="Ustalenia" maxLength={900} value={why} onChange={e=>note(e.target.value)}/>
 <label className="flex gap-2 text-sm"><input type="checkbox" checked={ok} onChange={e=>tick(e.target.checked)}/>Sprawdziłem historię, zaproszenia, wykluczenia i duplikaty.</label>
 <Button disabled={!ok||person.trim().length<3||why.trim().length<8||!!state} onClick={async()=>{status("Zapisuję…");try{await create(asLead(p,person,why));status("Dodano do CRM.")}catch{status("Odśwież dane i sprawdź, czy karta już istnieje.")}}}>Utwórz kartę CRM</Button>
 {state&&<p role="status">{state}</p>}</details>
}
function Detail({p,leads,history,create,edit,rytm}:Props & {p:Prospect}){
 const matches=related(p,leads);
 return <article className="space-y-3 min-w-0">
 <div className={card}>
 <div className="flex items-start justify-between gap-3"><div className="min-w-0"><span className={label}>{p.cls} · {p.place}</span><h2 className="text-xl break-words font-bold mt-1">{p.name}</h2></div><b className="rounded-lg bg-accent px-3 py-2 tabular-nums">{p.score}/100</b></div>
 <p className="text-sm">{p.signal}</p>
 <div className="flex gap-4 flex-wrap"><External url={p.source}>Źródło</External>{p.url!==p.source&&<External url={p.url}>{p.domain?"Strona firmy":"Wizytówka"}</External>}</div>
 <details className="text-sm"><summary className="cursor-pointer">Skąd taka ocena?</summary><p className="py-2">Punkty pomagają wybrać kolejność sprawdzania. Nie oznaczają zainteresowania klienta.</p>
 {["Dopasowanie usługi","Miejsce realizacji","Bliskość wydarzenia","Źródła i domena","Potwierdzony kontakt"].map((n,i)=><div className="flex justify-between" key={n}><span>{n}</span><span>{p.parts[i]} / {[30,20,20,15,15][i]}</span></div>)}</details>
 <div className="rounded-lg bg-muted p-3 text-sm"><b>Do sprawdzenia</b><p>{p.check}</p></div>
 {matches.length>0&&<div className="text-sm space-y-2"><b>Możliwe powiązania w CRM. Wstrzymaj nowy kontakt.</b>{matches.map(m=><div key={m.id}><button className="underline" onClick={()=>edit?.(m.id)}>{m.name} · {m.status}</button><p>{m.next_step}</p></div>)}
 {history.filter(h=>matches.some(m=>m.id===h.lead_id)).slice(0,4).map(h=><p key={h.id}>{h.contact_date.slice(0,10)} · {h.subject}</p>)}</div>}
 </div>
 <div className={card}><div className={label}>Pomysł dla firmy</div><h3 className="font-semibold">{p.offer}</h3><p className="text-sm border-l-2 border-primary pl-3">{p.question}</p><p className={muted}>Przykład do sprawdzenia · {p.example}</p><div className="pt-3 border-t"><b className="text-sm">Jak porównać konkurencję</b><p className={muted}>{p.compare}</p></div></div>
 {!matches.length&&<><Assistant p={p} rytm={rytm}/><Register p={p} create={create}/><RadarQuote name={p.name} offer={p.offer} question={p.question} example={p.example}/></>}
 </article>
}

export default function RadarView(props:Props){
 const {data,refresh}=props;
 const [q,query]=useState(""),[g,group]=useState(""),[city,place]=useState(""),[id,focus]=useState(""),[mode,change]=useState("firmy");
 const sorted=useMemo(()=>[...data.items].sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,"pl")),[data.items]);
 const base=sorted.filter(x=>fits(x,q,g,""));
 const visible=base.filter(x=>!city||x.place===city);
 const active=visible.find(x=>x.id===id)||visible[0];
 const groups=Array.from(new Set(sorted.map(p=>p.cls))).sort();
 const cities=Array.from(new Set(sorted.map(p=>p.place).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"pl"));
 return <section className="space-y-4">
 <div className="flex flex-wrap gap-3 items-center justify-between"><div><h2 className="text-xl font-semibold">Radar sprzedaży</h2>
 <p className={muted}>Przegląd z {data.date.split("-").reverse().join(".")} · {sorted.length} firm do weryfikacji · bez wysyłek</p></div>
 <div className="flex flex-wrap gap-2">{[["firmy","Firmy"],["social","Publikacje"],["mapa","Mapa"],["powroty","Powroty · "+data.returns.length]].map(([k,t])=><Button size="sm" key={k} aria-pressed={mode===k} variant={mode===k?"default":"outline"} onClick={()=>change(k)}>{k==="mapa"&&<MapPinned size={15} className="mr-1"/>}{t}</Button>)}{refresh&&<Button size="sm" variant="outline" aria-label="Odśwież" onClick={refresh}><RefreshCw size={16}/></Button>}</div></div>
 {mode==="social"?<SocialDesk data={data} leads={props.leads} deals={props.deals} edit={props.edit} select={p=>{query(p.name);group("");place("");focus(p.id);change("firmy")}}/>:mode==="powroty"?<div className="grid gap-3 lg:grid-cols-2">{[...data.returns].sort((a,b)=>Number(a.hold)-Number(b.hold)).map(r=>{
 const l=props.leads.find(l=>l.id===r.lead_id);
 return <article className={card} key={r.company}>
 <div className="flex justify-between flex-wrap gap-1"><span className={label}>{r.hold?"Wstrzymane":"Do przygotowania"}</span><span className={muted}>{r.date}</span></div><h3 className="font-bold">{r.company}</h3><p className="text-sm">{r.fact}</p><p className={muted}>{r.reason}</p><p className="bg-muted rounded-lg p-3 text-sm">{r.next}</p>
 {l&&<p className={muted}>Aktualna karta · {l.status} · {l.next_step||"brak kolejnego kroku"}</p>}
 <div className="flex flex-wrap items-center gap-3"><External url={r.thread_url}>Wiadomość w Gmailu</External>{l&&props.edit&&<Button variant="outline" size="sm" onClick={()=>props.edit(l.id)}>Karta CRM</Button>}</div>
 </article>})}</div>:<>
 <div className="grid sm:grid-cols-2 md:grid-cols-[1.65fr_1fr_1fr_auto] gap-2">
 <div className="relative min-w-0"><Search size={16} className="absolute left-3 top-3 text-muted-foreground"/><Input className="pl-9" placeholder="Firma, wydarzenie, stoisko…" aria-label="Szukaj w radarze" value={q} onChange={e=>query(e.target.value)}/></div>
 <Pick value={g} set={group} options={groups} placeholder="Wszystkie segmenty"/><Pick value={city} set={place} options={cities} placeholder="Wszystkie miasta"/>
 <Button variant="outline" onClick={()=>{query("");group("");place("");focus("")}}>Wyczyść</Button></div>
 {mode==="mapa"&&<MiniMap items={base} place={city} set={place}/>}
 <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start">
 <div className="bg-card rounded-xl border min-w-0 overflow-hidden lg:sticky lg:top-4"><div className="px-4 py-3 bg-muted/50 border-b flex justify-between text-sm"><b>{visible.length} z {sorted.length} firm</b><span>Ocena 0–100</span></div>
 {visible.length===0&&<p className="p-5">Brak firm dla tych filtrów.</p>}
 <div className="divide-y max-h-[35vh] lg:max-h-[72vh] overflow-auto">{visible.map(p=><button type="button" className={"block w-full text-left px-4 py-3 border-l-[3px] hover:bg-muted/60 "+(p===active?"border-l-primary bg-muted":"border-l-transparent")} key={p.id} aria-pressed={active===p} onClick={()=>focus(p.id)}>
 <div className="flex gap-2 justify-between"><b className="truncate text-sm">{p.name}</b><b className="text-sm tabular-nums">{p.score}</b></div><div className={muted+" truncate"}>{p.year?p.event:p.cls} · {p.place}</div></button>)}</div></div>
 {active&&<Detail key={active.id} {...props} p={active}/>}</div>
 </>}
 </section>
}
