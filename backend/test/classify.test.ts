import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizarCompetencia, textoDoPdf } from "../src/classify.ts";
import { PDF_EXTRATO } from "./fixtures.ts";


test("normalizarCompetencia acepta YYYY-MM y MM/YYYY", () => {
  assert.equal(normalizarCompetencia("2026-11"), "2026-11");
  assert.equal(normalizarCompetencia("2026-3"), "2026-03");
  assert.equal(normalizarCompetencia("11/2026"), "2026-11");
  assert.equal(normalizarCompetencia("13/2026"), null);
  assert.equal(normalizarCompetencia(""), null);
});

test("extrae texto de un PDF", async () => {
  const t = await textoDoPdf(PDF_EXTRATO);
  assert.match(t, /Extrato Bancario Itau/);
});
