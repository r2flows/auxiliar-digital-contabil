/**
 * Guías de pago (DAS, DARF, FGTS, GPS…): extracción de datos del PDF, emparejamiento
 * con la empresa por CNPJ, envío por WhatsApp y cambio de estado.
 */
import { createHash, randomBytes } from "node:crypto";
import { q } from "./db.js";
import { config } from "./config.js";
import { textoDoPdf } from "./classify.js";
import { enviarDocumento, type ResultadoEnvio } from "./envio.js";
import type { Empresa } from "./store.js";

export interface DadosGuia {
  tipo: "DAS" | "DAS-MEI" | "DARF" | "FGTS" | "GPS" | "DAE" | "GUIA";
  cnpj: string | null;
  valor: number | null;
  vencimento: string | null; // YYYY-MM-DD
  competencia: string | null; // YYYY-MM
}

const MESES: Record<string, number> = { janeiro: 1, fevereiro: 2, marco: 3, março: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };

const dinheiro = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));
const iso = (d: string) => {
  const [dd, mm, yyyy] = d.split("/");
  return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
};

/** Extrae tipo, CNPJ, valor, vencimiento y competência del texto de una guía. */
export function extrairGuia(texto: string): DadosGuia {
  const t = texto.replace(/\s+/g, " ");
  const low = t.toLowerCase();

  let tipo: DadosGuia["tipo"] = "GUIA";
  if (/simples nacional/.test(low) && /\bmei\b|microempreendedor/.test(low)) tipo = "DAS-MEI";
  else if (/documento de arrecada[cç][aã]o do simples|\bdas\b|pgdas/.test(low)) tipo = "DAS";
  else if (/receitas federais|\bdarf\b/.test(low)) tipo = "DARF";
  else if (/fgts/.test(low)) tipo = "FGTS";
  else if (/previd[eê]ncia social|\bgps\b/.test(low)) tipo = "GPS";
  else if (/\bdae\b|esocial/.test(low)) tipo = "DAE";

  const cnpjM = t.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/) ?? t.match(/CNPJ[^\d]{0,15}(\d{14})/i);
  const cnpj = cnpjM ? (cnpjM[1] ?? cnpjM[0]).replace(/\D/g, "") : null;

  // Vencimiento: fecha cerca de "vencimento" / "pagar ... até"
  const datas = [...t.matchAll(/\b(\d{2}\/\d{2}\/\d{4})\b/g)];
  let vencimento: string | null = null;
  const ctxVenc = t.match(/(?:vencimento|pagar(?: este documento)? at[eé]|data limite|pag[aá]vel at[eé])[^\d]{0,40}(\d{2}\/\d{2}\/\d{4})/i);
  if (ctxVenc) vencimento = iso(ctxVenc[1]);
  else if (datas.length) vencimento = iso(datas.map((d) => d[1]).sort((a, b) => iso(b).localeCompare(iso(a)))[0]);

  // Valor: cerca de "valor total" / "total a pagar"; si no, el mayor valor monetario
  let valor: number | null = null;
  const ctxValor = t.match(/(?:valor total(?: do documento)?|total a (?:pagar|recolher)|valor do documento|valor a pagar)[^\d]{0,30}(\d{1,3}(?:\.\d{3})*,\d{2})/i);
  if (ctxValor) valor = dinheiro(ctxValor[1]);
  else {
    const vals = [...t.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/g)].map((m) => dinheiro(m[1]));
    if (vals.length) valor = Math.max(...vals);
  }

  // Competência / período de apuração
  let competencia: string | null = null;
  // 1) "Novembro/2026" o "novembro de 2026" en cualquier parte (layout tabular del DAS)
  const porNome = t.match(/\b(janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s*(?:\/|de)\s*(\d{4})\b/i);
  if (porNome) {
    const m = MESES[porNome[1].toLowerCase().replace("ç", "c")] ?? MESES[porNome[1].toLowerCase()];
    if (m) competencia = `${porNome[2]}-${String(m).padStart(2, "0")}`;
  }
  // 2) Cerca de "período de apuração" / "competência": dd/mm/aaaa o mm/aaaa
  if (!competencia) {
    const pa = t.match(/(?:per[ií]odo de apura[cç][aã]o|compet[eê]ncia)[^\d]{0,60}(?:\d{2}\/)?(\d{2})\/(\d{4})/i);
    if (pa) competencia = `${pa[2]}-${pa[1]}`;
  }
  return { tipo, cnpj, valor, vencimento, competencia };
}

