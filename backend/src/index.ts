import { serve } from "@hono/node-server";
import { Hono, type Context } from "hono";
import { timingSafeEqual } from "node:crypto";
import { config } from "./config.js";
import { migrate, q } from "./db.js";
import { verifySignature } from "./kapso.js";
import { eventoDeStatus, eventos, jaProcessado, processarEvento, processarStatus, registrarDocumento } from "./webhook.js";
import { painel } from "./painel.js";
import { iniciarScheduler, rodarLembretes } from "./scheduler.js";
import type { Empresa } from "./store.js";
import { exportarZip, relatorioHtml, dadosRelatorio } from "./report.js";
import { competenciaAtual } from "./competencia.js";

const app = new Hono();

app.get("/health", async (c) => {
  await q("SELECT 1");
  return c.json({ ok: true, model: config.model });
});

// Webhook de Kapso: responde 200 rápido y procesa en segundo plano.
app.post("/webhooks/kapso", async (c) => {
  const raw = await c.req.text();
  if (!verifySignature(raw, c.req.header("x-webhook-signature"), config.kapsoWebhookSecret())) {
    return c.json({ error: "assinatura inválida" }, 401);
  }
  const evento = c.req.header("x-webhook-event");
  const status = eventoDeStatus(evento);
  if (evento && evento !== "whatsapp.message.received" && !status) return c.json({ ignored: evento });
  if (await jaProcessado(c.req.header("x-idempotency-key"))) return c.json({ duplicate: true });
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return c.json({ error: "json inválido" }, 400);
  }
  const evs = status ? ((payload as any)?.batch && Array.isArray((payload as any).data) ? (payload as any).data : [payload]) : eventos(payload);
  queueMicrotask(async () => {
    for (const ev of evs) {
      try {
        if (status) await processarStatus(evento!, ev);
        else await processarEvento(ev);
      } catch (e) {
        console.error("[webhook] erro ao processar evento:", e);
      }
    }
  });
  return c.json({ received: evs.length });
});

function autorizado(c: Context): boolean {
  const token = c.req.query("token") ?? c.req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(token);
  const b = Buffer.from(config.adminToken());
  return a.length === b.length && timingSafeEqual(a, b);
}

app.use("/admin/*", async (c, next) => {
  if (!autorizado(c)) return c.json({ error: "não autorizado" }, 401);
  await next();
});

app.get("/admin/relatorio", async (c) => {
  const esc = Number(c.req.query("escritorio") ?? 1);
  const comp = c.req.query("competencia") ?? competenciaAtual();
  return c.html(await relatorioHtml(esc, comp, c.req.query("token") ?? ""));
});

app.get("/admin/relatorio.json", async (c) => {
  const d = await dadosRelatorio(Number(c.req.query("escritorio") ?? 1), c.req.query("competencia") ?? competenciaAtual());
  return c.json({ ...d, linhas: d.linhas.map((l) => ({ ...l, empresa: { id: l.empresa.id, razao_social: l.empresa.razao_social } })) });
});

