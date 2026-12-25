/** Panel del contador (HTML renderizado en el servidor, acceso por token del escritório). */
import { Hono, type Context } from "hono";
import { q } from "./db.js";
import { config } from "./config.js";
import { competenciaAtual, rotuloCompetencia } from "./competencia.js";
import { dadosRelatorio } from "./report.js";
import { cadastrarGuia, enviarGuia, formatarData } from "./guias.js";
import { enviarAviso } from "./envio.js";
import { rodarLembretes } from "./scheduler.js";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const brl = (v: unknown) => (v === null || v === undefined ? "—" : `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);
const dataHora = (d: Date | string) => new Date(d).toLocaleString("pt-BR", { timeZone: config.timezone, dateStyle: "short", timeStyle: "short" });

const STATUS_GUIA: Record<string, string> = {
  pendente_revisao: "Revisar", pronta: "Pronta", enviada: "Enviada", entregue: "Entregue", lida: "Lida", paga: "Paga", falha: "Falha",
};

interface Escritorio {
  id: number;
  nome: string;
  painel_token: string;
  prazo_documentos: number;
}

async function escritorioDoToken(c: Context): Promise<Escritorio | null> {
  const t = c.req.query("t") ?? "";
  if (!t) return null;
  return (await q<Escritorio>(`SELECT id, nome, painel_token, prazo_documentos FROM escritorios WHERE painel_token = $1`, [t]))[0] ?? null;
}

function layout(titulo: string, corpo: string): string {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title>
<style>
:root{--bg:#f7f8f6;--card:#fff;--ink:#14201b;--muted:#5b6b64;--line:#e2e7e4;--ok:#0f7a55;--warn:#8a5a00;--bad:#b4412f;--soft:#e5f3ec}
@media (prefers-color-scheme:dark){:root{--bg:#0e1512;--card:#151f1b;--ink:#e8efeb;--muted:#9db0a7;--line:#24332d;--ok:#2fb07f;--warn:#f2b134;--bad:#e07a66;--soft:#173328}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:1150px;margin:0 auto;padding:24px 16px 60px}h1{margin:0 0 4px;font-size:24px}h2{margin:32px 0 10px;font-size:18px}
p.m,small{color:var(--muted)}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}.card b{display:block;font-size:22px}
.wrap{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:12px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:9px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{font-size:12px;text-transform:uppercase;color:var(--muted)}a{color:var(--ok)}
.tag{padding:2px 8px;border-radius:99px;font-size:12px;font-weight:600;border:1px solid;white-space:nowrap}
.urgente,.falha,.pendente_revisao{color:var(--bad)}.revisar,.pronta,.enviada,.entregue{color:var(--warn)}.tranquilo,.lida,.paga{color:var(--ok)}
form.inline{display:inline}input,select,textarea,button{font:inherit;color:inherit}input,select,textarea{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px 8px}
button{background:var(--ok);color:#fff;border:0;border-radius:8px;padding:7px 12px;cursor:pointer}button.sec{background:transparent;color:var(--ink);border:1px solid var(--line)}
.flash{background:var(--soft);border-radius:10px;padding:10px 14px;margin:12px 0}.up{background:var(--card);border:1px dashed var(--line);border-radius:12px;padding:16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.msg{max-width:75%;padding:8px 12px;border-radius:12px;margin:6px 0;white-space:pre-wrap}.in{background:var(--card);border:1px solid var(--line)}.out{background:var(--soft);margin-left:auto}
</style></head><body><main>${corpo}</main></body></html>`;
}

export const painel = new Hono();

