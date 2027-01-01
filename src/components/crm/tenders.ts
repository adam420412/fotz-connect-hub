import {supabase} from '@/integrations/supabase/client'
export type Row=Record<string,any>
const base='handlowiec:rynek:20270101:', prefix='handlowiec:v3:20270101:'
async function list(pattern:string,exact=false){
 const q=supabase.from('crm_atlas').select('key,payload')
 const {data,error}=await (exact?q.eq('key',pattern):q.like('key',pattern+'%')).order('key')
 if(error)throw error
 return data as {key:string,payload:Row}[]
}
export async function decode(p:Row,h:string){
 const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(p.data))
 if(Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('')!==h||h!==p.sha256)throw Error('Nieprawidłowa suma kontrolna')
 const bytes=Uint8Array.from(atob(p.data),c=>c.charCodeAt(0))
 const a=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 if(a.length!==p.rows)throw Error('Niepełny import')
 return a.map((v:any[])=>Object.fromEntries(p.fields.map((k:string,i:number)=>[k,v[i]])))
}
export const id=(r:Row)=>r.tid+'#'+r.part
type TextModel={terms:Map<string,Row>,features:Map<string,Row>,intercept:number}
async function loadNoticeModel(){
 const [entry]=await list('handlowiec:warunki:20270101',true)
 if(!entry)throw Error('Brak modelu z warunkami')
 const p=entry.payload
 const ml:Row[]=await decode(p,'b47e762e4d69196291e6e915066453e3fb31a6ab31f3695e2da25e716d2c2965')
 if(!Number.isFinite(p.intercept)||p.weights?.length!==9||!p.weights.every(Number.isFinite))throw Error('Niepełny model')
 return {terms:new Map(ml.filter(x=>!x.flag).map(x=>[x.term,x])),
  features:new Map(ml.filter(x=>x.flag).map(x=>[x.term,x])),
  intercept:p.intercept as number, weights:p.weights as number[]}
}
export async function loadTenders(){
 const [notice,old,add,wik]=await Promise.all([loadNoticeModel().catch(()=>null),list('handlowiec:wycena:20270101',true),list('handlowiec:modul:20270101',true),list('bid:1421107',true)])
 if(!old.length||!add.length)throw Error('Brak dostępu do danych')
 const model=old[0].payload,m=add[0].payload
 async function read(k:string,v3=false){
  const key=(v3?prefix:base)+k,h=(v3?m:model).hashes[k]
  const pages=await list(key)
  if(pages.length!==h.length)throw Error('Brak części archiwum')
  return (await Promise.all(pages.map((x,i)=>decode(x.payload,h[i])))).flat() as Row[]
 }
 const [bzp,ted,plus,spec,docs,bids,ml]=await Promise.all([read('bzp'),read('ted'),read('plus',true),read('spec',true),read('docs',true),read('bids',true),read('ml')])
 const scopes=new Map(spec.map(r=>[id(r),r])),files=new Map<string,Row[]>(),offers=new Map<string,Row[]>()
 function append(map:Map<string,Row[]>,k:string,x:Row){const a=map.get(k)||[];a.push(x);map.set(k,a)}
 docs.forEach(x=>append(files,x.tid,x)); bids.forEach(x=>append(offers,id(x),x))
 const rows=[...bzp,...plus].map((r):Row=>{const s=scopes.get(id(r));return {...r,...(s?.id===r.id?s:{}),docs:files.get(r.tid)||[],bids:offers.get(id(r))||[],mode:'BZP'}})
 if(new Set(rows.map(id)).size!==rows.length)throw Error('Powielone postępowanie')
 for(const x of ted)rows.push({...x,mode:'TED',docs:[],bids:[]})
 if(wik[0]?.payload?.opening?.offers?.length){const o=wik[0].payload.opening
 rows.push({mode:'FOTZ',title:'WiK Pruszcz Gdański • strona internetowa',id:'WiK 1421107',buyer:'WiK',date:o.asOf,sector:'WWW',url:'https://platformazakupowa.pl/transakcja/1421107',docs:[],bids:[{unit:'Łącznie',offers:o.offers,note:'Otwarcie ofert FOTZ i konkurencji. Brak potwierdzenia wyniku.',url:o.source}]})}
 return {rows,model,m,notice,terms:new Map(ml.filter(x=>!x.term.startsWith('grupa_')&&!x.term.startsWith('cpv_')&&!x.term.startsWith('nabywca_')&&!x.term.startsWith('podzial_')&&!x.term.startsWith('branza_')&&!x.term.startsWith('waga_')).map(x=>[x.term,x])),features:new Map(ml.map(x=>[x.term,x]))}
}
export const words=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu)||[]
function tf(tokens:string[],dict:Map<string,Row>,log:boolean){
 const c=new Map<string,number>()
 for(const k of tokens)if(dict.has(k))c.set(k,(c.get(k)||0)+1)
 let mag=0,value=0
 for(const [k,n] of c){const v=dict.get(k)!,t=v.idf*(log?1+Math.log(n):n);mag+=t*t;value+=t*v.coefficient}
 return {n:c.size,value:value/(Math.sqrt(mag)||1)}
}
function estimate(d:TextModel,r:Row){
 const t=tf(words(r.title+' '+r.description),d.terms,true)
 const features=['branza_'+r.sector.replaceAll(' ','_'),'grupa_'+r.product.replaceAll(' ','_'),'nabywca_'+r.buyer.replace(/[^\p{L}\p{N}_]/gu,''),'cpv_'+r.cpv.slice(0,8),'waga_'+(r.w==null?'None':Number.isInteger(r.w)?r.w.toFixed(1):r.w),'podzial_'+Number(!!r.part)]
 const f=tf(features.map(x=>x.toLowerCase()),d.features,false)
 return {count:t.n,amount:Math.exp(d.intercept+t.value+f.value)}
}

export function predict(d:Awaited<ReturnType<typeof loadTenders>>,r:Row){
 return estimate({terms:d.terms,features:d.features,intercept:d.model.ridge.intercept},r)
}
export type Terms = {days:number,wait:number,wad:number,sec:number,cond:number,ref:number,dep:number,est:number}
export function predictNotice(model:NonNullable<Awaited<ReturnType<typeof loadNoticeModel>>>,r:Row,f:Terms){
 const text=estimate(model,r)
 const log=(n:number,base:number)=>n?Math.min(2,Math.max(-2,Math.log(n/base))):0
 const ref=r.part?0:f.ref,dep=r.part?0:f.dep
 const values=[log(f.days,120),log(f.wait,12),f.wad-.14,f.sec-.12,f.cond-.82,log(ref,65000),log(dep,1800),Number(!!ref),log(f.est,90000)]
 return {count:text.count,amount:text.amount*Math.exp(values.reduce((sum,x,i)=>sum+x*model.weights[i],0))}
}
