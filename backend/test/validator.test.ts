import { test } from "node:test";
import assert from "node:assert/strict";
import { validarXml, isXml } from "../src/validator.ts";
import { nfe } from "./fixtures.ts";

test("NF-e 2026 correta passa sem problemas", () => {
  const r = validarXml(nfe({ itens: [{ vProd: 100 }, { vProd: 250.5 }] }));
  assert.equal(r.modelo, "nfe");
  assert.equal(r.status, "ok", JSON.stringify(r.issues));
  assert.equal(r.itens, 2);
  assert.equal(r.competencia, "2026-11");
  assert.equal(r.emitente?.cnpj, "12345678000199");
});

test("item sem grupo IBSCBS em emitente do regime normal é erro", () => {
  const r = validarXml(nfe({ itens: [{ vProd: 100 }, { vProd: 50, semGrupo: true }] }));
  assert.equal(r.status, "erro");
  assert.ok(r.issues.some((i) => i.campo === "IBSCBS" && i.item === 2));
});

test("Simples Nacional sem grupo gera só informação", () => {
  const r = validarXml(nfe({ crt: "1", itens: [{ vProd: 100, semGrupo: true }], semTotal: true }));
  assert.equal(r.status, "ok");
  assert.ok(r.issues.some((i) => i.nivel === "info" && i.campo === "CRT"));
});

test("alíquota de CBS diferente da de teste de 2026 gera alerta", () => {
  const r = validarXml(nfe({ itens: [{ vProd: 100, pCBS: 8.8 }] }));
  assert.equal(r.status, "alerta");
  assert.ok(r.issues.some((i) => i.campo === "pCBS"));
});

test("valor de CBS que não confere com base × alíquota é erro", () => {
  const r = validarXml(nfe({ itens: [{ vProd: 100, vCBS: 5 }] }));
  assert.equal(r.status, "erro");
  assert.ok(r.issues.some((i) => i.campo === "vCBS"));
});

test("cClassTrib inválido e CST inválido são erro", () => {
  const r = validarXml(nfe({ itens: [{ vProd: 100, cst: "1", cClassTrib: "abc" }] }));
  assert.ok(r.issues.some((i) => i.campo === "CST"));
  assert.ok(r.issues.some((i) => i.campo === "cClassTrib"));
});

test("total IBSCBSTot diferente da soma dos itens é erro; ausência também", () => {
  const r1 = validarXml(nfe({ itens: [{ vProd: 100 }], totCBS: 2 }));
  assert.ok(r1.issues.some((i) => i.campo === "IBSCBSTot/vCBS"));
  const r2 = validarXml(nfe({ itens: [{ vProd: 100 }], semTotal: true }));
  assert.ok(r2.issues.some((i) => i.campo === "IBSCBSTot"));
});

test("XML inválido e não fiscal", () => {
  assert.equal(validarXml("<nfeProc><NFe>").status, "erro");
  assert.equal(validarXml("<?xml version='1.0'?><foo/>").modelo, "desconhecido");
  assert.ok(isXml(Buffer.from("<?xml version='1.0'?><a/>")));
  assert.ok(!isXml(Buffer.from("%PDF-1.7")));
});
