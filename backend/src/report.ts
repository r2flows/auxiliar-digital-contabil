import JSZip from "jszip";
import { q } from "./db.js";
import { config } from "./config.js";
import { competenciaAtual, ROTULO_TIPO, rotuloCompetencia } from "./competencia.js";
import { pendencias, type Empresa } from "./store.js";
import type { ResultadoNFe } from "./validator.js";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export interface LinhaRelatorio {
  empresa: Empresa;
  recebidos: number;
  faltando: string[];
  notas: { ok: number; alerta: number; erro: number };
  problemas: { arquivo: string; issues: ResultadoNFe["issues"] }[];
  derivacoesAbertas: number;
  prioridade: "urgente" | "revisar" | "tranquilo";
}

export async function dadosRelatorio(escritorioId: number, competencia = competenciaAtual()) {
  const empresas = await q<Empresa>(`SELECT * FROM empresas WHERE escritorio_id = $1 ORDER BY razao_social`, [escritorioId]);
  const linhas: LinhaRelatorio[] = [];
  for (const e of empresas) {
    const p = await pendencias(e, competencia);
    const docs = await q<{ filename: string | null; resumo: string | null; validacao: ResultadoNFe | null }>(
      `SELECT filename, resumo, validacao FROM documentos WHERE empresa_id = $1 AND competencia = $2 AND validacao IS NOT NULL`,
      [e.id, competencia],
    );
    const notas = { ok: 0, alerta: 0, erro: 0 };
    const problemas: LinhaRelatorio["problemas"] = [];
    for (const d of docs) {
      const v = d.validacao!;
      notas[v.status]++;
      if (v.status !== "ok") problemas.push({ arquivo: d.filename ?? d.resumo ?? "XML", issues: v.issues.filter((i) => i.nivel !== "info") });
    }
    const der = await q<{ n: string }>(`SELECT COUNT(*) n FROM derivacoes WHERE empresa_id = $1 AND status = 'aberta'`, [e.id]);
    const derivacoesAbertas = Number(der[0].n);
    const prioridade = notas.erro > 0 || p.faltando.length >= 3 ? "urgente" : notas.alerta > 0 || p.faltando.length > 0 || derivacoesAbertas > 0 ? "revisar" : "tranquilo";
    linhas.push({ empresa: e, recebidos: p.recebidos.reduce((s, r) => s + r.quantidade, 0), faltando: p.faltando.map((f) => f.rotulo), notas, problemas, derivacoesAbertas, prioridade });
  }
  const ordem = { urgente: 0, revisar: 1, tranquilo: 2 };
  linhas.sort((a, b) => ordem[a.prioridade] - ordem[b.prioridade]);

  const derivacoes = await q<{ id: string; razao_social: string | null; wa_contato: string; motivo: string; pergunta: string; created_at: Date }>(
    `SELECT d.id, e.razao_social, d.wa_contato, d.motivo, d.pergunta, d.created_at FROM derivacoes d LEFT JOIN empresas e ON e.id = d.empresa_id
     WHERE d.status = 'aberta' AND (e.escritorio_id = $1 OR e.id IS NULL) ORDER BY d.created_at DESC LIMIT 50`,
    [escritorioId],
  );
  const uso = await q<{ tipo: string; n: string; tin: string; tout: string; custo: string }>(
    `SELECT tipo, COUNT(*) n, COALESCE(SUM(tokens_in),0) tin, COALESCE(SUM(tokens_out),0) tout, COALESCE(SUM(custo_usd),0) custo
     FROM uso WHERE escritorio_id = $1 AND created_at >= date_trunc('month', now()) GROUP BY tipo`,
    [escritorioId],
  );
  const escritorio = (await q<{ nome: string }>(`SELECT nome FROM escritorios WHERE id = $1`, [escritorioId]))[0];
  return { escritorio, competencia, linhas, derivacoes, uso };
}

