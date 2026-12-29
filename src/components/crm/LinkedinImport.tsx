import { useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { compare, type LinkedinBase } from "@/lib/linkedinCsv";

const PAGE_SIZE = 15;

export default function LinkedinImport({ base }: { base: readonly LinkedinBase[] }) {
  const file = useRef<HTMLInputElement>(null);
  const owner = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const [results, setResults] = useState<ReturnType<typeof compare> | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function reset(clearInputs = false) {
    revision.current++;
    setResults(null);
    setPage(0);
    setBusy(false);
    setError("");
    if (clearInputs && file.current && owner.current) {
      file.current.value = "";
      owner.current.value = "";
    }
  }

  async function review() {
    reset();
    const run = revision.current;
    const source = file.current?.files?.[0];
    if (!source || !source.name.toLowerCase().endsWith(".csv")) {
      setError("Wybierz rozpakowany plik CSV.");
      return;
    }
    if (source.size > 30_000_000) {
      setError("Plik przekracza 30 MB. Wybierz mniejszy eksport.");
      return;
    }
    setBusy(true);
    try {
      const csv = await source.text();
      if (run !== revision.current) return;
      setResults(compare(csv, owner.current?.value || "", base));
    } catch (e) {
      if (run === revision.current) {
        setError(e instanceof Error && !(e instanceof DOMException) ? e.message : "Nie można odczytać pliku.");
      }
    } finally {
      if (run === revision.current) setBusy(false);
    }
  }

  const total = results?.output.length ?? 0;
  const pages = Math.ceil(total / PAGE_SIZE);
  const start = page * PAGE_SIZE;
  const rows = results?.output.slice(start, start + PAGE_SIZE);

  return (
    <details className="min-w-0 rounded-lg border bg-card p-4 text-sm text-card-foreground"
      onToggle={e => { if (!e.currentTarget.open) reset(true); }}>
      <summary className="cursor-pointer font-semibold">
        <FileSpreadsheet className="mx-1 inline h-4 w-4" aria-hidden="true" />
        Porównaj eksport LinkedIna z CRM
      </summary>
      <p className="mt-3 text-muted-foreground">
        Wybierz Connections.csv lub messages.csv. Plik jest analizowany tylko w tej karcie przeglądarki.
        Zamknięcie panelu usuwa podgląd. Porównanie nie zapisuje kontaktów i nie wysyła wiadomości.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="min-w-0 font-medium">
          Eksport do 30 MB
          <Input className="mt-1" ref={file} type="file" accept=".csv,text/csv" onChange={() => reset()} />
        </label>
        <label className="min-w-0 font-medium">
          Twój profil LinkedIn (tylko do wiadomości)
          <Input className="mt-1" ref={owner} type="url" autoComplete="off" spellCheck={false}
            placeholder="https://www.linkedin.com/in/…" onChange={() => reset()} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={review} disabled={busy}>{busy ? "Analizuję…" : "Porównaj lokalnie"}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => reset(true)}>Wyczyść</Button>
      </div>
      {error && <p role="alert" className="mt-3 text-destructive">{error}</p>}
      {results && (
        <div className="mt-4 space-y-3">
          <div role="status" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Profile", total], ["Zgodne z CRM", results.matched],
              ["Powtórzenia", results.dupes], ["Pominięte wiersze", results.skipped],
            ].map(([label, count]) => (
              <div key={label} className="rounded-md bg-muted p-2">
                <div className="text-xs text-muted-foreground">{label}</div>
                <div className="text-lg font-semibold tabular-nums">{count}</div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Porównano z bazą liczącą {base.length} kart. Zgodność wymaga jednego pasującego adresu profilu i zgodnej nazwy.
            Zbieżność nazwisk sprawdź ręcznie. Brak dopasowania nie oznacza zgody na kontakt.
            {results.message && " Pomijamy wiadomości grupowe oraz rekordy bez rozpoznanego adresu lub daty."}
          </p>
          {total === 0 ? (
            <p>Nie znaleziono profili do porównania. Sprawdź plik i adres własnego profilu.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full table-fixed text-left text-xs sm:text-sm">
                <thead className="bg-muted">
                  <tr><th className="p-2">Osoba</th><th className="p-2">Porównanie</th>
                    <th className="p-2">{results.message ? "Ostatnia wiadomość" : "Data połączenia"}</th></tr>
                </thead>
                <tbody className="divide-y [overflow-wrap:anywhere]">
                  {rows?.map((row, i) => (
                    <tr key={start + i}>
                      <td className="p-2 font-medium">{row.name}<span className="block text-xs text-muted-foreground">{row.company}</span></td>
                      <td className="p-2">{row.match}</td>
                      <td className="p-2">{row.date || "—"}
                        {results.message && <span className="block text-xs text-muted-foreground">{row.dir} · łącznie {row.count}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setPage(page - 1)} disabled={!page}>Wstecz</Button>
              <span aria-live="polite">Strona {page + 1} z {pages}</span>
              <Button type="button" size="sm" variant="outline" onClick={() => setPage(page + 1)} disabled={page >= pages - 1}>Dalej</Button>
            </div>
          )}
        </div>
      )}
    </details>
  );
}
