import { estimate } from "./pricing.js";
import assert from "node:assert/strict";
for (const [profile, units, months, value] of [
  ["MYPE", 1, 6, 800],
  ["MYPE", 300, 12, 2000],
  ["MYPE", 301, 12, null],
  ["Mediana", 301, 12, 2500],
  ["Mediana", 2000, 12, 6000],
  ["Retail", 2001, 12, null],
  ["Mediana", 500, 24, null],
  ["MYPE", 0, 6, null],
])
  assert.equal(estimate({ profile, units, months }), value);
