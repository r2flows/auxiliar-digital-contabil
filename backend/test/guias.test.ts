import { test } from "node:test";
import assert from "node:assert/strict";
import { extrairGuia, rotuloGuia } from "../src/guias.ts";
import { textoDoPdf } from "../src/classify.ts";
import { TEXTO_DAS, TEXTO_DARF, pdfComTexto } from "./fixtures.ts";

test("extrai dados de um DAS", () => {
  const g = extrairGuia(TEXTO_DAS.join("\n"));
  assert.equal(g.tipo, "DAS");
  assert.equal(g.cnpj, "12345678000199");
  assert.equal(g.valor, 1234.56);
  assert.equal(g.vencimento, "2026-12-22");
  assert.equal(g.competencia, "2026-11");
});

test("extrai dados de um DARF", () => {
  const g = extrairGuia(TEXTO_DARF.join("\n"));
  assert.equal(g.tipo, "DARF");
  assert.equal(g.cnpj, "98765432000155");
  assert.equal(g.valor, 87.4);
  assert.equal(g.vencimento, "2026-12-19");
});

test("texto sem dados devolve nulos", () => {
  const g = extrairGuia("documento qualquer sem números");
  assert.equal(g.cnpj, null);
  assert.equal(g.valor, null);
  assert.equal(g.vencimento, null);
});

test("DAS em PDF de ponta a ponta (extração de texto + leitura)", async () => {
  const g = extrairGuia(await textoDoPdf(pdfComTexto(TEXTO_DAS)));
  assert.equal(g.cnpj, "12345678000199");
  assert.equal(g.valor, 1234.56);
  assert.equal(g.vencimento, "2026-12-22");
});

test("rótulo da guia em português", () => {
  assert.equal(rotuloGuia({ tipo: "DAS", valor: 1234.56, vencimento: "2026-12-22" }), "DAS de R$ 1.234,56, vence em 22/12/2026");
});
