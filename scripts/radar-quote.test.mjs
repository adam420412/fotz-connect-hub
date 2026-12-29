import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const vite = await createServer({
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom", optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const { calculateQuote, parseGrosze } = await vite.ssrLoadModule("/src/lib/radarQuote.ts");
  const { default: RadarQuote } = await vite.ssrLoadModule("/src/components/crm/RadarQuote.tsx");
  const base = {
    production: "1 000,00", editing: "350.50", expenses: "49,50", price: "2000",
    scope: "Trzy filmy", start: "2030-01-02", delivery: "2030-01-05", question: "Czy termin pasuje?",
  };
  const calc = (change = {}, name = "Test") => calculateQuote({ ...base, ...change }, name, "2030-01-01");
  assert.equal(parseGrosze("1\u00a0234,5"), 123450);
  for (const x of ["", " ", "2 4", "-5", "1.001", "1e2", "0,001", "NaN", "Infinity", "10000000000"]) {
    assert.equal(parseGrosze(x), null);
  }
  const q = calc();
  assert.equal(q.cost, 140000);
  assert.equal(q.minimum, 200000);
  assert.equal(q.margin, 30);
  assert.equal(q.profit, 60000);
  assert.match(q.preview, /Trzy filmy/);
  assert.match(q.preview, /05\.01\.2030/);
  assert.match(q.preview, /2000,00\s+zł netto/);
  assert.doesNotMatch(q.preview, /koszt|marża|1400|600|Test/i);
  assert.equal(calc({ price: "1999,99" }).preview, "");
  assert.equal(calc({ expenses: "49,51" }).minimum, 200002);
  assert.ok(calc({ expenses: "49,51", price: "2000,02" }).preview);
  assert.equal(calc({ production: "0", editing: "0", expenses: "0" }).preview, "");
  assert.equal(calc({}, "   ").preview, "");
  for (const key of Object.keys(base)) assert.equal(calc({ [key]: " " }).preview, "");
  for (const change of [{ delivery: "2030-02-29" }, { start: "2029-12-31" },
    { delivery: "2030-01-01" }, { production: "-1" }, { price: "0" }]) assert.equal(calc(change).preview, "");
  for (let cents = 1; cents <= 1000; cents++) {
    const values = { production: String(cents / 100), editing: "0", expenses: "0" };
    const { minimum } = calc(values);
    assert.ok(minimum * 7 >= cents * 10 && (minimum - 1) * 7 < cents * 10);
    assert.ok(calc({ ...values, price: String(minimum / 100) }).preview);
    assert.equal(calc({ ...values, price: String((minimum - 1) / 100) }).preview, "");
  }
  const html = renderToStaticMarkup(createElement(RadarQuote, {
    name: "Test", offer: base.scope, question: base.question, example: "Demo",
  }));
  assert.match(html, /Kalkulator oferty/);
  assert.match(html, /<button[^>]*disabled[^>]*>[^]*Kopiuj ofertę/);
  assert.doesNotMatch(html, /Treść oferty/);
  console.log("OK · kalkulator oferty, 1000 granic marży, walidacja i renderowanie");
} finally {
  await vite.close();
}
