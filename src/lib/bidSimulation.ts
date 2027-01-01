// Monetary amounts are integer grosze, percentages are basis points.
export function hundredths(raw:string, max=1e12):number|null {
  const value=raw.trim().replace(",",".");
  if(/\s/.test(value)&&!/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:\.\d{1,2})?$/.test(value))return null;
  const clean=value.replace(/\s/g,"");
  if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(clean))return null;
  const [whole,fraction=""]=clean.split(".");
  const n=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  return Number.isSafeInteger(n)&&n<=max?n:null;
}
export function floorNet(cost:number,margin:number){
  if(!Number.isSafeInteger(cost)||cost<1||cost>1e12||!Number.isInteger(margin)||margin<0||margin>=10000)return null;
  const d=BigInt(10000-margin);
  const cents=(BigInt(cost)*10000n+d-1n)/d;
  return cents<=1000000000000n?Number(cents):null;
}
export function withVat(net:number,vat:number){
  return Number((BigInt(net)*BigInt(10000+vat)+5000n)/10000n);
}
export function evaluateBid(net:number,cost:number,vat:number,rival:number|null,weight:number|null,quality:number|null){
  const gross=withVat(net,vat);
  const base={net,gross,profit:net-cost,margin:(net-cost)*100/net};
  if(!rival||!gross||weight===null||weight<0||weight>10000)return {...base,score:null};
  const cheapest=Math.min(gross,rival);
  const points=(price:number)=>Number((2n*BigInt(weight)*BigInt(cheapest)+BigInt(price))/(2n*BigInt(price)));
  const ours=points(gross),theirs=points(rival);
  const gap=theirs-ours;
  const cap=10000-weight;
  const total=quality===null||Math.abs(quality)>cap?null:(quality-gap)/100;
  return {...base,score:{ours:ours/100,theirs:theirs/100,gap:gap/100,cap:cap/100,total}};
}
