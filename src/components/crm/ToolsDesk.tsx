import { useState } from "react";
import { ArrowUpRight, Star, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Tool = {
  name: string;
  section: string;
  url: string;
  task: string;
  plan?: string;
  crm?: [string, string];
};

const bundle = "Build Faster Bundle · dostęp roczny";
const apps: Tool[] = [
  {name:"Topical Map AI", section:"SEO", plan:"Tier 1", url:"https://topicalmap.ai/maps", task:"Grupuj frazy według potrzeb klientów. Dla FOTZ wybierz Polskę i język polski.", crm:["digital","Wyniki w Google"]},
  {name:"NeuronWriter", section:"SEO", plan:"Tier 3", url:"https://app.neuronwriter.com/", task:"Porównaj treść strony z wynikami wyszukiwania i przygotuj brief dla autora.", crm:["digital","Wyniki w Google"]},
  {name:"VisualSitemaps", section:"SEO", plan:"Tier 1", url:"https://app.visualsitemaps.com/users/sign_in", task:"Zrób mapę serwisu i porównaj nawigację przed migracją i po niej."},
  {name:"LeadOcean", section:"Sprzedaż", plan:"Tier 1", url:"https://app.leadocean.io/login", task:"Znajdź firmy i sprawdź dane kontaktowe. Przed dodaniem porównaj z bazą CRM.", crm:["leads","Sprawdź leady"]},
  {name:"Kanbox", section:"Sprzedaż", plan:"Tier 2", url:"https://app.kanbox.io/", task:"Przejrzyj rozmowy na LinkedIn i zaplanuj kolejny kontakt z firmą.", crm:["linkedin","LinkedIn w CRM"]},
  {name:"TidyCal", section:"Sprzedaż", plan:"Individual", url:"https://tidycal.com/dashboard", task:"Ustal dostępne terminy konsultacji i skopiuj link do rezerwacji.", crm:["bookings","Rezerwacje CRM"]},
  {name:"Enginemailer", section:"Sprzedaż", plan:"Tier 1", url:"https://portal.enginemailer.com/", task:"Przygotuj serię wiadomości dla osób, które zapisały się na listę.", crm:["ads","Kampanie w CRM"]},
  {name:"Buildin", section:"Organizacja", plan:"Tier 1", url:"https://buildin.ai/login/", task:"Zbierz brief, listę materiałów i akceptacje do projektu."},
  {name:"DarkMySite", section:"WWW i automatyzacja", plan:"1 kod", url:"https://darkmysite.com/", task:"Skorzystaj z dokumentacji trybu ciemnego WordPress i sprawdź kontrast formularzy."},
  {name:"Bolt", section:"WWW i automatyzacja", plan:bundle, url:"https://bolt.new/", task:"Przygotuj interaktywny prototyp strony do wyceny lub prezentacji."},
  {name:"Emergent", section:"WWW i automatyzacja", plan:bundle, url:"https://app.emergent.sh/", task:"Sprawdź pomysł na aplikację lub konfigurator na przykładowych danych."},
  {name:"Pica / One", section:"WWW i automatyzacja", plan:bundle, url:"https://www.picaos.com/", task:"Sprawdź dostępne integracje i wymagane uprawnienia przed połączeniem aplikacji."},
  {name:"Hostinger", section:"WWW i automatyzacja", plan:bundle, url:"https://hpanel.hostinger.com/", task:"Sprawdź plan hostingowy, domeny i dostępne środowiska testowe."},
  {name:"Reclaim", section:"Organizacja", plan:bundle, url:"https://app.reclaim.ai/", task:"Zarezerwuj w kalendarzu czas na wyceny, spotkania i pracę nad projektami."},
  {name:"Google Analytics", section:"Pomiar", url:"https://analytics.google.com/", task:"Sprawdź źródła sesji, kraje i konwersje w GA4.", crm:["digital","FOTZ w sieci"]},
  {name:"Search Console", section:"Pomiar", url:"https://search.google.com/search-console/performance/search-analytics?resource_id=https%3A%2F%2Ffotz.pl%2F", task:"Porównaj kliknięcia i CTR dla fotz.pl według frazy, kraju lub urządzenia.", crm:["digital","FOTZ w sieci"]},
  {name:"Search Console · studio", section:"Pomiar", url:"https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Afotz-studio.pl", task:"Sprawdź widoczność fotz-studio.pl i zmiany w trakcie migracji."},
  {name:"Google Ads", section:"SEO", url:"https://ads.google.com/aw/keywordplanner/home", task:"Otwórz Planer słów kluczowych, porównaj popyt i stawki dla Polski.", crm:["ads","Reklamy w CRM"]},
  {name:"Ahrefs", section:"SEO", url:"https://app.ahrefs.com/", task:"Przejrzyj audyty techniczne, linki oraz raporty widoczności domen."},
];
const groups = ["Wszystkie", "Ulubione", "AppSumo", ...new Set(apps.map(a=>a.section))];
const norm = (s:string) => s.toLowerCase().replace(/ł/g,"l").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const external = {target:"_blank", rel:"noopener noreferrer"};
export default function ToolsDesk({userId, go}:{userId:string; go:(page:string)=>void}) {
  const storage = "fotz:tools:pins:"+userId;
  const [query,setQuery] = useState("");
  const [group,setGroup] = useState("Wszystkie");
  const [localError,setLocalError] = useState(false);
  const [pins,setPins] = useState<string[]>(()=>{
    try {
      const raw = JSON.parse(localStorage.getItem(storage) || "[]");
      return apps.filter(a=>Array.isArray(raw)&&raw.includes(a.name)).map(a=>a.name);
    } catch {return []}
  });
  function pin(name:string) {
    const next = pins.includes(name) ? pins.filter(x=>x!==name) : [...pins,name];
    setPins(next);
    try {localStorage.setItem(storage,JSON.stringify(next));setLocalError(false)}
    catch {setLocalError(true)}
  }
  const visible = apps.filter(a =>
    (group==="Wszystkie" || group===a.section || (group==="AppSumo" && a.plan) ||
      (group==="Ulubione" && pins.includes(a.name))) &&
    norm([a.name,a.section,a.task,a.plan].join(" ")).includes(norm(query.trim()))
  ).sort((a,b)=>Number(pins.includes(b.name))-Number(pins.includes(a.name)));
  return <section className="space-y-4 py-3" aria-label="Narzędzia FOTZ">
    <div className="flex flex-wrap gap-3 justify-between items-center">
      <div><h2 className="text-xl font-semibold">Narzędzia FOTZ</h2>
      <p className="text-sm text-muted-foreground">Aplikacje otwierają się w nowej karcie. Ulubione zapisujesz w tej przeglądarce.</p></div>
      <Button variant="outline" asChild><a {...external} href="https://appsumo.com/account/products/">Licencje AppSumo <ArrowUpRight size={16} className="ml-1"/></a></Button>
    </div>
    <div className="relative max-w-lg"><Search className="absolute left-3 top-3 text-muted-foreground" size={16}/>
      <Input value={query} onChange={e=>setQuery(e.target.value)} type="search" aria-label="Szukaj narzędzia" className="pl-9" placeholder="Szukaj po nazwie lub zadaniu…"/></div>
    <div className="flex flex-wrap gap-2">{groups.map(g=><Button key={g} type="button" size="sm" variant={group===g?"default":"outline"} aria-pressed={group===g} onClick={()=>setGroup(g)}>{g}</Button>)}</div>
    <div className="flex flex-wrap gap-2 justify-between text-xs text-muted-foreground">
      <span role="status">Wyświetlono {visible.length} z {apps.length}</span>
      <span>AppSumo · 9 osobnych narzędzi i 5 usług z pakietu rocznego. Ważność sprawdzisz u dostawcy.</span>
    </div>
    {localError && <p role="alert">Nie udało się zapisać ulubionych na tym urządzeniu.</p>}
    {!visible.length && <Card className="p-6 text-center"><p className="mb-3">{group==="Ulubione"&&!pins.length?"Oznacz narzędzie gwiazdką, aby je tu zobaczyć.":"Brak pasujących narzędzi."}</p>
      <Button variant="outline" onClick={()=>{setGroup("Wszystkie");setQuery("")}}>Pokaż wszystkie</Button></Card>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {visible.map(a=><Card key={a.name} className="flex flex-col min-w-0 p-4 gap-3">
        <div className="flex justify-between gap-2">
          <div><p className="text-xs text-muted-foreground">{a.section}</p><h3 className="font-semibold text-lg">{a.name}</h3></div>
          <Button size="icon" variant="ghost" className="shrink-0" onClick={()=>pin(a.name)} aria-pressed={pins.includes(a.name)} aria-label={"Ulubione · "+a.name}>
            <Star size={18} className={pins.includes(a.name)?"fill-amber-400 text-amber-500":"text-muted-foreground"}/></Button>
        </div>
        <p className="text-sm flex-1">{a.task}</p>
        <p className="text-xs text-muted-foreground">{a.plan ? "AppSumo · "+a.plan : "Poza AppSumo"}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" asChild><a href={a.url} {...external} aria-label={"Otwórz "+a.name}>Otwórz <ArrowUpRight className="ml-1" size={15}/></a></Button>
          {a.crm && <Button variant="outline" size="sm" onClick={()=>go(a.crm![0])}>{a.crm[1]}</Button>}
        </div>
      </Card>)}
    </div>
  </section>;
}