app.get("/admin/export/:empresa/:arquivo", async (c) => {
  const comp = c.req.param("arquivo").replace(/\.zip$/, "");
  if (!/^\d{4}-\d{2}$/.test(comp)) return c.json({ error: "competência inválida" }, 400);
  const zip = await exportarZip(Number(c.req.param("empresa")), comp);
  if (!zip) return c.json({ error: "sem documentos" }, 404);
  return new Response(new Uint8Array(zip), {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="documentos_${c.req.param("empresa")}_${comp}.zip"` },
  });
});

app.post("/admin/escritorios", async (c) => {
  const b = await c.req.json<{ nome: string; email_contador?: string; whatsapp_contador?: string }>();
  if (!b?.nome) return c.json({ error: "nome obrigatório" }, 400);
  const rows = await q(`INSERT INTO escritorios (nome, email_contador, whatsapp_contador) VALUES ($1,$2,$3) RETURNING *`, [b.nome, b.email_contador ?? null, b.whatsapp_contador ?? null]);
  return c.json(rows[0], 201);
});

app.post("/admin/empresas", async (c) => {
  const b = await c.req.json<{ escritorio_id?: number; razao_social: string; cnpj?: string; whatsapp: string; regime?: string; contato_nome?: string; checklist?: string[] }>();
  const wa = String(b?.whatsapp ?? "").replace(/\D/g, "");
  if (!b?.razao_social || !wa) return c.json({ error: "razao_social e whatsapp obrigatórios" }, 400);
  const rows = await q(
    `INSERT INTO empresas (escritorio_id, razao_social, cnpj, whatsapp, regime, contato_nome, checklist, demo)
     VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::jsonb,'["nfe_saida","nfe_entrada","extrato","folha"]'),false)
     ON CONFLICT (whatsapp) DO UPDATE SET escritorio_id=EXCLUDED.escritorio_id, razao_social=EXCLUDED.razao_social, cnpj=EXCLUDED.cnpj,
       regime=EXCLUDED.regime, contato_nome=EXCLUDED.contato_nome, checklist=EXCLUDED.checklist, demo=false RETURNING *`,
    [b.escritorio_id ?? 1, b.razao_social, b.cnpj?.replace(/\D/g, "") ?? null, wa, b.regime ?? "simples", b.contato_nome ?? null, b.checklist ? JSON.stringify(b.checklist) : null],
  );
  return c.json(rows[0], 201);
});

// Carga manual de un documento (el contador o pruebas): cuerpo crudo, ?filename=&mime=
app.post("/admin/empresas/:id/documentos", async (c) => {
  const empresa = (await q<Empresa>(`SELECT * FROM empresas WHERE id = $1`, [Number(c.req.param("id"))]))[0];
  if (!empresa) return c.json({ error: "empresa não encontrada" }, 404);
  const bytes = Buffer.from(await c.req.arrayBuffer());
  if (!bytes.length) return c.json({ error: "arquivo vazio" }, 400);
  const r = await registrarDocumento(empresa, {
    bytes,
    filename: c.req.query("filename") ?? "",
    mime: c.req.query("mime") ?? c.req.header("content-type") ?? "application/octet-stream",
  });
  return c.json({ novo: r.novo, classificacao: { ...r.classificacao }, mensagem_cliente: r.texto }, r.novo ? 201 : 200);
});

app.get("/admin/conversa/:wa", async (c) => {
  const rows = await q(
    `SELECT direcao, tipo, texto, status, created_at FROM mensagens WHERE wa_contato = $1 ORDER BY created_at DESC, id DESC LIMIT 100`,
    [c.req.param("wa").replace(/\D/g, "")],
  );
  return c.json(rows.reverse());
});

app.get("/admin/painel-link", async (c) => {
  const e = (await q<{ painel_token: string }>(`SELECT painel_token FROM escritorios WHERE id = $1`, [Number(c.req.query("escritorio") ?? 1)]))[0];
  return e ? c.json({ url: `${config.publicUrl}/painel?t=${e.painel_token}` }) : c.json({ error: "não encontrado" }, 404);
});

app.patch("/admin/escritorios/:id", async (c) => {
  const b = await c.req.json<{ prazo_documentos?: number; nome?: string; whatsapp_contador?: string }>();
  const rows = await q(
    `UPDATE escritorios SET prazo_documentos = COALESCE($1, prazo_documentos), nome = COALESCE($2, nome), whatsapp_contador = COALESCE($3, whatsapp_contador) WHERE id = $4 RETURNING id, nome, prazo_documentos`,
    [b.prazo_documentos ?? null, b.nome ?? null, b.whatsapp_contador ?? null, Number(c.req.param("id"))],
  );
  return rows.length ? c.json(rows[0]) : c.json({ error: "não encontrado" }, 404);
});

// ?forcar=1 ignora el horario comercial; ?agora=ISO simula la fecha (pruebas)
app.post("/admin/lembretes/rodar", async (c) => {
  const agora = c.req.query("agora") ? new Date(String(c.req.query("agora"))) : undefined;
  if (agora && Number.isNaN(agora.getTime())) return c.json({ error: "agora inválido" }, 400);
  return c.json(await rodarLembretes({ forcar: c.req.query("forcar") === "1", agora }));
});

app.patch("/admin/derivacoes/:id", async (c) => {
  const b = await c.req.json<{ status: string }>();
  const rows = await q(`UPDATE derivacoes SET status = $1 WHERE id = $2 RETURNING *`, [b.status ?? "resolvida", Number(c.req.param("id"))]);
  return rows.length ? c.json(rows[0]) : c.json({ error: "não encontrado" }, 404);
});

app.route("/", painel);

await migrate();
iniciarScheduler();
serve({ fetch: app.fetch, port: config.port }, (info) => console.log(`Auxiliar Digital backend na porta ${info.port} (modelo ${config.model})`));
