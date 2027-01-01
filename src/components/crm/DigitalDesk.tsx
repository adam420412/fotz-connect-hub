import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { isLinkedin, groupFor } from "@/lib/linkedinDesk";
import { attributed } from "@/lib/socialJanuary";
import type { Lead, Deal } from "@/hooks/useCRM";
import { ExternalLink, RotateCw } from "lucide-react";

type Slot = {at:string; title:string};
type Reel = Slot & {url:string; views:number; reach:number; saves:number; shares:number; watch:number};
type Report = {
  v:number;
  ga:{date:string; users:number; views:number; events:number};
  seo:{start:string; end:string; clicks:number; impressions:number; position:number; queries:[string,number,number][]};
  ig:{captured_at?:string;date:string; followers:number; posts:Reel[]; plan:Slot[]};
};
type Props = {userId:string; leads:Lead[]; deals:Deal[]; go:(page:string)=>void};
const number=(n:number)=>n==null?'—':n.toLocaleString('pl-PL',{maximumFractionDigits:2});
const date=(s:string)=>new Date(s).toLocaleDateString('pl-PL',{timeZone:'Europe/Warsaw'});
const time=(s:string)=>new Date(s).toLocaleString('pl-PL',{timeZone:'Europe/Warsaw',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const ctr=(c:number,i:number)=>i?number(c/i*100)+'%':'—';
const small="text-xs text-muted-foreground";
const box="min-w-0 p-4 space-y-3";
function Stat({name,value}:{name:string;value:string}){
  return <div><p className={small}>{name}</p><p className="font-semibold text-xl tabular-nums">{value}</p></div>
}
function Out({url,label}:{url:string;label:string}){
  return <a className="text-sm inline-flex items-center gap-1 underline underline-offset-4" href={url} target="_blank" rel="noopener noreferrer">{label}<ExternalLink size={13}/></a>
}
export default function DigitalDesk({userId,leads,deals,go}:Props){
  const [sort,setSort]=useState<'views'|'at'|'saves'|'watch'>('views');
  const [filter,setFilter]=useState('');
  const report=useQuery({queryKey:['digital',userId],gcTime:0,queryFn:async()=>{
    const {data,error}=await supabase.from('crm_atlas').select('payload').eq('key','fotz:digital:current').single();
    if(error) throw error;
    const r=data.payload as unknown as Report;
    if(r?.v!==1||!r.ga||!Array.isArray(r.seo?.queries)||!Array.isArray(r.ig?.posts)||!Array.isArray(r.ig?.plan))throw new Error('Dane niedostępne');
    return r;
  }});
  if(report.isPending)return <p>Wczytuję raporty FOTZ…</p>;
  if(!report.data)return <p role="alert">Brak dostępu do raportów. <button onClick={()=>report.refetch()}>Spróbuj ponownie</button></p>;
  const {ga,seo,ig}=report.data;
  const captured=ig.captured_at&&Number.isFinite(Date.parse(ig.captured_at))
    ? new Date(ig.captured_at).toLocaleString('pl-PL',{timeZone:'Europe/Warsaw',dateStyle:'short',timeStyle:'short'})
    : date(ig.date)
  const li=leads.filter(isLinkedin), social=attributed(leads,deals);
  const rows=ig.posts.filter(p=>p.title.toLowerCase().includes(filter.trim().toLowerCase())).sort((a,b)=>sort==='at'?Date.parse(b.at)-Date.parse(a.at):(b[sort]??-1)-(a[sort]??-1));
  const now=Date.now(),slots=ig.plan.filter(s=>Date.parse(s.at)>now).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  const peak=Math.max(1,...ig.posts.map(p=>p.views||0));
  return <div className="space-y-4 py-3">
    <div className="flex items-start justify-between gap-3 flex-wrap">
      <div><h2 className="text-xl font-semibold">FOTZ w sieci</h2><p className="text-sm text-muted-foreground">Sprzedaż z CRM i ostatnie odczyty z Google oraz Upload-Post</p></div>
      <Button variant="outline" disabled={report.isFetching} onClick={()=>report.refetch()}><RotateCw size={14} className="mr-2"/>Wczytaj z CRM</Button>
    </div>
    {report.isError&&<p role="alert">Błąd odświeżenia. Wyświetlam poprzedni odczyt.</p>}
    <div className="grid gap-4 md:grid-cols-2">
      <Card className={box}>
        <h3 className="font-semibold">Google Analytics 4 · fotz.pl</h3>
        <p className={small}>Ostatnie 30 dni w raporcie z {date(ga.date)}</p>
        <div className="grid grid-cols-3 gap-3"><Stat name="Aktywni użytkownicy" value={number(ga.users)}/><Stat name="Wyświetlenia" value={number(ga.views)}/><Stat name="Kluczowe zdarzenia" value={number(ga.events)}/></div>
        {ga.events===0&&<p className="text-sm">Sprawdź pomiar wysłania formularza. Brak kluczowych zdarzeń w GA4 nie rozstrzyga, ile zapytań trafiło do firmy.</p>}
        <Out label="Raport GA4" url="https://analytics.google.com/analytics/web/#/a339323346p470599231/reports/intelligenthome"/>
      </Card>
      <Card className={box}>
        <h3 className="font-semibold">Sprzedaż · cała historia CRM</h3>
        <div className="grid grid-cols-2 gap-3"><Stat name="Kontakty LinkedIn i Kanbox" value={number(li.length)}/><Stat name="Do sprawdzenia na LinkedIn" value={number(li.filter(l=>groupFor(l)==='check').length)}/>
        <Stat name="Leady z oznaczonych publikacji" value={number(social.length)}/><Stat name="Wygrane z tych leadów" value={number(social.reduce((s,x)=>s+x.value,0))+' zł'}/></div>
        <p className={small}>Tylko rozpoznane kody kampanii organicznej FOTZ. Wygrane obejmują transakcje w PLN. Liczba kontaktów nie mierzy zasięgu strony LinkedIn.</p>
        <div className="flex gap-2 flex-wrap">{[['linkedin','LinkedIn'],['radar','Radar sprzedaży'],['ads','Reklamy']].map(([k,label])=><Button variant="outline" size="sm" key={k} onClick={()=>go(k)}>{label}</Button>)}</div>
      </Card>
      <Card className={box}>
        <h3 className="font-semibold">Search Console · fotz.pl</h3>
        <p className={small}>{date(seo.start)} – {date(seo.end)}</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2"><Stat name="Kliknięcia" value={number(seo.clicks)}/><Stat name="Wyświetlenia" value={number(seo.impressions)}/><Stat name="CTR" value={ctr(seo.clicks,seo.impressions)}/><Stat name="Śr. pozycja" value={number(seo.position)}/></div>
        <div className="overflow-auto"><table className="w-full text-right text-sm"><thead className={small}><tr><th className="text-left">Wybrane frazy</th><th>Kliknięcia</th><th className="px-2">Wyśw.</th><th>CTR</th></tr></thead>
        <tbody>{seo.queries.map(([q,c,i])=><tr className="border-t" key={q}><td className="text-left py-2 pr-2">{q}</td><td>{c}</td><td className="px-2">{number(i)}</td><td>{ctr(c,i)}</td></tr>)}</tbody></table></div>
        <Out label="Raport Google" url="https://search.google.com/search-console/performance/search-analytics?resource_id=https%3A%2F%2Ffotz.pl%2F"/>
      </Card>
      <Card className={box}>
        <h3 className="font-semibold">Rolki próbne · {slots.length} w planie</h3>
        <p className={small}>@fotz_studio · stan z {captured} · czas w Polsce · tylko potwierdzony tryb próbny</p>
        <div className="max-h-64 overflow-auto divide-y">{slots.map((p,i)=><div key={p.at+i} className="grid grid-cols-[6rem_1fr] gap-3 py-2 text-sm"><time className="font-medium tabular-nums">{time(p.at)}</time><p>{p.title}</p></div>)}
        {!slots.length&&<p>Brak przyszłych terminów w ostatnim odczycie.</p>}</div>
        <Out label="Otwórz Upload-Post" url="https://app.upload-post.com/myprofile"/>
      </Card>
    </div>
    <Card className={box}>
      <div className="flex justify-between gap-3 items-center flex-wrap"><div><h3 className="font-semibold">Instagram · {ig.posts.length} opublikowanych rolek</h3><p className={small}>@fotz_studio · {number(ig.followers)} obserwujących · odczyt {captured}. Wyniki od publikacji. Historia nie potwierdza trybu każdej rolki.</p></div>
      <div className="flex flex-wrap gap-2"><input className="rounded border bg-background p-2 text-sm" aria-label="Szukaj w rolkach" placeholder="Szukaj w rolkach" value={filter} onChange={e=>setFilter(e.target.value)}/>
      <select aria-label="Sortowanie rolek" className="rounded border bg-background p-2 text-sm" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="views">Wyświetlenia</option><option value="at">Najnowsze</option><option value="saves">Zapisy</option><option value="watch">Czas oglądania</option></select></div></div>
      <div className="overflow-auto max-h-[30rem]"><table className="text-sm text-right w-full min-w-[710px] tabular-nums"><thead className="sticky top-0 bg-card text-xs text-muted-foreground"><tr>{['Publikacja','Rolka','Wyświetlenia','Zasięg','Zapisy','Udostępnienia','Śr. czas'].map(h=><th key={h} className="p-2 first:text-left">{h}</th>)}</tr></thead>
      <tbody>{rows.map(p=><tr key={p.url} className="border-t"><td className="p-2 text-left whitespace-nowrap">{time(p.at)}</td><td className="text-left p-2 max-w-xs">{/^https:\/\/www\.instagram\.com\/reel\/[\w-]+\/?$/.test(p.url)?<Out url={p.url} label={p.title}/>:p.title}</td><td className="p-2">{number(p.views)}<div className="mt-1 h-1 rounded bg-muted"><div className="ml-auto bg-primary rounded h-full" style={{width:100*(p.views||0)/peak+'%'}}/></div></td><td className="p-2">{number(p.reach)}</td><td className="p-2">{number(p.saves)}</td><td className="p-2">{number(p.shares)}</td><td className="p-2 whitespace-nowrap">{p.watch==null?'—':number(p.watch)+' s'}</td></tr>)}</tbody></table>
      {!rows.length&&<p className="py-2">Brak dopasowań.</p>}</div>
    </Card>
    <p className={small}>Upload-Post udostępnia obecnie tylko profil Instagram FOTZ. Brak statystyk strony LinkedIn, Facebooka, TikToka i YouTube. Odświeżenie pobiera ostatni zapis w CRM.</p>
  </div>
}