// PDF público de la guía (enlace enviado por WhatsApp; token aleatorio de 144 bits)
painel.get("/g/:token", async (c) => {
  const g = (await q<{ conteudo: Buffer; filename: string | null; tipo: string }>(`SELECT conteudo, filename, tipo FROM guias WHERE link_token = $1`, [c.req.param("token")]))[0];
  if (!g) return c.text("Guia não encontrada", 404);
  return new Response(new Uint8Array(g.conteudo), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${(g.filename ?? `${g.tipo}.pdf`).replace(/"/g, "")}"`, "Cache-Control": "private, no-store" },
  });
});

painel.use("/painel/*", async (c, next) => {
  const e = await escritorioDoToken(c);
  if (!e) return c.text("Acesso negado: link do painel inválido.", 401);
  c.set("escritorio" as never, e as never);
  await next();
});
painel.use("/painel", async (c, next) => {
  const e = await escritorioDoToken(c);
  if (!e) return c.text("Acesso negado: link do painel inválido.", 401);
  c.set("escritorio" as never, e as never);
  await next();
});

const esc_ = (c: Context) => c.get("escritorio" as never) as unknown as Escritorio;
const voltar = (c: Context, msg: string, ancora = "") => c.redirect(`/painel?t=${esc_(c).painel_token}&msg=${encodeURIComponent(msg)}${ancora}`, 303);

painel.get("/painel", async (c) => {
  const e = esc_(c);
  const t = e.painel_token;
  const comp = c.req.query("competencia") ?? competenciaAtual();
  const d = await dadosRelatorio(e.id, comp);
  const empresas = await q<{ id: number; razao_social: string }>(`SELECT id, razao_social FROM empresas WHERE escritorio_id = $1 ORDER BY razao_social`, [e.id]);
  const guias = await q<any>(
    `SELECT g.id, g.tipo, g.cnpj, g.valor, g.vencimento::text vencimento, g.status, g.motivo_falha, g.filename, g.link_token, g.enviada_em, g.lida_em, g.paga_em, emp.razao_social
     FROM guias g LEFT JOIN empresas emp ON emp.id = g.empresa_id WHERE g.escritorio_id = $1 ORDER BY (g.status='pendente_revisao') DESC, g.vencimento NULLS LAST, g.id DESC LIMIT 200`,
    [e.id],
  );
  const lembretes = await q<any>(
    `SELECT l.tipo, l.referencia, l.etapa, l.resultado, l.created_at, emp.razao_social FROM lembretes l JOIN empresas emp ON emp.id = l.empresa_id
     WHERE emp.escritorio_id = $1 ORDER BY l.created_at DESC LIMIT 30`,
    [e.id],
  );
  const statsGuias = guias.reduce((acc: Record<string, number>, g: any) => ((acc[g.status] = (acc[g.status] ?? 0) + 1), acc), {});
  const custoUsd = d.uso.reduce((s, u) => s + Number(u.custo), 0);
  const optsEmp = empresas.map((x) => `<option value="${x.id}">${esc(x.razao_social)}</option>`).join("");
  const flash = c.req.query("msg") ? `<div class="flash">${esc(c.req.query("msg"))}</div>` : "";

  const linhasEmp = d.linhas
    .map(
      (l) => `<tr><td><strong>${esc(l.empresa.razao_social)}</strong><br><small>${esc(l.empresa.cnpj ?? "CNPJ não informado")}</small></td>
      <td>${l.recebidos} recebido(s)${l.faltando.length ? `<br><small>Falta: ${esc(l.faltando.join(", "))}</small>` : ""}</td>
      <td>${l.notas.ok} ok · ${l.notas.alerta} alerta · ${l.notas.erro} erro${l.problemas
        .map((p) => `<details><summary>${esc(p.arquivo)}</summary><ul>${p.issues.map((i) => `<li>${i.item ? `item ${i.item} · ` : ""}${esc(i.campo)}: ${esc(i.msg)}</li>`).join("")}</ul></details>`)
        .join("")}</td>
      <td>${l.derivacoesAbertas}</td><td><span class="tag ${l.prioridade}">${{ urgente: "Urgente", revisar: "Revisar", tranquilo: "Tranquilo" }[l.prioridade]}</span></td>
      <td><a href="/painel/conversa/${l.empresa.id}?t=${t}">Conversa</a> · <a href="/admin/export/${l.empresa.id}/${comp}.zip?token=${encodeURIComponent(config.adminToken())}">ZIP</a></td></tr>`,
    )
    .join("");

  const linhasGuias = guias
    .map((g: any) => {
      const acao =
        g.status === "pendente_revisao"
          ? `<form class="inline" method="post" action="/painel/guias/${g.id}/associar?t=${t}">
               <select name="empresa_id" required><option value="">Empresa…</option>${optsEmp}</select>
               <input name="valor" placeholder="Valor" size="7" value="${g.valor ?? ""}"><input name="vencimento" type="date" value="${g.vencimento ?? ""}">
               <button>Salvar</button></form>`
          : g.status === "pronta" || g.status === "falha"
            ? `<form class="inline" method="post" action="/painel/guias/${g.id}/enviar?t=${t}"><button>${g.status === "falha" ? "Reenviar" : "Enviar"}</button></form>`
            : "";
      const quando = [g.enviada_em && `enviada ${dataHora(g.enviada_em)}`, g.lida_em && `lida ${dataHora(g.lida_em)}`, g.paga_em && `paga ${dataHora(g.paga_em)}`].filter(Boolean).join(" · ");
      return `<tr><td>${esc(g.razao_social ?? "— sem empresa —")}<br><small>${esc(g.cnpj ?? "CNPJ não lido")}</small></td><td>${esc(g.tipo)}</td><td>${brl(g.valor)}</td>
        <td>${g.vencimento ? formatarData(g.vencimento) : "—"}</td>
        <td><span class="tag ${g.status}">${STATUS_GUIA[g.status] ?? g.status}</span>${g.motivo_falha ? `<br><small>${esc(g.motivo_falha)}</small>` : ""}${quando ? `<br><small>${quando}</small>` : ""}</td>
        <td><a href="/g/${g.link_token}" target="_blank">PDF</a></td><td>${acao}</td></tr>`;
    })
    .join("");

  const linhasDer = d.derivacoes
    .map(
      (x) => `<tr><td>#${x.id}<br><small>${dataHora(x.created_at)}</small></td><td>${esc(x.razao_social ?? x.wa_contato)}</td><td>${esc(x.motivo)}</td><td>${esc(x.pergunta)}</td>
      <td><form method="post" action="/painel/derivacoes/${x.id}/responder?t=${t}"><textarea name="texto" rows="2" cols="28" placeholder="Resposta ao cliente (WhatsApp)"></textarea><br>
      <button>Responder e resolver</button></form>
      <form class="inline" method="post" action="/painel/derivacoes/${x.id}/resolver?t=${t}"><button class="sec">Só resolver</button></form></td></tr>`,
    )
    .join("");

  const linhasLem = lembretes
    .map((l: any) => `<tr><td>${dataHora(l.created_at)}</td><td>${esc(l.razao_social)}</td><td>${l.tipo === "guia" ? `Guia #${esc(l.referencia)}` : `Documentos ${esc(rotuloCompetencia(l.referencia))}`}</td><td>${esc(l.etapa)}</td><td>${esc(l.resultado)}</td></tr>`)
    .join("");

  return c.html(
    layout(
      `Painel · ${e.nome}`,
      `<h1>${esc(e.nome)}</h1><p class="m">Fechamento de ${esc(rotuloCompetencia(comp))} · prazo de documentos: dia ${e.prazo_documentos} · validação CBS/IBS preliminar, sujeita à revisão do contador</p>${flash}
<div class="cards">
<div class="card"><small>Empresas</small><b>${d.linhas.length}</b></div>
<div class="card"><small>Urgentes</small><b>${d.linhas.filter((l) => l.prioridade === "urgente").length}</b></div>
<div class="card"><small>Guias a revisar</small><b>${statsGuias.pendente_revisao ?? 0}</b></div>
<div class="card"><small>Guias lidas / pagas</small><b>${(statsGuias.lida ?? 0) + (statsGuias.paga ?? 0)} / ${statsGuias.paga ?? 0}</b></div>
<div class="card"><small>Encaminhamentos</small><b>${d.derivacoes.length}</b></div>
<div class="card"><small>Custo no mês</small><b>R$ ${(custoUsd * config.usdBrl).toFixed(2)}</b></div>
</div>

<h2 id="guias">Guias</h2>
<form class="up" method="post" enctype="multipart/form-data" action="/painel/guias?t=${t}">
<div><strong>Subir guias em lote (PDF)</strong><br><small>O sistema lê CNPJ, valor e vencimento e associa à empresa. As que não conseguir ler ficam para revisão.</small></div>
<input type="file" name="arquivos" accept="application/pdf" multiple required>
<label><input type="checkbox" name="enviar" value="1" checked> Enviar automaticamente as que forem associadas</label>
<button>Subir</button></form>
<div class="wrap" style="margin-top:12px"><table><thead><tr><th>Empresa</th><th>Tipo</th><th>Valor</th><th>Vencimento</th><th>Status</th><th></th><th>Ação</th></tr></thead><tbody>${linhasGuias || `<tr><td colspan="7">Nenhuma guia ainda.</td></tr>`}</tbody></table></div>

<h2>Empresas</h2>
<div class="wrap"><table><thead><tr><th>Empresa</th><th>Documentos</th><th>Notas (CBS/IBS)</th><th>Encaminh.</th><th>Prioridade</th><th></th></tr></thead><tbody>${linhasEmp || `<tr><td colspan="6">Nenhuma empresa cadastrada.</td></tr>`}</tbody></table></div>

<h2 id="derivacoes">Encaminhamentos abertos</h2>
<div class="wrap"><table><thead><tr><th>#</th><th>Empresa</th><th>Motivo</th><th>Pergunta</th><th>Ação</th></tr></thead><tbody>${linhasDer || `<tr><td colspan="5">Nenhum.</td></tr>`}</tbody></table></div>

<h2>Lembretes automáticos</h2>
<p class="m">Documentos: D-5, D-2 e D+1 do prazo. Guias: D-3 e no dia do vencimento, até chegar o comprovante. Só em dias úteis, das 9h às 18h.
<form class="inline" method="post" action="/painel/lembretes/rodar?t=${t}"><button class="sec">Rodar agora</button></form></p>
<div class="wrap"><table><thead><tr><th>Quando</th><th>Empresa</th><th>Referência</th><th>Etapa</th><th>Resultado</th></tr></thead><tbody>${linhasLem || `<tr><td colspan="5">Nenhum lembrete enviado ainda.</td></tr>`}</tbody></table></div>`,
    ),
  );
});

painel.post("/painel/guias", async (c) => {
  const e = esc_(c);
  const body = await c.req.parseBody({ all: true });
  const arquivos = ([] as unknown[]).concat(body["arquivos"] ?? []).filter((f): f is File => f instanceof File);
  const enviar = body["enviar"] === "1";
  let associadas = 0, revisar = 0, enviadas = 0, falhas = 0, duplicadas = 0;
  for (const f of arquivos) {
    const r = await cadastrarGuia(e.id, Buffer.from(await f.arrayBuffer()), f.name);
    if (r.duplicada) { duplicadas++; continue; }
    const st = (await q<{ status: string }>(`SELECT status FROM guias WHERE id = $1`, [r.id]))[0].status;
    if (st === "pronta") {
      associadas++;
      if (enviar) (await enviarGuia(r.id)).ok ? enviadas++ : falhas++;
    } else revisar++;
  }
  return voltar(c, `${arquivos.length} arquivo(s): ${associadas} associada(s), ${revisar} para revisar, ${enviadas} enviada(s), ${falhas} com falha no envio, ${duplicadas} duplicada(s).`, "#guias");
});

painel.post("/painel/guias/:id/associar", async (c) => {
  const e = esc_(c);
  const b = await c.req.parseBody();
  const empresaId = Number(b["empresa_id"]);
  const valor = String(b["valor"] ?? "").replace(/\./g, "").replace(",", ".");
  const venc = String(b["vencimento"] ?? "") || null;
  const emp = (await q(`SELECT id FROM empresas WHERE id = $1 AND escritorio_id = $2`, [empresaId, e.id]))[0];
  if (!emp) return voltar(c, "Empresa inválida.", "#guias");
  await q(
    `UPDATE guias SET empresa_id = $1, valor = COALESCE(NULLIF($2,'')::numeric, valor), vencimento = COALESCE($3::date, vencimento),
       status = CASE WHEN COALESCE(NULLIF($2,'')::numeric, valor) IS NOT NULL AND COALESCE($3::date, vencimento) IS NOT NULL THEN 'pronta' ELSE 'pendente_revisao' END
     WHERE id = $4 AND escritorio_id = $5`,
    [empresaId, valor, venc, Number(c.req.param("id")), e.id],
  );
  return voltar(c, "Guia atualizada.", "#guias");
});

painel.post("/painel/guias/:id/enviar", async (c) => {
  const e = esc_(c);
  const ok = (await q(`SELECT 1 FROM guias WHERE id = $1 AND escritorio_id = $2 AND empresa_id IS NOT NULL`, [Number(c.req.param("id")), e.id])).length;
  if (!ok) return voltar(c, "Guia não encontrada ou sem empresa.", "#guias");
  const r = await enviarGuia(Number(c.req.param("id")));
  return voltar(c, r.ok ? `Guia enviada (${r.via}).` : `Não foi possível enviar: ${r.motivo}`, "#guias");
});

painel.post("/painel/derivacoes/:id/responder", async (c) => {
  const e = esc_(c);
  const b = await c.req.parseBody();
  const texto = String(b["texto"] ?? "").trim();
  const d = (await q<any>(
    `SELECT d.id, d.wa_contato, emp.id empresa_id, emp.escritorio_id FROM derivacoes d JOIN empresas emp ON emp.id = d.empresa_id WHERE d.id = $1 AND emp.escritorio_id = $2`,
    [Number(c.req.param("id")), e.id],
  ))[0];
  if (!d) return voltar(c, "Encaminhamento não encontrado.", "#derivacoes");
  if (!texto) return voltar(c, "Escreva a resposta antes de enviar.", "#derivacoes");
  const r = await enviarAviso({ id: d.empresa_id, escritorio_id: d.escritorio_id, whatsapp: d.wa_contato }, texto);
  if (r.ok) await q(`UPDATE derivacoes SET status = 'resolvida' WHERE id = $1`, [d.id]);
  return voltar(c, r.ok ? `Resposta enviada e encaminhamento #${d.id} resolvido.` : `Não foi possível enviar: ${r.motivo}`, "#derivacoes");
});

painel.post("/painel/derivacoes/:id/resolver", async (c) => {
  const e = esc_(c);
  await q(`UPDATE derivacoes SET status = 'resolvida' WHERE id = $1 AND empresa_id IN (SELECT id FROM empresas WHERE escritorio_id = $2)`, [Number(c.req.param("id")), e.id]);
  return voltar(c, "Encaminhamento resolvido.", "#derivacoes");
});

painel.post("/painel/lembretes/rodar", async (c) => {
  const r = await rodarLembretes({ forcar: true });
  return voltar(c, `Lembretes: ${r.documentos} de documentos e ${r.guias} de guias enviados; ${r.semJanela} sem janela de 24 h (precisam de template); ${r.falhas} falha(s).`);
});

painel.get("/painel/conversa/:empresa", async (c) => {
  const e = esc_(c);
  const emp = (await q<any>(`SELECT id, razao_social, cnpj, whatsapp FROM empresas WHERE id = $1 AND escritorio_id = $2`, [Number(c.req.param("empresa")), e.id]))[0];
  if (!emp) return c.text("Empresa não encontrada", 404);
  const msgs = await q<any>(`SELECT direcao, tipo, texto, status, created_at FROM mensagens WHERE wa_contato = $1 ORDER BY created_at DESC, id DESC LIMIT 200`, [emp.whatsapp]);
  const corpo = msgs
    .reverse()
    .map((m: any) => `<div class="msg ${m.direcao}">${esc(m.texto ?? `[${m.tipo}]`)}<br><small>${dataHora(m.created_at)}${m.tipo.endsWith("nao_enviado") ? " · não enviada" : m.status ? ` · ${esc(m.status)}` : ""}</small></div>`)
    .join("");
  return c.html(layout(`Conversa · ${emp.razao_social}`, `<p><a href="/painel?t=${e.painel_token}">← Painel</a></p><h1>${esc(emp.razao_social)}</h1><p class="m">${esc(emp.cnpj ?? "")} · WhatsApp ${esc(emp.whatsapp)}</p>${corpo || "<p>Sem mensagens.</p>"}`));
});
