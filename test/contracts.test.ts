import assert from "node:assert/strict";
import test from "node:test";
import { parseWriteResultRequest } from "../src/contracts.js";

const base = {
  sheetId: "sheet-123",
  options: {
    tabName: "ORIGINAL",
    colRefCatastral: "G",
    colResultStart: "K",
    providersEnabled: { idealista: true, bbva: true },
  },
  rowIndex: 12,
};

test("parses an Idealista OK result", () => {
  const parsed = parseWriteResultRequest({
    ...base,
    provider: "idealista",
    result: { status: "OK", minVenta: 100000, maxVenta: 120000 },
  });
  assert.equal(parsed.provider, "idealista");
  assert.equal(parsed.result.status, "OK");
});

test("requires an error for SKIP", () => {
  assert.throws(() => parseWriteResultRequest({
    ...base,
    provider: "bbva",
    result: { status: "SKIP" },
  }), /error/);
});
