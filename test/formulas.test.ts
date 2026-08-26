import assert from "node:assert/strict";
import test from "node:test";
import { buildColumnConfig } from "../src/sheets/columns.js";
import { buildAverageFormula } from "../src/sheets/formulas.js";

test("builds locale-aware formulas with the existing column layout", () => {
  const columns = buildColumnConfig("G", "K");
  const spanish = buildAverageFormula(columns, 5, "es_ES");
  const english = buildAverageFormula(columns, 5, "en_US");
  assert.match(spanish, /^=SI\(/);
  assert.match(spanish, /K5;L5;M5/);
  assert.match(english, /^=IF\(/);
  assert.match(english, /K5,L5,M5/);
});
