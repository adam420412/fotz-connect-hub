import { useState } from "react";
import { Calculator, Clipboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { calculateQuote, parseGrosze, quoteMoney, type QuoteFields } from "@/lib/radarQuote";
import { warsawToday } from "@/lib/workingDays";

type Props = { name: string; offer: string; question: string; example: string };
const amounts = [
  ["production", "Produkcja i czas ekipy"],
  ["editing", "Montaż i poprawki"],
  ["expenses", "Dojazd, licencje i inne"],
  ["price", "Cena dla klienta"],
] as const;

export default function RadarQuote(props: Props) {
  // Switching the selected company must also clear the previous estimate.
  return <QuoteForm key={JSON.stringify(props)} {...props} />;
}

function QuoteForm({ name, offer, question, example }: Props) {
  const [values, setValues] = useState<QuoteFields>({
    production: "", editing: "", expenses: "", price: "", scope: offer,
    start: "", delivery: "", question,
  });
  const [feedback, setFeedback] = useState("");
  const update = (key: keyof QuoteFields, value: string) => {
    setFeedback("");
    setValues(prev => ({ ...prev, [key]: value }));
  };
  const today = warsawToday();
  const quote = calculateQuote(values, name, today);
  const { minimum, profit, margin, below, issue, preview } = quote;
  const canSetMinimum = minimum !== null && minimum <= 999_999_999_999;
  const copy = async () => {
    const current = calculateQuote(values, name, warsawToday());
    if (!current.preview) return setFeedback(current.issue);
    try {
      await navigator.clipboard.writeText(current.preview);
      setFeedback("Skopiowano tekst oferty.");
    } catch {
      setFeedback("Zaznacz tekst w podglądzie i skopiuj go ręcznie.");
    }
  };
  const marginLabel = margin === null ? "—" : below && margin >= 29.995 ? "< 30%" :
    margin.toLocaleString("pl-PL", { maximumFractionDigits: 2 }) + "%";

  return <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 text-sm">
    <header className="space-y-1">
      <h3 className="flex items-center gap-2 font-semibold"><Calculator className="h-4 w-4" />Kalkulator oferty</h3>
      <p className="break-words text-muted-foreground">{name} · kwoty netto w zł · minimalna marża 30%</p>
    </header>
    <div className="grid gap-3 sm:grid-cols-2">
      {amounts.map(([key, title]) => {
        const invalid = !!values[key] && parseGrosze(values[key]) === null;
        return <label key={key} className="min-w-0 space-y-1">
          <span>{title}</span>
          <Input inputMode="decimal" autoComplete="off" placeholder="0,00" maxLength={20} value={values[key]}
            aria-invalid={invalid || (key === "price" && below)} onChange={e => update(key, e.target.value)} />
          {invalid && <span className="block text-xs text-destructive">Wpisz kwotę od 0 do 9 999 999 999,99 zł.</span>}
        </label>;
      })}
    </div>
    <dl className="grid gap-3 rounded-lg bg-muted/50 p-3 sm:grid-cols-2" aria-live="polite">
      {[
        ["Suma kosztów", quote.cost === null ? "—" : quoteMoney(quote.cost)],
        ["Minimalna cena netto", minimum === null ? "—" : quoteMoney(minimum)],
        ["Zysk na projekcie", profit === null ? "—" : quoteMoney(profit)],
        ["Marża", marginLabel],
      ].map(([label, amount]) => <div key={label}>
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className={"break-words font-semibold tabular-nums " + (label === "Marża" && below ? "text-destructive" : "")}>{amount}</dd>
      </div>)}
    </dl>
    <Button size="sm" type="button" variant="outline" disabled={!canSetMinimum}
      onClick={() => minimum && update("price", (minimum / 100).toFixed(2).replace(".", ","))}>
      Ustaw cenę minimalną
    </Button>
    <label className="block space-y-1">Zakres i liczba materiałów
      <Textarea value={values.scope} onChange={e => update("scope", e.target.value)} />
    </label>
    {example.trim() && <p className="break-words text-xs text-muted-foreground">Przykład do wglądu wewnętrznego · {example}</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="min-w-0 space-y-1">Start prac
        <Input type="date" min={today} value={values.start} onChange={e => update("start", e.target.value)} />
      </label>
      <label className="min-w-0 space-y-1">Przekazanie materiałów
        <Input type="date" min={values.start > today ? values.start : today} value={values.delivery}
          onChange={e => update("delivery", e.target.value)} />
      </label>
    </div>
    <label className="block space-y-1">Pytanie do klienta
      <Textarea value={values.question} onChange={e => update("question", e.target.value)} />
    </label>
    <div className="space-y-2 border-t pt-3">
      <h4 className="font-medium">Podgląd oferty</h4>
      {preview && <Textarea aria-label="Treść oferty" readOnly rows={12} value={preview} />}
      <p role="status" className={below ? "text-destructive" : "text-muted-foreground"}>{feedback || issue ||
        "Sprawdź zakres i dostępność przed wysłaniem. Kopiujesz wyłącznie tekst widoczny powyżej."}</p>
      <Button type="button" size="sm" disabled={!preview} onClick={copy}>
        <Clipboard className="mr-2 h-4 w-4" />Kopiuj ofertę
      </Button>
      <p className="text-xs text-muted-foreground">Wycena pozostaje w tej karcie do zmiany projektu lub zamknięcia formularza.</p>
    </div>
  </section>;
}
