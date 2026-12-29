import assert from "node:assert/strict";
import {
  posts,
  matchPost,
  attributed,
  shortlist,
} from "../src/lib/socialJanuary";
import type { Lead, Deal } from "../src/hooks/useCRM";
import type { RadarData } from "../src/lib/salesRadar";
assert.equal(posts.length, 89);
assert.equal(new Set(posts.map((p) => p.code)).size, 89);
assert.equal(posts.filter((p) => p.channel === "Instagram").length, 18);
assert.equal(posts.filter((p) => p.pending).length, 3);
const lead = {
  id: "a",
  created_at: "2027-02-01T10:00:00Z",
  notes: posts[0].tag,
} as Lead;
for (const p of posts) {
  const url = new URL(p.link);
  assert.equal(url.hostname, "fotz.pl");
  assert.equal(url.searchParams.get("utm_content"), p.code);
  const source = Object.fromEntries(url.searchParams);
  assert.equal(
    matchPost({ ...lead, notes: null, ...source }),
    p.pending ? undefined : p,
  );
  assert.equal(matchPost({ ...lead, notes: p.tag }), p.pending ? undefined : p);
}
for (const extra of [
  { gclid: "123" },
  { utm_medium: "cpc" },
  { utm_source: "unrelated" },
  { notes: lead.notes + posts[1].tag },
  { created_at: "2026-01-02T15:00:00Z" },
  { source_channel: "meta_ads" },
])
  assert.equal(matchPost({ ...lead, ...extra }), undefined);
const deal = {
  id: "x",
  lead_id: "a",
  currency: "PLN",
  stage: "won",
  created_at: lead.created_at,
  value: 5000,
} as Deal;
const hits = attributed(
  [lead, lead],
  [
    deal,
    deal,
    { ...deal, id: "two", currency: "EUR" },
    { ...deal, id: "three", stage: "lost" },
    { ...deal, id: "four", lead_id: null },
  ],
);
assert.equal(hits.length, 1);
assert.equal(hits[0].value, 5000);
const data = {
  date: "2026-12-29",
  returns: [{ company: "Hold" }],
  items: ["Hold", "Zapisana", "Pozostala", "Pozostala"].map((name, i) => ({
    name,
    id: String(i),
    segment: "test",
    event: "",
    score: 90,
  })),
} as RadarData;
assert.deepEqual(
  shortlist(data, [{ ...lead, company: "Zapisana" }]).map((p) => p.name),
  ["Pozostala"],
);
console.log(
  "89 slots, UTM, source guards, deal totals and prospect exclusions OK",
);
