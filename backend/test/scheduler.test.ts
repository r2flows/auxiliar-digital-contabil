import { test } from "node:test";
import assert from "node:assert/strict";
import { agoraLocal, etapaVigente, ETAPAS_DOCUMENTOS, ETAPAS_GUIA, horarioComercial, prazoDocumentos } from "../src/scheduler.ts";

test("etapas de documentos em torno do prazo (dia 5)", () => {
  const prazo = prazoDocumentos("2027-01-10", 5);
  assert.equal(prazo, "2027-01-05");
  assert.equal(etapaVigente("2026-12-30", prazo, ETAPAS_DOCUMENTOS, 3), null);
  assert.equal(etapaVigente("2026-12-31", prazo, ETAPAS_DOCUMENTOS, 3), "D-5");
  assert.equal(etapaVigente("2027-01-03", prazo, ETAPAS_DOCUMENTOS, 3), "D-2");
  assert.equal(etapaVigente("2027-01-05", prazo, ETAPAS_DOCUMENTOS, 3), "D-2");
  assert.equal(etapaVigente("2027-01-06", prazo, ETAPAS_DOCUMENTOS, 3), "D+1");
  assert.equal(etapaVigente("2027-01-09", prazo, ETAPAS_DOCUMENTOS, 3), null);
});

test("etapas de guia em torno do vencimento", () => {
  assert.equal(etapaVigente("2026-12-18", "2026-12-22", ETAPAS_GUIA, 1), null);
  assert.equal(etapaVigente("2026-12-19", "2026-12-22", ETAPAS_GUIA, 1), "D-3");
  assert.equal(etapaVigente("2026-12-22", "2026-12-22", ETAPAS_GUIA, 1), "D0");
  assert.equal(etapaVigente("2026-12-24", "2026-12-22", ETAPAS_GUIA, 1), null);
});

test("horário comercial em São Paulo", () => {
  // 2026-12-24 é quinta-feira; 13:00 UTC = 10:00 em São Paulo
  assert.ok(horarioComercial(agoraLocal(new Date("2026-12-24T13:00:00Z"))));
  // 2026-12-26 é sábado
  assert.ok(!horarioComercial(agoraLocal(new Date("2026-12-26T13:00:00Z"))));
  // 23:00 UTC = 20:00 em São Paulo
  assert.ok(!horarioComercial(agoraLocal(new Date("2026-12-24T23:00:00Z"))));
});
