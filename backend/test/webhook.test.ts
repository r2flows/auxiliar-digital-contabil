import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifySignature } from "../src/kapso.ts";
import { eventos } from "../src/webhook.ts";
import { competenciaAtual } from "../src/competencia.ts";

test("firma HMAC del webhook de Kapso", () => {
  const body = JSON.stringify({ message: { id: "wamid.1" } });
  const sig = createHmac("sha256", "segredo").update(body).digest("hex");
  assert.ok(verifySignature(body, sig, "segredo"));
  assert.ok(!verifySignature(body, sig, "outro"));
  assert.ok(!verifySignature(body + " ", sig, "segredo"));
  assert.ok(!verifySignature(body, undefined, "segredo"));
});

test("eventos: payload individual y en lote", () => {
  assert.equal(eventos({ message: { id: "a" } }).length, 1);
  assert.equal(eventos({ type: "whatsapp.message.received", batch: true, data: [{ message: {} }, { message: {} }] }).length, 2);
  assert.equal(eventos({}).length, 0);
});

test("competência atual é o mês anterior", () => {
  assert.equal(competenciaAtual(new Date("2027-01-15T12:00:00-03:00")), "2026-12");
  assert.equal(competenciaAtual(new Date("2026-12-24T12:00:00-03:00")), "2026-11");
});
