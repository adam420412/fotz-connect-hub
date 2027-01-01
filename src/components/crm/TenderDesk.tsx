import {BidSimulator} from './BidSimulator'
import {floorNet,hundredths,withVat} from '@/lib/bidSimulation'
import {useEffect,useMemo,useState} from 'react'
import {loadTenders,predict,predictNotice,words,type Row} from './tenders'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Card} from '@/components/ui/card'
import {Search,ChevronRight} from 'lucide-react'

const num=(n:number)=>n.toLocaleString('pl-PL',{maximumFractionDigits:2})
const zl=(n:number)=>n==null?'—':num(n)+' zł'
const select='rounded-md border bg-background p-2 text-sm w-full min-w-0'
const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l')
const read=(s:string)=>Number(s.replace(/\s/g,'').replace(',','.'))
type Market=Awaited<ReturnType<typeof loadTenders>>
function Source({url,label}:{url:string,label:string}){
 if(!/^https:\/\/(?:ezamowienia\.gov\.pl|ted\.europa\.eu|(?:www\.)?mazowia\.eu|platformazakupowa\.pl)\//i.test(url||''))return null
 return <a className="text-primary underline break-words" target="_blank" rel="noopener noreferrer" href={url}>{label} ↗</a>
}
function Entry({x}:{x:Row}){
 const eu=x.mode==='TED'
 return <details className="border rounded-lg bg-card group">
 <summary className="cursor-pointer p-4 flex flex-wrap gap-3 justify-between items-center">
 <div className="min-w-0 flex-1 basis-64"><div className="text-xs text-muted-foreground mb-1">{x.date} · {x.sector} · {x.id}{x.part?' • cz. '+x.part:''}</div>
 <div className="text-sm font-medium break-words">{x.title}</div>
 <div className="text-xs text-muted-foreground mt-1">{x.buyer} {x.bids.length>0&&' · Protokół z cenami'} {x.docs.length>0&&' · Dokumenty '+x.docs.length}</div></div>
 <div className="text-right"><div className="font-semibold">{eu?(x.total?num(x.total)+' '+(x.totalCur||''):'—'):zl(x.win)}</div><div className="text-xs text-muted-foreground">{eu?'Wartość ogłoszenia':x.win?'Cena wybrana':x.status||'Otwarcie'}</div></div><ChevronRight className="w-4 h-4 group-open:rotate-90"/></summary>
 <div className="p-4 border-t space-y-3 text-sm break-words">
 <Source url={x.url||(eu?'https://ted.europa.eu/pl/notice/-/detail/'+encodeURIComponent(x.id.replace('TED ','')):'https://ezamowienia.gov.pl/mp-client/search/list/'+encodeURIComponent(x.tid))} label="Postępowanie"/>
 {x.winner&&<p>Wybrano <b>{x.winner}</b></p>}
 {x.mode==='BZP'&&<><p>Oferty {x.n??'—'} · Odrzucone {x.reject??'—'} · Min. {zl(x.low)} · Maks. {zl(x.high)} · Umowa {zl(x.contract)}</p>
 <p>Waga ceny {x.w?x.w+'%':'—'} · Okres {x.duration||'—'} · Wartość szacunkowa {zl(x.estimate)} · CPV {x.cpv}</p>
 {x.scope&&<p className="bg-muted p-3 rounded">{x.scope} {x.scope.length>=350?'…':''}</p>}
 {x.source&&<p>Ogłoszenie pierwotne {x.source} · termin ofert {x.until||'—'}</p>}</>}
 {eu&&<p>Oferta TED {x.tender?num(x.tender)+' '+(x.tenderCur||''):'—'} · Liczba części {x.lots??'—'}. Dane TED są wyłączone z prognozy BZP.</p>}
 {x.docs.length>0&&<div className="space-y-1"><b>Dokumenty całego postępowania</b>{x.docs.map((d:Row)=><div key={d.fn}><Source url={d.url} label={d.tag+' · '+d.date+' · '+d.name}/></div>)}</div>}
 {x.bids.map((g:Row,i:number)=><div key={i} className="border rounded-lg p-3"><h4 className="font-semibold">Otwarcie · {g.unit} · {g.ccy||'PLN'}</h4>
 {g.offers.map(([name,value]:[string,number],j:number)=><div key={j} className="flex justify-between gap-2 border-b py-1"><span>{name}</span><b className="whitespace-nowrap">{value==null?'—':g.ccy==='EUR'?num(value)+' EUR':zl(value)}</b></div>)}
 <div className="text-xs mt-2 text-muted-foreground">{g.note} <Source url={g.url} label="Źródło"/></div></div>)}
 </div></details>
}
function MarketDesk({data:d}:{data:Market}){
 const [group,change]=useState('WWW • projekt i wdrożenie'),[brief,write]=useState(''),[cost,setCost]=useState(''),[margin,setMargin]=useState('30'),[vat,setVat]=useState('23'),[est,setEst]=useState(''),[buyer,setBuyer]=useState(''),[weight,setWeight]=useState(''),[part,setPart]=useState(false),[code,setCode]=useState('')
 const [filter,set]=useState('Ceny konkurencji'),[q,search]=useState(''),[limit,more]=useState(12)
 const g=d.model.groups[group],sector=d.rows.find(x=>x.product===group)?.sector||''
 const empty={days:'',wait:'',wad:'',sec:'',cond:'',dep:'',ref:''}
 const [terms,edit]=useState(empty)
 const [extended,toggle]=useState(false)
 const e=read(est)
 const r={title:brief,description:'',buyer,product:group,sector,cpv:code.trim(),w:weight?read(weight):null,part:part?1:0}
 const base=predict(d,r)
 const days=read(terms.days),wait=read(terms.wait)
 const dep=part||terms.wad!=='1'?0:read(terms.dep),ref=part||terms.cond!=='1'?0:read(terms.ref)
 const inRange=(x:number,lo:number,hi:number)=>x>=lo&&x<=hi
 const error=!Number.isInteger(wait)||!inRange(wait,1,90)?'Podaj od 1 do 90 dni na złożenie ofert.':
  terms.days.trim()&&(!Number.isInteger(days)||!inRange(days,1,1825))?'Podaj od 1 do 1825 dni realizacji lub zostaw puste pole.':
  [terms.wad,terms.sec,terms.cond].includes('')?'Wybierz Tak lub Nie dla trzech warunków.':
  dep!==0&&!inRange(dep,100,50000)?'Wadium poza zakresem 100–50 000 zł.':
  ref!==0&&!inRange(ref,1000,2000000)?'Próg z sekcji 5.4 poza zakresem 1000–2 000 000 zł.':
  e!==0&&!inRange(e,500,5000000)?'Szacunek poza zakresem 500–5 000 000 zł.':
  weight.trim()&&!inRange(read(weight),0,100)?'Sprawdź wagę ceny.':''
 const candidate=extended&&d.notice&&!error?predictNotice(d.notice,r,{days,wait,wad:+terms.wad,sec:+terms.sec,cond:+terms.cond,dep,ref,est:e}):null
 const useNotice=candidate&&candidate.count>=12&&g.n>=10
 const guess=useNotice?candidate:base
 const enough=guess.count>=12&&g.n>=10
 const cents=hundredths(cost),marginBps=hundredths(margin,9999),vatBps=hundredths(vat,10000)
 const minCents=cents&&marginBps!==null?floorNet(cents,marginBps):null
 const floor=minCents?minCents/100:0
 const gross=vatBps!==null&&minCents?withVat(minCents,vatBps)/100:0
 const index=useMemo(()=>d.rows.map(x=>({x,text:norm([x.title,x.buyer,x.id,x.winner,x.cpv,x.scope,x.date,x.tid,...x.bids.flatMap((b:Row)=>b.offers.map((o:any[])=>o[0]))].join(' '))})),[d])
 const items=useMemo(()=>{
  const kw=norm(q).trim().split(/\s+/),tokens=new Set(words(norm(brief)).filter(w=>w.length>4))
  const f=index.filter(({x,text})=>(filter==='Wszystkie'||(filter==='Ceny konkurencji'?x.bids.length:filter==='SWZ i OPZ'?x.docs.some((z:Row)=>['OPZ','SWZ'].includes(z.tag)):filter==='Podobne'?x.product===group&&!x.reason&&x.win>0:x.mode===filter))&&kw.every(k=>text.includes(k)))
  const rank=(t:string)=>filter==='Podobne'?[...tokens].filter(w=>t.includes(w)).length:0
  return f.map(({x,text})=>({x,n:rank(text)})).sort((a,b)=>b.n-a.n||String(b.x.date).localeCompare(String(a.x.date)))
 },[q,filter,brief,group,index])
 const choose=(s:string)=>{set(s);search('');more(12)}
 return <div className="space-y-4 py-3">
 <div><h2 className="font-semibold text-xl">Przetargi i wycena</h2><p className="text-sm text-muted-foreground">Stan na 1.01.2027 · {num(d.m.bzp)} części BZP · {num(d.m.ted)} ogłoszenia TED · Liczba dokumentów {d.m.files} ({d.m.docCases} postępowań) · {d.m.prices} kwot z otwarcia bez WiK, w tym {d.m.unitPrices} stawek jednostkowych</p></div>
 <div className="grid gap-4 lg:grid-cols-2"><Card className="p-4 space-y-3 min-w-0">
 <label className="block text-sm">Usługa<select value={group} onChange={e=>{change(e.target.value);edit(empty);toggle(false);setEst('')}} className={select}>{Object.keys(d.model.groups).map(p=><option key={p}>{p}</option>)}</select></label>
 <textarea aria-label="Zakres" className={select} rows={4} value={brief} onChange={e=>write(e.target.value)} placeholder="Wklej tytuł i opis jednej części z ogłoszenia BZP (2.3 i 4.2.2), bez wyników ani cen."/>
 <div className="grid grid-cols-2 gap-3 text-xs">
 {([['Koszt netto z rezerwą',cost,setCost],['Marża (%)',margin,setMargin],['VAT (%)',vat,setVat],['Szacunek z ogłoszenia (PLN)',est,setEst],['Zamawiający',buyer,setBuyer],['Kod CPV',code,setCode],['Waga ceny (%)',weight,setWeight]] as const).map(([label,val,fn])=><label key={label}>{label}<Input value={val} onChange={e=>fn(e.target.value)}/></label>)}
 <label className="flex items-center gap-2"><input type="checkbox" checked={part} onChange={e=>setPart(e.target.checked)}/>Jedna z części</label></div>
 <div className="space-y-3 rounded-lg border p-3">
 <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={extended} disabled={!d.notice} onChange={ev=>toggle(ev.target.checked)}/>Uwzględnij warunki z ogłoszenia BZP</label>
 {!d.notice&&<p role="alert" className="text-xs">Nie udało się pobrać modelu rozszerzonego. Działa wycena podstawowa.</p>}
 {extended&&<>
 <p className="text-xs text-muted-foreground">Użyj pierwotnego ogłoszenia dla jednej części. Nie wpisuj kwot z otwarcia. Wartość szacunkową wprowadź powyżej, o ile opublikowano ją przed terminem składania ofert.</p>
 <div className="grid gap-3 sm:grid-cols-2">
 {([['wait','Dni od ogłoszenia do terminu ofert'],['days','Dni realizacji (opcjonalnie)']] as const).map(([k,label])=><label key={k} className="text-xs">{label}<Input inputMode="numeric" value={terms[k]} onChange={ev=>edit({...terms,[k]:ev.target.value})}/></label>)}
 {([['wad','Wadium (6.4)'],['sec','Zabezpieczenie umowy (6.5)'],['cond','Warunki udziału (5.3)']] as const).map(([k,label])=><label className="text-xs" key={k}>{label}<select className={select} value={terms[k]} onChange={ev=>edit({...terms,[k]:ev.target.value})}><option value="">Wybierz</option><option value="1">Tak</option><option value="0">Nie</option></select></label>)}
 {!part&&terms.wad==='1'&&<label className="text-xs">Kwota wadium (zł)<Input inputMode="decimal" value={terms.dep} onChange={ev=>edit({...terms,dep:ev.target.value})}/></label>}
 {!part&&terms.cond==='1'&&<label className="text-xs">Jedyny próg kwotowy w 5.4 (zł)<Input inputMode="decimal" value={terms.ref} onChange={ev=>edit({...terms,ref:ev.target.value})}/></label>}
 </div>
 <p className="text-xs text-muted-foreground">Miesiąc licz jako 30 dni. Przy dacie końcowej licz od terminu ofert. Pomiń kwoty, jeśli podano kilka progów lub dotyczą całego zamówienia z wieloma częściami.</p>
 {error&&<p role="status" className="text-sm">{error} Do tego czasu obowiązuje model podstawowy.</p>}
 {!error&&candidate&&candidate.count<12&&<p className="text-sm">Rozszerzona wycena potrzebuje dłuższego opisu. Rozpoznano {candidate.count} z 12 wymaganych słów.</p>}
 <button type="button" className="text-xs underline" onClick={()=>{edit(empty);setEst('');toggle(false)}}>Wyczyść warunki i szacunek</button>
 </>}
 </div>
 <Button onClick={()=>choose('Podobne')}>Pokaż podobne postępowania</Button></Card>
 <Card className="p-5 space-y-4 min-w-0"><div><p className="text-sm text-muted-foreground">Minimalna cena netto przy zadanej marży</p>
 <p className="text-3xl font-semibold mt-1">{floor?zl(floor):'Podaj koszt i marżę'}</p>{gross>0&&<p>{zl(gross)} brutto</p>}</div>
 <div className="p-3 bg-muted rounded-lg"><p className="text-sm">Prognoza ceny wybranej · {useNotice?'z warunkami BZP':'model podstawowy'}</p><p className="font-semibold text-xl">{enough?zl(Math.round(guess.amount)):g.n<10?'Za mała próba':'Uzupełnij opis'}</p>
 {useNotice&&base.count>=12&&<p className="text-sm">Model podstawowy dla porównania · {zl(Math.round(base.amount))}</p>}
 {est&&<p className="mt-2 text-xs">{useNotice&&e?'Szacunek z ogłoszenia jest jedną z cech prognozy.':'Model podstawowy pomija szacunek.'}</p>}</div>
 {enough&&gross>0&&guess.amount<gross&&<p className="text-sm font-semibold">Prognoza poniżej Twojego minimum brutto. Sprawdź VAT i zakres, zanim zdecydujesz o starcie.</p>}
 <p className="text-sm">Mediana grupy {zl(g.median)} · {g.n} postępowań<br/>Środkowe 50% cen od {zl(g.q25)} do {zl(g.q75)}</p>
 <div className="space-y-2 border-t pt-3 text-sm">
 <h3 className="font-semibold">Jak często prognoza była blisko ceny wybranej?</h3>
 <p>{useNotice?'Z warunkami ogłoszenia w 2026 r. 27 ze 101 prognoz (26,7%) mieściło się w granicach ±25%. Mediana błędu wyniosła 48,0%.':'W podstawowym teście za 2026 r. 26 ze 154 prognoz (16,9%) mieściło się w granicach ±25%. Mediana błędu wyniosła 58,8%.'}</p>
 <details className="text-xs text-muted-foreground space-y-2"><summary className="cursor-pointer underline">Porównanie modeli i ograniczenia</summary>
 <p>Mediana bezwzględnego błędu procentowego. W pełnym teście rocznym, z powrotem do podstawowej wyceny przy brakach, wynik zmienił się z 58,8% do 53,9% w 2026 r. (154 przypadki) i z 48,1% do 47,5% w 2025 r. (157 przypadków).</p>
 <p>Osobny test na ogłoszeniach dostępnych przed terminem ofert. Oba modele dostały ten sam tytuł i opis, a trening zakończył się przed miesiącem ogłoszenia i rokiem wyniku. W 2026 r. błąd spadł z 63,2% do 48,0% (101 przypadków), w 2025 r. z 57,9% do 52,1% (97). Wymagane 12 rozpoznanych słów i 10 wcześniejszych postępowań w grupie.</p>
 <p>Porównano mediany cen i prognoz dla par usługa–postępowanie. Kategorie ustalono po czasie. Te same roczniki służyły do porównania wariantów. Wynik przyszłych ofert może się różnić.</p></details>
 <p className="text-xs text-muted-foreground">Prognoza orientacyjna. Sprawdź VAT, jednostki, media, prawa i opcje. Zachowaj minimum wynikające z kosztów i marży.</p></div>
 </Card></div>
 <BidSimulator key={group} cost={cost} margin={margin} vat={vat} weight={weight} sector={sector} brief={brief}/>
 <h3 className="text-lg font-semibold">Archiwum i konkurencja</h3>
 <div className="flex flex-wrap gap-2">{['Ceny konkurencji','SWZ i OPZ','Podobne','BZP','TED','Wszystkie'].map(s=><Button size="sm" key={s} onClick={()=>choose(s)} variant={s===filter?'default':'outline'}>{s}</Button>)}</div>
 <div className="flex items-center gap-2"><Search className="h-4 w-4"/><Input placeholder="Wykonawca, zamawiający, temat, numer lub kod CPV" value={q} onChange={e=>{search(e.target.value);more(12)}}/><span>{items.length}</span></div>
 <div className="space-y-2">{items.slice(0,limit).map(({x})=><Entry key={x.id+'-'+x.part} x={x}/>)}</div>
 {items.length>limit&&<Button variant="outline" onClick={()=>more(limit+20)}>Pokaż kolejne</Button>}
 <p className="text-xs text-muted-foreground">Zakres częściowy. WiK pochodzi z historii FOTZ. Sprawdź oryginały dokumentów i zmiany w postępowaniu. Zakładka nie wysyła ofert.</p>
 </div>
}
export default function TenderDesk(){
 const [data,set]=useState<Market>(),[failed,fail]=useState(false)
 useEffect(()=>{let on=true;loadTenders().then(d=>{if(on)set(d)}).catch(()=>{if(on)fail(true)});return ()=>{on=false}},[])
 return failed?<p role="alert">Nie udało się odczytać całego archiwum. Sprawdź uprawnienia i odśwież stronę.</p>:data?<MarketDesk data={data}/>:<p>Sprawdzam archiwum i model…</p>
}
