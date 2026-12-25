import { q } from "./db.js";
import { config } from "./config.js";
import { competenciaAtual, ROTULO_TIPO, rotuloCompetencia } from "./competencia.js";

export interface Empresa {
  id: number;
  escritorio_id: number;
  razao_social: string;
  cnpj: string | null;
  regime: string;
  contato_nome: string | null;
  whatsapp: string;
  checklist: string[];
  demo: boolean;
}

export async function empresaPorWhatsapp(wa: string): Promise<Empresa | null> {
  const rows = await q<Empresa>(`SELECT * FROM empresas WHERE whatsapp = $1`, [wa]);
  return rows[0] ?? null;
}

export async function obterOuCriarEmpresa(wa: string, contato?: string): Promise<Empresa | null> {
  const e = await empresaPorWhatsapp(wa);
  if (e || !config.autoRegister) return e;
  const rows = await q<Empresa>(
    `INSERT INTO empresas (escritorio_id, razao_social, contato_nome, whatsapp, demo)
     VALUES (1, $1, $2, $3, true) ON CONFLICT (whatsapp) DO UPDATE SET contato_nome = EXCLUDED.contato_nome RETURNING *`,
    [`Empresa demo de ${contato || wa}`, contato ?? null, wa],
  );
  return rows[0];
}

export interface Pendencias {
  competencia: string;
  recebidos: { tipo: string; rotulo: string; quantidade: number }[];
  faltando: { tipo: string; rotulo: string }[];
}

export async function pendencias(empresa: Empresa, competencia = competenciaAtual()): Promise<Pendencias> {
  const rows = await q<{ tipo: string; n: string }>(
    `SELECT tipo, COUNT(*) n FROM documentos WHERE empresa_id = $1 AND competencia = $2 GROUP BY tipo`,
    [empresa.id, competencia],
  );
  const recebidos = rows.map((r) => ({ tipo: r.tipo, rotulo: ROTULO_TIPO[r.tipo] ?? r.tipo, quantidade: Number(r.n) }));
  const tem = new Set(rows.map((r) => r.tipo));
  // NFS-e cuenta como "notas de saída" para el checklist
  if (tem.has("nfse")) tem.add("nfe_saida");
  const faltando = empresa.checklist.filter((t) => !tem.has(t)).map((t) => ({ tipo: t, rotulo: ROTULO_TIPO[t] ?? t }));
  return { competencia, recebidos, faltando };
}

export function textoPendencias(p: Pendencias): string {
  const mes = rotuloCompetencia(p.competencia);
  if (p.faltando.length === 0) return `Todos os documentos de ${mes} foram recebidos. ✅`;
  return `Para fechar ${mes} ainda faltam:\n${p.faltando.map((f) => `• ${f.rotulo}`).join("\n")}`;
}

export async function registrarMensagem(m: {
  empresaId: number | null;
  wa: string;
  direcao: "in" | "out";
  tipo: string;
  texto: string | null;
  waMessageId?: string | null;
}): Promise<boolean> {
  const rows = await q(
    `INSERT INTO mensagens (empresa_id, wa_contato, direcao, tipo, texto, wa_message_id)
     VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (wa_message_id) DO NOTHING RETURNING id`,
    [m.empresaId, m.wa, m.direcao, m.tipo, m.texto, m.waMessageId ?? null],
  );
  return rows.length > 0;
}

export async function historico(wa: string, limite = 12): Promise<{ direcao: "in" | "out"; texto: string }[]> {
  const rows = await q<{ direcao: "in" | "out"; texto: string | null; tipo: string }>(
    `SELECT direcao, texto, tipo FROM mensagens WHERE wa_contato = $1 ORDER BY created_at DESC, id DESC LIMIT $2`,
    [wa, limite],
  );
  return rows
    .reverse()
    .map((r) => ({ direcao: r.direcao, texto: r.texto ?? `[${r.tipo}]` }));
}

export async function criarDerivacao(d: { empresaId: number | null; wa: string; motivo: string; pergunta: string }): Promise<number> {
  const rows = await q<{ id: string }>(
    `INSERT INTO derivacoes (empresa_id, wa_contato, motivo, pergunta) VALUES ($1,$2,$3,$4) RETURNING id`,
    [d.empresaId, d.wa, d.motivo, d.pergunta],
  );
  return Number(rows[0].id);
}

export async function custoMesUsd(escritorioId: number): Promise<number> {
  const rows = await q<{ total: string | null }>(
    `SELECT SUM(custo_usd) total FROM uso WHERE escritorio_id = $1 AND created_at >= date_trunc('month', now())`,
    [escritorioId],
  );
  return Number(rows[0]?.total ?? 0);
}
