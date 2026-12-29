'use client'
import React,{useEffect,useState} from 'react'
import {supabase} from '@/integrations/supabase/client'
const client=():any=>supabase
const codes=['FOTZ-27-MV','FOTZ-27-MW','FOTZ-27-GW','FOTZ-HIST-VIDEO-2609','FOTZ-HIST-WWW-2609']
const pln=(x:number)=>x.toLocaleString('pl-PL',{style:'currency',currency:'PLN'})
const btn:React.CSSProperties={padding:'7px 12px',border:'1px solid #87aa9b',borderRadius:10,fontSize:13,fontWeight:600,cursor:'pointer'}
const flex:React.CSSProperties={display:'flex',justifyContent:'space-between',flexWrap:'wrap',alignItems:'center',gap:9}
type Row=Record<string,any>
const clean=(s:string)=>s.replace(/[\w.+-]+@[\w.-]+|https?:\/\/\S+|(?:\+?\d[ .()-]*){8,}/gi,'[kontakt]').slice(0,2000)
type Cash={order:number,paid:number,cost:number|null}
function summary(data:Cash[],spend:number|null) {
 const cents=(n:number)=>Math.round(n*100)
 const gross=data.reduce((n,x)=>n+cents(x.order),0)
 const paid=data.reduce((n,x)=>n+cents(x.paid),0)
 const count=data.filter(x=>x.paid>0).length
 const cost=data.reduce((n,x)=>n+cents(x.cost??0),0)
 const unknown=data.filter(x=>typeof x.cost!=='number'||!Number.isFinite(x.cost)).length
 const ads=spend===null?null:cents(spend)
 const complete=ads!==null&&unknown===0&&gross>0
 const result=complete?(gross-cost-ads)/100:null
 return {orders:gross/100,receipts:paid/100,count,unknown,pending:(gross-paid)/100,
 cac:ads!==null&&count>0?ads/count/100:null,result,
 cash:complete?(paid-cost-ads)/100:null,
 margin:complete?100*(gross-cost-ads)/gross:null,
 room:complete?(Math.floor(gross*7/10)-cost-ads)/100:null}
}
function Review({item,video,open,updated}:{item:Row,video:boolean,open?:(s:string)=>void,updated:()=>void}){
 const q=item.metadata?.qualification||{}
 const category=item.metadata?.fotz_landing?.service
 const service=['www','video','social','sklep','3d'].includes(category)?category:video?'video':'www'
 const [brief,set]=useState(clean([item.metadata?.fotz_landing?item.message:q.goal||item.message||'',q.budget,q.timing].filter(Boolean).join(' • ')))
 const [result,show]=useState('')
 const [busy,wait]=useState(false)
 const v=item.metadata?.fotz_ads_v1
 async function account(form:React.FormEvent<HTMLFormElement>){
  form.preventDefault()
  const fd=new FormData(form.currentTarget)
  const order=Number(fd.get("order")),paid=Number(fd.get("paid")),cost=fd.get("cost")===""?null:Number(fd.get("cost"))
  if(order<=0||paid<0||paid>order||(cost!==null&&cost<0)){show('Sprawdź kwoty. Wpłaty nie mogą przekroczyć zamówienia.');return}
  wait(true)
  try{
   const db:any=client()
   const record={order,paid,cost,asOf:new Date().toISOString().slice(0,10),source:'operator',...(v?.source==='bank-net'?{initial:v}:v?.initial?{initial:v.initial}:{})}
   const r=await db.from('lead_touchpoints').update({metadata:{...item.metadata,fotz_ads_v1:record}}).eq('id',item.id).eq('metadata',JSON.stringify(item.metadata)).select('id').single()
   if(r.error||!r.data)throw Error()
   show('Zapisano kwoty netto w CRM.');updated()
  }catch{show('Brak zapisu. Odśwież dane i sprawdź uprawnienia.')}finally{wait(false)}
 }
 function openLocal(){
  const url='http://127.0.0.1:39127', nonce=crypto.randomUUID()
  const child=window.open(url+'/#'+nonce,'_blank','popup,width=800,height=850')
  if(!child){show('Pozwól otworzyć okno Handlowca lub otwórz http://127.0.0.1:39127/ i wklej opis ręcznie.');return}
  let passed=false
  const stop=()=>{clearTimeout(timer);window.removeEventListener('message',onMessage)}
  const timer=window.setTimeout(()=>{if(!passed)show('Otwórz START-ADS.cmd i ponów próbę. Możesz także wkleić opis bez danych osobowych do panelu http://127.0.0.1:39127/.');stop()},125000)
  function onMessage(e:MessageEvent){
    if(e.origin!==url||e.source!==child||e.data?.nonce!==nonce)return
    if(e.data.kind==='offer-ready'&&!passed){
     passed=true
     child?.postMessage({kind:'offer-brief',nonce,service,brief:clean(brief)},url)
     show('Przekazano opis do lokalnego panelu. Sprawdź treść i wybierz Przeanalizuj.')
    }
    if(passed&&e.data.kind==='offer-result'&&typeof e.data.result==='string'){show(e.data.result.slice(0,4000));stop()}
  }
  window.addEventListener('message',onMessage)
  show('Otwieram Handlowca na tym komputerze…')
 }
 async function run(){
  wait(true);show('')
  try{
   const r=await fetch('http://127.0.0.1:39127/ads',{method:'POST',headers:{'Content-Type':'application/json','X-FOTZ-Ads':'v1'},body:JSON.stringify({service,brief:clean(brief)}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(90000)})
   if(!r.ok)throw Error()
   const j=await r.json() as {result:string}
   show(j.result)
  }catch{show('Brak odpowiedzi. Uruchom START-ADS.cmd i wybierz Otwórz lokalny panel AI.')}
  finally{wait(false)}
 }
 return <details style={{padding:'9px 0',borderTop:'1px solid #abb8b644'}}>
 <summary style={{cursor:'pointer',fontSize:14}}>{item.leads?.company||'Kontakt '+item.lead_id.slice(0,6)} · {new Date(item.occurred_at).toLocaleDateString('pl-PL')} {v?.paid>0?' · wpłata '+pln(v.paid):''}</summary>
 <p style={{fontSize:13,marginTop:8}}>Przejrzyj treść przed analizą lokalną. Usuń dane osobowe. Wynik pozostanie szkicem bez wysyłki do klienta.</p>
 <textarea aria-label="Treść dla Handlowca AI" value={brief} maxLength={2000} onChange={e=>set(e.target.value)} style={{width:'100%',padding:9,margin:'8px 0',border:'1px solid #87aa9b',borderRadius:8,background:'transparent'}}/>
 <div style={flex}><button type="button" disabled={busy||brief.trim().length<5} style={btn} onClick={run}>{busy?'Analizuję…':'Handlowiec AI · przeanalizuj'}</button><button type="button" disabled={brief.trim().length<5} style={btn} onClick={openLocal}>Otwórz lokalny panel AI</button>{open&&<button type="button" style={btn} onClick={()=>open(item.lead_id)}>Karta CRM</button>}</div>
 {open&&<form onSubmit={account} style={{padding:'12px 0'}}>
 <p>Rozliczenie pozyskania · łączne kwoty netto po zwrotach, bez doliczania poprzednich rat.</p>
 <div style={flex}>{[['order','Umowa'],['paid','Wpłacono'],['cost','Pełny koszt obsługi']].map(([key,title])=><label key={key} style={{fontSize:12}}>{title}<br/><input style={{...btn,width:135,background:'transparent'}} type="number" step="0.01" min={key==='order'?0.01:0} max={10000000} name={key} defaultValue={v?.[key]??''} required={key!=='cost'} placeholder={key==='cost'?'Nieustalony':'PLN'}/></label>)}
 <button style={btn} disabled={busy}>Zapisz w CRM</button></div></form>}
 {result&&<p role="status" style={{whiteSpace:'pre-line',margin:'10px 0',fontSize:14}}>{result}</p>}
 </details>
}
export default function AdsDesk({open}:{open?:(s:string)=>void}){
 const [rows,set]=useState<Row[]>([]),[msg,note]=useState('Pobieram dane z CRM…'),[refresh,reload]=useState(0)
 useEffect(()=>{
  let alive=true
  async function read(){
   try{
    const db=client()
    const {data:cs,error}=await db.from('growth_campaigns').select('id,code,name,budget,status,notes').in('code',codes)
    if(error||!cs||cs.length!==5)throw Error()
    const {data:ts,error:e}=await db.from('lead_touchpoints').select('id,lead_id,campaign_id,occurred_at,message,metadata,leads(company)').in('campaign_id',cs.map((x:Row)=>x.id)).order('occurred_at',{ascending:false}).limit(1000)
    if(e||!ts||ts.length>=1000||!ts.some((x:Row)=>x.metadata?.fotz_ads_v1))throw Error()
    const data:Row[]=codes.map(code=>{
     const c=(cs as Row[]).find((x:Row)=>x.code===code)!
     const contacts=new Map<string,Row>()
     for(const t of ts as Row[])if(t.campaign_id===c.id&&(!contacts.has(t.lead_id)||t.metadata?.fotz_ads_v1))contacts.set(t.lead_id,t)
     return {...c,items:Array.from(contacts.values())}
    })
    const {data:other,error:err}=await db.from('lead_touchpoints').select('id,lead_id,campaign_id,occurred_at,message,metadata,leads(company)').eq('provider','fotz_lp27').is('campaign_id',null).order('occurred_at',{ascending:false}).limit(1000)
    if(err||!other||other.length>=1000)throw Error()
    if(other.length){
     const inbound=new Map<string,Row>()
     for(const t of other as Row[])if(!inbound.has(t.lead_id)||t.metadata?.fotz_ads_v1)inbound.set(t.lead_id,t)
     data.push({id:'organic27',name:'Formularze ofertowe bez przypisanej kampanii',code:'ORGANIC',budget:null,notes:null,items:Array.from(inbound.values())})
    }
    if(alive){set(data);note('CRM · '+new Date().toLocaleTimeString('pl-PL')+' · kwoty netto')}
   }catch{if(alive){set([]);note('Brak pełnego odczytu. Sprawdź sesję i rolę administratora lub menedżera w CRM.')}}
  }
  void read()
  const timer=setInterval(()=>{if(!document.hidden)void read()},600000)
  return ()=>{alive=false;clearInterval(timer)}
 },[refresh])
 return <section className="box" style={{borderRadius:18,padding:18,border:'1px solid #85a79b66',marginBottom:18}}>
 <div style={flex}><h2 style={{fontSize:19,fontWeight:700}}>Reklamy i sprzedaż</h2><button type="button" style={btn} onClick={()=>reload(v=>v+1)}>Odśwież</button></div>
 <small role="status">{msg}</small>
 {rows.map(c=>{
 const other=c.code==='ORGANIC'
 const video=c.code.endsWith('MV')||c.code.includes('VIDEO'),hist=c.code.includes('HIST')
 const records=c.items.map((t:Row)=>t.metadata?.fotz_ads_v1).filter(Boolean)
 const paid=records.reduce((a:number,r:Row)=>a+Number(r.paid||0),0)
 const match=c.notes?.match(/Wydatki (\d+(?:[.,]\d+)?) PLN/)
 const spend=match?Number(match[1].replace(',','.')):null
 const doubles=c.items.some((x:Row)=>x.metadata?.fotz_ads_v1&&rows.some(d=>d.id!==c.id&&d.items.some((y:Row)=>y.lead_id===x.lead_id&&y.metadata?.fotz_ads_v1)))
 const calc=summary(records,spend)
 const metrics=[
 ['Umowy netto',pln(calc.orders)],['Do zapłaty',pln(calc.pending)],['Płacący klienci',String(calc.count)],
 ['Koszt pozyskania',calc.cac===null?'—':pln(calc.cac)],
 ['Wynik z umów',calc.result===null?'—':pln(calc.result)],
 ['Marża z umów',calc.margin===null?'—':calc.margin.toFixed(1).replace('.',',')+'%'],
 ['Wpłaty po kosztach',calc.cash===null?'—':pln(calc.cash)],['Zapas do marży 30%',calc.room===null?'—':pln(calc.room)]
 ]
 async function saveSpend(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  const val=Number(new FormData(e.currentTarget).get('spend'))
  if(!Number.isFinite(val)||val<0)return
  const notes='Wydatki '+val.toFixed(2).replace('.',',')+' PLN. '+c.notes.replace(/^Wydatki [0-9.,]+ PLN\. /,'')
  const db:any=client()
  const r=await db.from('growth_campaigns').update({notes}).eq('id',c.id).eq('notes',c.notes).select('id').single()
  if(r.error||!r.data){note('Nie zapisano kosztów kampanii. Odśwież dane.');return}
  reload(v=>v+1)
 }
 return <details key={c.id} style={{padding:'14px 0',borderBottom:'1px solid #aebfb966'}}>
 <summary style={{cursor:'pointer',fontWeight:600,fontSize:15}}>{c.name} · {c.items.length} kontaktów</summary>
 <div style={{...flex,fontSize:14,padding:'12px 0'}}>
 <span>{other?'Bez atrybucji':hist?'Historia':'Plan '+pln(Number(c.budget))} {spend!==null?' · wydano '+pln(spend):' · brak kosztów'}</span>
 <span>{records.length?'Wpłaty '+pln(paid):'Brak przypisanych wpłat'}</span>
 {spend!==null&&<strong>Wpłaty minus reklama {pln(paid-spend)}</strong>}
 </div>
 {doubles?<p role="alert">Ten sam kontakt jest rozliczony w dwóch kampaniach. Sprawdź przypisanie przed oceną wyniku.</p>:<>
 <dl style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:8,marginBottom:10}}>
 {metrics.map(([k,v])=><div key={k} style={{padding:11,background:'#839c951a',borderRadius:9}}><dt style={{fontSize:12}}>{k}</dt><dd style={{margin:0,fontWeight:700,fontSize:16}}>{v}</dd></div>)}</dl>
 <p style={{fontSize:14,fontWeight:600,marginBottom:6}}>{calc.unknown?'Brakuje kosztów realizacji. Liczba umów do uzupełnienia — '+calc.unknown+'. Marża pozostaje nieznana.':spend===null?'Brak potwierdzonego wydatku.':!records.length?'Brak umów przypisanych w CRM.':calc.room!==null&&calc.room<0?'Do celu 30% brakuje '+pln(-calc.room)+'. Wstrzymaj zwiększanie budżetu.':calc.pending>0?'Sprawdź pozostałe raty przed zwiększeniem budżetu.':'Porównaj wynik z kolejną grupą klientów.'}</p>
 <small>Wynik z umów uwzględnia pełne koszty realizacji i reklamy. Zapas pokazuje, ile pozostaje do progu 30% przy obecnych umowach. Wynik przed kosztami stałymi i podatkiem.</small></>}
 {hist&&<p style={{fontSize:12}}>Historia odtworzona na 30.11.2026. Uwzględniono tylko przypisane rozliczenia.</p>}
 {open&&!hist&&!other&&<form style={flex} onSubmit={saveSpend}><label>Wydano łącznie w PLN <input type="number" name="spend" required style={{...btn,width:130,background:'transparent'}} min="0" max="10000000" step="0.01" defaultValue={spend??''}/></label><button style={btn}>Zapisz wydatek</button></form>}
 {c.items.map((item:Row)=><Review updated={()=>reload(v=>v+1)} key={item.id} item={item} video={video} open={open}/>)}
 </details>})}
 <p style={{marginTop:12,fontSize:12,opacity:0.8}}>Kontakty pobierane z CRM. Wydatki i wpłaty uzupełniane ręcznie w CRM. Jeden kontakt rozliczaj tylko w jednej kampanii. Budżety planowane nie są wydatkami. Panel nie włącza reklam.</p></section>
}