export function rotuloGuia(g: { tipo: string; valor: number | string | null; vencimento: string | Date | null }): string {
  const v = g.valor !== null && g.valor !== undefined ? `R$ ${Number(g.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "valor a confirmar";
  return `${g.tipo} de ${v}${g.vencimento ? `, vence em ${formatarData(g.vencimento)}` : ""}`;
}

export function formatarData(d: string | Date): string {
  const s = typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
  const [y, m, dd] = s.split("-");
  return `${dd}/${m}/${y}`;
}

/** Guarda una guía subida por el contador y la empareja por CNPJ. No la envía. */
export async function cadastrarGuia(escritorioId: number, bytes: Buffer, filename: string): Promise<{ id: number; dados: DadosGuia; empresaId: number | null; duplicada: boolean }> {
  const texto = await textoDoPdf(bytes).catch(() => "");
  const dados = extrairGuia(texto);
  const sha = createHash("sha256").update(bytes).digest("hex");
  const emp = dados.cnpj
    ? (await q<{ id: number }>(`SELECT id FROM empresas WHERE escritorio_id = $1 AND cnpj = $2`, [escritorioId, dados.cnpj]))[0]
    : undefined;
  const status = emp && dados.valor !== null && dados.vencimento ? "pronta" : "pendente_revisao";
  const ins = await q<{ id: string }>(
    `INSERT INTO guias (escritorio_id, empresa_id, tipo, cnpj, competencia, valor, vencimento, filename, conteudo, sha256, status, link_token)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (escritorio_id, sha256) DO NOTHING RETURNING id`,
    [escritorioId, emp?.id ?? null, dados.tipo, dados.cnpj, dados.competencia, dados.valor, dados.vencimento, filename || null, bytes, sha, status, randomBytes(18).toString("hex")],
  );
  if (!ins.length) {
    const ex = (await q<{ id: string; empresa_id: number | null }>(`SELECT id, empresa_id FROM guias WHERE escritorio_id = $1 AND sha256 = $2`, [escritorioId, sha]))[0];
    return { id: Number(ex.id), dados, empresaId: ex.empresa_id, duplicada: true };
  }
  return { id: Number(ins[0].id), dados, empresaId: emp?.id ?? null, duplicada: false };
}

export function urlPublicaGuia(token: string): string {
  return `${config.publicUrl}/g/${token}`;
}

/** Envía una guía lista a su empresa por WhatsApp y actualiza el estado. */
export async function enviarGuia(guiaId: number): Promise<ResultadoEnvio & { status: string }> {
  const g = (await q<any>(`SELECT g.*, e.whatsapp, e.contato_nome, e.razao_social FROM guias g JOIN empresas e ON e.id = g.empresa_id WHERE g.id = $1`, [guiaId]))[0];
  if (!g) return { ok: false, status: "erro", motivo: "guia sem empresa associada" };
  const nome = `${g.tipo}_${g.competencia ?? ""}_${g.razao_social}`.replace(/[^\w\-]+/g, "_").slice(0, 60) + ".pdf";
  const legenda = `Olá${g.contato_nome ? `, ${g.contato_nome}` : ""}! Segue a guia ${rotuloGuia(g)}. Depois de pagar, me mande o comprovante por aqui. 🙂`;
  const r = await enviarDocumento(
    { id: g.empresa_id, escritorio_id: g.escritorio_id, whatsapp: g.whatsapp } as Empresa,
    { url: urlPublicaGuia(g.link_token), filename: nome, legenda, template: { nome: config.templates.guia, params: [g.tipo, g.valor !== null ? Number(g.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "-", g.vencimento ? formatarData(g.vencimento) : "-"] } },
  );
  const status = r.ok ? "enviada" : "falha";
  await q(`UPDATE guias SET status = $1, wa_message_id = $2, enviada_em = CASE WHEN $3 THEN now() ELSE enviada_em END, motivo_falha = $4 WHERE id = $5`, [status, r.id ?? null, r.ok, r.ok ? null : r.motivo ?? "falha no envio", guiaId]);
  return { ...r, status };
}

/** Actualiza el estado de una guía a partir de un evento de estado de WhatsApp. */
export async function atualizarStatusPorMensagem(waMessageId: string, evento: "delivered" | "read" | "failed"): Promise<void> {
  if (evento === "delivered") await q(`UPDATE guias SET status = 'entregue' WHERE wa_message_id = $1 AND status = 'enviada'`, [waMessageId]);
  if (evento === "read") await q(`UPDATE guias SET status = 'lida', lida_em = now() WHERE wa_message_id = $1 AND status IN ('enviada','entregue')`, [waMessageId]);
  if (evento === "failed") await q(`UPDATE guias SET status = 'falha', motivo_falha = 'WhatsApp reportou falha na entrega' WHERE wa_message_id = $1 AND status <> 'paga'`, [waMessageId]);
  await q(`UPDATE mensagens SET status = $1 WHERE wa_message_id = $2`, [evento, waMessageId]);
}

/** Marca como pagada la guía abierta más antigua de la empresa y la vincula al comprobante. */
export async function registrarComprovante(empresaId: number, documentoId: number): Promise<any | null> {
  const rows = await q<any>(
    `UPDATE guias SET status = 'paga', paga_em = now(), comprovante_doc_id = $2
     WHERE id = (SELECT id FROM guias WHERE empresa_id = $1 AND status IN ('enviada','entregue','lida','falha') ORDER BY vencimento NULLS LAST, id LIMIT 1)
     RETURNING tipo, valor, vencimento`,
    [empresaId, documentoId],
  );
  return rows[0] ?? null;
}

export async function guiasAbertas(empresaId: number): Promise<any[]> {
  return q(`SELECT tipo, valor, vencimento, status FROM guias WHERE empresa_id = $1 AND status IN ('enviada','entregue','lida','falha') ORDER BY vencimento NULLS LAST`, [empresaId]);
}