export async function relatorioHtml(escritorioId: number, competencia: string | undefined, token: string): Promise<string> {
  const d = await dadosRelatorio(escritorioId, competencia);
  const custoUsd = d.uso.reduce((s, u) => s + Number(u.custo), 0);
  const tag = (p: string) => `<span class="tag ${p}">${{ urgente: "Urgente", revisar: "Revisar", tranquilo: "Tranquilo" }[p]}</span>`;
  const linhas = d.linhas
    .map(
      (l) => `<tr>
      <td><strong>${esc(l.empresa.razao_social)}</strong><br><small>${esc(l.empresa.cnpj ?? "CNPJ não informado")} · ${esc(l.empresa.whatsapp)}</small></td>
      <td>${l.recebidos} recebido(s)${l.faltando.length ? `<br><small>Falta: ${esc(l.faltando.join(", "))}</small>` : ""}</td>
      <td>${l.notas.ok} ok · ${l.notas.alerta} alerta · ${l.notas.erro} erro${l.problemas
        .map((p) => `<details><summary>${esc(p.arquivo)}</summary><ul>${p.issues.map((i) => `<li><b>${esc(i.nivel)}</b> ${i.item ? `item ${i.item} · ` : ""}${esc(i.campo)}: ${esc(i.msg)}</li>`).join("")}</ul></details>`)
        .join("")}</td>
      <td>${l.derivacoesAbertas}</td>
      <td>${tag(l.prioridade)}</td>
      <td><a href="/admin/export/${l.empresa.id}/${d.competencia}.zip?token=${encodeURIComponent(token)}">ZIP</a></td>
    </tr>`,
    )
    .join("");
  const ders = d.derivacoes
    .map((x) => `<tr><td>#${x.id}</td><td>${esc(x.razao_social ?? x.wa_contato)}</td><td>${esc(x.motivo)}</td><td>${esc(x.pergunta)}</td><td>${new Date(x.created_at).toLocaleString("pt-BR", { timeZone: config.timezone })}</td></tr>`)
    .join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Relatório ${esc(rotuloCompetencia(d.competencia))}</title>
<style>
:root{--bg:#f7f8f6;--card:#fff;--ink:#14201b;--muted:#5b6b64;--line:#e2e7e4;--ok:#0f7a55;--warn:#8a5a00;--bad:#b4412f}
@media (prefers-color-scheme:dark){:root{--bg:#0e1512;--card:#151f1b;--ink:#e8efeb;--muted:#9db0a7;--line:#24332d;--ok:#2fb07f;--warn:#f2b134;--bad:#e07a66}}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px}
h1{margin:0 0 4px;font-size:24px}p.m{color:var(--muted);margin:0 0 20px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:20px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}.card b{display:block;font-size:22px}
.wrap{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:12px;margin-bottom:24px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{font-size:12px;text-transform:uppercase;color:var(--muted)}small{color:var(--muted)}
.tag{padding:2px 8px;border-radius:99px;font-size:12px;font-weight:600;border:1px solid}.urgente{color:var(--bad)}.revisar{color:var(--warn)}.tranquilo{color:var(--ok)}
details{margin-top:4px}summary{cursor:pointer;color:var(--muted)}a{color:var(--ok)}
</style></head><body><main>
<h1>Relatório de fechamento · ${esc(rotuloCompetencia(d.competencia))}</h1>
<p class="m">${esc(d.escritorio?.nome ?? "")} · gerado em ${new Date().toLocaleString("pt-BR", { timeZone: config.timezone })} · validação CBS/IBS preliminar, sujeita à revisão do contador</p>
<div class="cards">
<div class="card"><small>Empresas</small><b>${d.linhas.length}</b></div>
<div class="card"><small>Urgentes</small><b>${d.linhas.filter((l) => l.prioridade === "urgente").length}</b></div>
<div class="card"><small>Encaminhamentos abertos</small><b>${d.derivacoes.length}</b></div>
<div class="card"><small>Custo variável no mês</small><b>R$ ${(custoUsd * config.usdBrl).toFixed(2)}</b><small>US$ ${custoUsd.toFixed(4)}</small></div>
</div>
<div class="wrap"><table><thead><tr><th>Empresa</th><th>Documentos</th><th>Notas (CBS/IBS)</th><th>Encaminh.</th><th>Prioridade</th><th>Exportar</th></tr></thead><tbody>${linhas || `<tr><td colspan="6">Nenhuma empresa cadastrada.</td></tr>`}</tbody></table></div>
<h2>Encaminhamentos abertos</h2>
<div class="wrap"><table><thead><tr><th>#</th><th>Empresa</th><th>Motivo</th><th>Pergunta</th><th>Quando</th></tr></thead><tbody>${ders || `<tr><td colspan="5">Nenhum.</td></tr>`}</tbody></table></div>
</main></body></html>`;
}

export async function exportarZip(empresaId: number, competencia: string): Promise<Buffer | null> {
  const docs = await q<{ id: string; tipo: string; filename: string | null; mime: string | null; conteudo: Buffer }>(
    `SELECT id, tipo, filename, mime, conteudo FROM documentos WHERE empresa_id = $1 AND competencia = $2 ORDER BY tipo, id`,
    [empresaId, competencia],
  );
  if (!docs.length) return null;
  const zip = new JSZip();
  for (const d of docs) {
    const ext = d.filename?.includes(".") ? "" : d.mime?.includes("pdf") ? ".pdf" : d.mime?.includes("xml") ? ".xml" : d.mime?.startsWith("image/") ? `.${d.mime.split("/")[1]}` : "";
    const nome = `${d.tipo}/${d.id}_${(d.filename ?? "documento").replace(/[^\w.\-]+/g, "_")}${ext}`;
    zip.file(nome, d.conteudo);
  }
  return zip.generateAsync({ type: "nodebuffer" });
}

export { ROTULO_TIPO };
