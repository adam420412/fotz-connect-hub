export type QuoteFields = {
  production: string;
  editing: string;
  expenses: string;
  price: string;
  scope: string;
  start: string;
  delivery: string;
  question: string;
};

// Keep all comparisons in grosze. Accept decimal commas and grouped Polish amounts.
export function parseGrosze(input: string): number | null {
  const raw = input.trim();
  if (!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.replace(/\s/g, "").split(/[.,]/);
  if (whole.length > 10) return null;
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

const currency = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });
export const quoteMoney = (cents: number) => currency.format(cents / 100);
const datePL = (date: string) => date.split("-").reverse().join(".");

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function calculateQuote(fields: QuoteFields, name: string, today: string) {
  const { production, editing, expenses, price, scope, start, delivery, question } = fields;
  const costs = [production, editing, expenses].map(parseGrosze);
  const cost = costs.some(x => x === null) ? null : costs.reduce<number>((sum, x) => sum + (x ?? 0), 0);
  const sale = parseGrosze(price);
  // (sale - cost) / sale >= 30%  ⇔  sale >= ceil(10 * cost / 7).
  const minimum = cost && cost > 0 ? Math.ceil(cost * 10 / 7) : null;
  const profit = cost !== null && sale ? sale - cost : null;
  const margin = profit !== null && sale ? 100 * profit / sale : null;
  const below = minimum !== null && sale !== null && sale < minimum;
  let issue = "";
  if (!name.trim()) issue = "Wybierz odbiorcę oferty.";
  else if (cost === null) issue = "Uzupełnij wszystkie koszty netto. Jeśli koszt nie występuje, wpisz 0.";
  else if (!cost) issue = "Suma kosztów musi być większa od zera.";
  else if (minimum !== null && minimum > 999_999_999_999) issue = "Koszty przekraczają zakres kalkulatora.";
  else if (!sale) issue = "Podaj dodatnią cenę netto z dokładnością do grosza.";
  else if (below) issue = "Marża poniżej 30%. Podnieś cenę co najmniej do wskazanego minimum.";
  else if (!scope.trim()) issue = "Opisz zakres prac i liczbę materiałów.";
  else if (!isDate(start) || !isDate(delivery)) issue = "Podaj datę rozpoczęcia i przekazania materiałów.";
  else if (start < today || delivery < start) issue = "Start nie może być w przeszłości, a przekazanie przed startem.";
  else if (!question.trim()) issue = "Dodaj pytanie o kolejny krok.";

  const preview = issue || !sale ? "" : [
    "Dzień dobry,",
    "przesyłam propozycję realizacji od FOTZ Studio.",
    scope.trim(),
    "Proponowany start " + datePL(start) + "\nPrzekazanie materiałów do " + datePL(delivery) +
      "\nCena za cały zakres " + quoteMoney(sale) + " netto.",
    question.trim(),
    "Pozdrawiam\nAdam z FOTZ Studio",
  ].join("\n\n");
  return { cost, minimum, profit, margin, below, issue, preview };
}
