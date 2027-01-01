import {useEffect,useMemo,useState} from 'react'
import {loadTenders,predict,words,type Row} from './tenders'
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
 const guess=predict(d,{title:brief,description:'',buyer,product:group,sector,cpv:code,w:weight?read(weight):null,part:part?1:0})
 const enough=guess.count>=12&&g.n>=10
 const c=read(cost),m=read(margin),v=read(vat),e=read(est)
 const floor=c>0&&c<=1e10&&margin!==''&&m>=0&&m<100?Math.ceil(c*100/(1-m/100)-1e-7)/100:0
 const gross=vat!==''&&v>=0&&v<=100?Math.round(floor*(100+v))/100:0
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
 <label className="block text-sm">Usługa<select value={group} onChange={e=>change(e.target.value)} className={select}>{Object.keys(d.model.groups).map(p=><option key={p}>{p}</option>)}</select></label>
 <textarea aria-label="Zakres" className={select} rows={4} value={brief} onChange={e=>write(e.target.value)} placeholder="Wklej zakres jednej części bez cen. Uwzględnij liczbę materiałów, czas i prawa."/>
 <div className="grid grid-cols-2 gap-3 text-xs">
 {([['Koszt netto z rezerwą',cost,setCost],['Marża (%)',margin,setMargin],['VAT (%)',vat,setVat],['Szacunek z ogłoszenia (PLN)',est,setEst],['Zamawiający',buyer,setBuyer],['Kod CPV',code,setCode],['Waga ceny (%)',weight,setWeight]] as const).map(([label,val,fn])=><label key={label}>{label}<Input value={val} onChange={e=>fn(e.target.value)}/></label>)}
 <label className="flex items-center gap-2"><input type="checkbox" checked={part} onChange={e=>setPart(e.target.checked)}/>Jedna z części</label></div>
 <Button onClick={()=>choose('Podobne')}>Pokaż podobne postępowania</Button></Card>
 <Card className="p-5 space-y-4 min-w-0"><div><p className="text-sm text-muted-foreground">Minimalna cena netto przy zadanej marży</p>
 <p className="text-3xl font-semibold mt-1">{floor?zl(floor):'Podaj koszt i marżę'}</p>{gross>0&&<p>{zl(gross)} brutto</p>}</div>
 <div className="p-3 bg-muted rounded-lg"><p className="text-sm">Prognoza ceny wybranej · BZP 6.4</p><p className="font-semibold text-xl">{enough?zl(Math.round(guess.amount)):g.n<10?'Za mała próba':'Uzupełnij opis'}</p>
 {e>=500&&isFinite(e)&&<p className="mt-2">Wariant z wcześniejszym szacunkiem {zl(e)}. Użyj wyłącznie kwoty z ogłoszenia dla tej części, bez automatycznego doliczania VAT. Nie wpisuj budżetu z otwarcia.</p>}</div>
 {enough&&gross>0&&guess.amount<gross&&<p className="text-sm font-semibold">Prognoza poniżej Twojego minimum brutto. Sprawdź VAT i zakres, zanim zdecydujesz o starcie.</p>}
 <p className="text-sm">Mediana grupy {zl(g.median)} · {g.n} postępowań<br/>Środkowe 50% cen od {zl(g.q25)} do {zl(g.q75)}</p>
 <p className="text-sm text-muted-foreground">W teście 154 przypadków z 2026 r. mediana bezwzględnego błędu procentowego wyniosła 58,8%. Tylko 26 prognoz (16,9%) mieściło się w granicach ±25% ceny wybranej. Model zaniżył cenę w 97 przypadkach (63%). Nie obniżaj oferty poniżej kosztów z założoną marżą. Prognoza wymaga co najmniej 12 rozpoznanych słów i 10 postępowań w grupie. Wariant zastępujący prognozę wcześniejszym szacunkiem, gdy był dostępny, uzyskał 58,0% w 2026 r. W 2025 r. błąd wzrósł z 48,1% do 49,1%. Porównaj jednostki, VAT, media, prawa i opcje przed ofertą. Ceny z otwarcia nie są używane jako prognoza.</p>
 </Card></div>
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
