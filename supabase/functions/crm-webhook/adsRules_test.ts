import { assertEquals } from "jsr:@std/assert@1";
import { budgetFloor, fitsBudget } from "./adsRules.ts";

// Pure qualification rules only: no environment, network or database access.
for (const budget of ["2 000–3 000 zł", "2–3 tys. zł", "2 000-3 000 zł netto", "2-3 tys. zł", "2000 zł", "od 2000 zł"]) {
  Deno.test(`WWW_2000 qualifies ${budget} with brief and WWW Meta detail`, () => {
    assertEquals(budgetFloor(budget), 2000);
    for (const detail of ["fotz-brief-27:WWW_2000", "meta:lead-form:www-b2b-2027"]) {
      assertEquals(fitsBudget(budget, "WWW_2000", detail, false), true);
    }
  });
}

Deno.test("WWW_2000 rejects budgets below 2000 even with legacy match", () => {
  for (const budget of ["1999 zł", "1 490 zł", "1–2 tys. zł", "poniżej 2000 zł", "do 2000 zł", null]) {
    for (const detail of ["fotz-brief-27:WWW_2000", "meta:lead-form:www-b2b-2027"]) {
      assertEquals(fitsBudget(budget, "WWW_2000", detail, true), false);
    }
  }
});

Deno.test("WWW_6000 and WWW Meta without new offer retain the 6000 threshold", () => {
  for (const offer of ["WWW_6000", null]) {
    assertEquals(fitsBudget("2–3 tys. zł", offer, "meta:lead-form:www-b2b-2027", true), false);
    assertEquals(fitsBudget("5999 zł", offer, "meta:lead-form:www-b2b-2027", true), false);
    assertEquals(fitsBudget("6 000 zł", offer, "meta:lead-form:www-b2b-2027", false), true);
  }
  assertEquals(fitsBudget("2 000–3 000 zł", "WWW_6000", "fotz-brief-27:WWW_6000", true), false);
  assertEquals(fitsBudget("6000 zł", "WWW_6000", "fotz-brief-27:WWW_6000", false), true);
});

Deno.test("VIDEO_4990 and video Meta retain their threshold and form precedence", () => {
  for (const detail of ["fotz-brief-27:VIDEO_4990", "meta:lead-form:wideo-b2b-2027"]) {
    assertEquals(fitsBudget("4989 zł", "VIDEO_4990", detail, true), false);
    assertEquals(fitsBudget("4990 zł", "VIDEO_4990", detail, false), true);
  }
  assertEquals(fitsBudget("2000 zł", "WWW_2000", "meta:lead-form:wideo-b2b-2027", true), false);
  assertEquals(fitsBudget("4990 zł", "WWW_2000", "meta:lead-form:wideo-b2b-2027", false), true);
});

Deno.test("unrelated services retain legacy qualification", () => {
  assertEquals(fitsBudget("2000 zł", "OTHER", "other", false), false);
  assertEquals(fitsBudget(null, "OTHER", "other", true), true);
});