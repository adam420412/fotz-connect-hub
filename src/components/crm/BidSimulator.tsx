import {useState} from "react";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {evaluateBid,floorNet,hundredths,withVat} from "@/lib/bidSimulation";

type Inputs={cost:string;margin:string;vat:string;weight:string;sector:string;brief:string};
const money=(n:number)=>(n/100).toLocaleString("pl-PL",{style:"currency",currency:"PLN"});
const fmt=(n:number)=>n.toLocaleString("pl-PL",{minimumFractionDigits:2,maximumFractionDigits:2});
const signed=(n:number)=>(n>0?"+":"")+fmt(n);
const muted="text-xs text-muted-foreground";
const checks={
 WWW:[["Podstrony","podstron"],["Języki","język|wersj.{0,12}angiel"],["Migracja","migrac|przeniesien"],["Dostępność","wcag|dostępnoś"],["Integracje","integrac|\\bapi\\b|płatnoś"],["Utrzymanie","hosting|utrzyman|serwisowani|gwarancj"]],
 Wideo:[["Zdjęcia","zdjęciow|nagran"],["Montaż","montaż|postprodukc"],["Animacja","animac|\\b3d\\b"],["Licencje i prawa","licencj|prawa autorsk|praw autorsk"],["Lektor","lektor"],["Emisja","emisj|zakup mediów"]]
};
function Scope({sector,brief}:{sector:string;brief:string}){
 const items=checks[sector as keyof typeof checks];
 if(!items||!brief.trim())return null;
 const missing=items.filter(([,p])=>!new RegExp(p,"iu").test(brief)).map(([n])=>n);
 return <p className={muted}>{missing.length?"Sprawdź w OPZ, czy trzeba doliczyć te pozycje. W opisie nie wykryto haseł z grup „"+missing.join("”, „")+"”.":"W opisie występują hasła ze wszystkich sprawdzanych grup. Potwierdź ilości i zakres w OPZ."}</p>
}
export function BidSimulator({cost,margin,vat,weight,sector,brief}:Inputs){
 const [offer,price]=useState(""),[rival,change]=useState(""),[diff,quality]=useState("");
 const c=hundredths(cost),m=hundredths(margin,9999),v=hundredths(vat,10000),w=hundredths(weight,10000);
 const target=hundredths(offer),other=hundredths(rival);
 const value=diff.trim(),magnitude=hundredths(value.replace(/^[+-]/,""),10000);
 const delta=magnitude===null?null:magnitude*(value.startsWith("-")?-1:1);
 const floor=c&&m!==null?floorNet(c,m):null;
 const invalidDelta=!!value&&(delta===null||w===null||Math.abs(delta)>10000-w);
 const data:{net:number;label:string}[]=[];
 if(floor&&c&&v!==null&&m!==null){
   data.push({net:floor,label:"Minimum przy zadanej marży"});
   for(const b of [m+500,m+1000]){
     const net=floorNet(c,b);
     if(net&&!data.some(row=>row.net===net))data.push({net,label:"Marża "+fmt(b/100)+"%"});
   }
   if(target)data.push({net:target,label:"Twoja oferta"});
 }
 return <Card className="p-4 space-y-4 min-w-0">
 <header><h3 className="font-semibold text-lg">Symulator oferty FOTZ</h3>
 <p className="text-sm text-muted-foreground">Porównaj zysk przy trzech marżach i własnej cenie. Obliczenia korzystają z kosztu, VAT i wagi ceny wpisanych powyżej.</p></header>
 <Scope sector={sector} brief={brief}/>
 <div className="grid gap-3 md:grid-cols-3 text-sm">
 <label>Twoja cena netto (zł)<Input inputMode="decimal" value={offer} onChange={e=>price(e.target.value)} placeholder="Opcjonalnie"/></label>
 <label>Cena konkurenta brutto (zł)<Input inputMode="decimal" value={rival} onChange={e=>change(e.target.value)} placeholder="Założenie do symulacji"/></label>
 <label>Przewaga FOTZ poza ceną (pkt)<Input value={diff} onChange={e=>quality(e.target.value)} placeholder="np. 5, 0 lub -5"/></label>
 </div>
 {!floor||v===null?<p role="status">Uzupełnij dodatni koszt netto, marżę od 0 do 99,99% i VAT od 0 do 100%. Podawaj najwyżej dwa miejsca po przecinku. Limit ceny netto wynosi 10 mld zł.</p>:<>
 <div className="flex flex-wrap gap-3 text-sm"><b>Minimum przy zadanej marży · {money(floor)} netto / {money(withVat(floor,v))} brutto</b></div>
 {m!==null&&m<3000&&<p role="alert">Ustawiona marża jest niższa od celu FOTZ 30%.</p>}
 {offer.trim()&&!target&&<p role="alert">Wpisz dodatnią cenę netto z dokładnością do grosza.</p>}
 {target!==null&&target>0&&target<floor&&<p role="alert" className="font-semibold text-destructive">Poniżej założonej marży. Do minimum brakuje {money(floor-target)} netto.</p>}
 {target&&c&&target>=floor&&m!==null&&m<3000&&target<(floorNet(c,3000)??Infinity)?<p role="alert">Twoja oferta nie osiąga marży 30%.</p>:null}
 {rival.trim()&&!other&&<p role="alert">Sprawdź cenę brutto konkurenta. Musi być dodatnia.</p>}
 {other&&w===null?<p role="status">Żeby porównać punkty, wpisz powyżej wagę ceny od 0 do 100%.</p>:null}
 {invalidDelta&&<p role="alert">Różnica punktów poza ceną nie może przekraczać {w===null?"limitu z SWZ":fmt(100-w/100)+" pkt"}. Sprawdź również wagę ceny.</p>}
 <div className="overflow-auto"><table className="w-full text-right text-sm tabular-nums whitespace-nowrap">
 <thead className={muted}><tr>{["Wariant","Netto","Brutto","Zysk na zleceniu","Marża","Cena FOTZ / rywal (pkt)","Wynik FOTZ"].map(t=><th key={t} className="p-2 first:text-left">{t}</th>)}</tr></thead>
 <tbody>{data.map(({net,label})=>{
 const r=evaluateBid(net,c!,v,other,w,invalidDelta?null:delta),s=r.score;
 const outcome=!s?"—":s.total!==null?s.total===0?"Remis":signed(s.total)+" pkt":s.gap>s.cap?"Brak możliwości remisu":s.gap< -s.cap?"Przewaga niezależnie od jakości":s.gap>0?"Do remisu +"+fmt(s.gap)+" pkt":s.gap===0?"Remis cenowy":"Zapas "+fmt(-s.gap)+" pkt";
 return <tr key={label} className={"border-t "+(net<floor?"text-destructive":label==="Twoja oferta"?"bg-muted font-semibold":"")}><td className="text-left p-2">{label}</td><td className="p-2">{money(net)}</td><td className="p-2">{money(r.gross)}</td><td className="p-2">{money(r.profit)}</td><td className="p-2">{fmt(r.margin)}%</td><td className="p-2">{s?fmt(s.ours)+" / "+fmt(s.theirs):"—"}</td><td className="p-2">{outcome}</td></tr>
 })}</tbody></table></div>
 </>}
 <p className={muted}>Zysk to cena netto pomniejszona o podany koszt z rezerwą. Pozostałe warianty zwiększają marżę o 5 i 10 punktów procentowych, o ile pozostaje poniżej 100%. Symulacja zakłada dwie ważne oferty i punktację „najniższa cena brutto / cena badana × waga” z zaokrągleniem do 0,01 pkt. Przewaga to punkty FOTZ minus punkty rywala za pozostałe kryteria. Wynik dodatni oznacza prowadzenie w tym scenariuszu. Sprawdź wzór i zasady remisu w SWZ.</p>
 </Card>
}
