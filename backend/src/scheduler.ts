/**
 * Recordatorios escalonados:
 * - Documentos del mes: D-5, D-2 y D+1 respecto del plazo del escritório (día N del mes).
 * - Guías enviadas y no pagadas: D-3 y D0 respecto del vencimiento.
 * Solo en horario hábil (lun–vie, 9–18 h en la zona del escritório). Cada etapa se envía una vez.
 */
import { q } from "./db.js";
import { config } from "./config.js";
import { competenciaAtual, rotuloCompetencia } from "./competencia.js";
import { pendencias, type Empresa } from "./store.js";
import { enviarAviso } from "./envio.js";
import { formatarData, rotuloGuia } from "./guias.js";

export interface Agora {
  data: string; // YYYY-MM-DD local
  diaSemana: number; // 0=domingo
  hora: number;
}

export function agoraLocal(d = new Date()): Agora {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  const dias = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return { data: `${p.year}-${p.month}-${p.day}`, diaSemana: dias.indexOf(p.weekday), hora: Number(p.hour) };
}

export function horarioComercial(a: Agora): boolean {
  return a.diaSemana >= 1 && a.diaSemana <= 5 && a.hora >= 9 && a.hora < 18;
}

const somaDias = (data: string, n: number) => {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Etapa vigente (la más reciente ya alcanzada) dentro de la ventana; null si no corresponde ninguna. */
export function etapaVigente(hoje: string, referencia: string, etapas: { nome: string; offset: number }[], limiteDias: number): string | null {
  if (hoje > somaDias(referencia, limiteDias)) return null;
  let atual: string | null = null;
  for (const e of [...etapas].sort((a, b) => a.offset - b.offset)) if (hoje >= somaDias(referencia, e.offset)) atual = e.nome;
  return atual;
}

export const ETAPAS_DOCUMENTOS = [
  { nome: "D-5", offset: -5 },
  { nome: "D-2", offset: -2 },
  { nome: "D+1", offset: 1 },
];
export const ETAPAS_GUIA = [
  { nome: "D-3", offset: -3 },
  { nome: "D0", offset: 0 },
];

/** Fecha del plazo de documentos para la competência en cierre: día N del mes actual. */
export function prazoDocumentos(hoje: string, dia: number): string {
  return `${hoje.slice(0, 7)}-${String(Math.min(dia, 28)).padStart(2, "0")}`;
}

async function jaEnviado(empresaId: number, tipo: string, referencia: string, etapa: string): Promise<boolean> {
  return (await q(`SELECT 1 FROM lembretes WHERE empresa_id = $1 AND tipo = $2 AND referencia = $3 AND etapa = $4`, [empresaId, tipo, referencia, etapa])).length > 0;
}

async function registrar(empresaId: number, tipo: string, referencia: string, etapa: string, resultado: string): Promise<void> {
  await q(`INSERT INTO lembretes (empresa_id, tipo, referencia, etapa, resultado) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [empresaId, tipo, referencia, etapa, resultado]);
}

export interface ResumoRodada {
  documentos: number;
  guias: number;
  semJanela: number;
  falhas: number;
}

export async function rodarLembretes(opts: { forcar?: boolean; agora?: Date } = {}): Promise<ResumoRodada & { ignorado?: string }> {
  const a = agoraLocal(opts.agora);
  const r: ResumoRodada = { documentos: 0, guias: 0, semJanela: 0, falhas: 0 };
  if (!opts.forcar && !horarioComercial(a)) return { ...r, ignorado: "fora do horário comercial" };
  const conta = (res: { ok: boolean; motivo?: string }) => {
    if (res.ok) return "enviado";
    if (res.motivo?.includes("janela")) {
      r.semJanela++;
      return "sem_janela";
    }
    r.falhas++;
    return `falha: ${res.motivo ?? ""}`.slice(0, 200);
  };

  // 1) Documentos do mês
  const comp = competenciaAtual(opts.agora);
  const empresas = await q<Empresa & { prazo_documentos: number }>(
    `SELECT e.*, es.prazo_documentos FROM empresas e JOIN escritorios es ON es.id = e.escritorio_id`,
  );
  for (const e of empresas) {
    const prazo = prazoDocumentos(a.data, e.prazo_documentos);
    const etapa = etapaVigente(a.data, prazo, ETAPAS_DOCUMENTOS, 3);
    if (!etapa || (await jaEnviado(e.id, "documentos", comp, etapa))) continue;
    const p = await pendencias(e, comp);
    if (p.faltando.length === 0) continue;
    const lista = p.faltando.map((f) => `• ${f.rotulo}`).join("\n");
    const quando = etapa === "D+1" ? `O prazo era dia ${formatarData(prazo)}.` : `O prazo é dia ${formatarData(prazo)}.`;
    const texto = `Olá${e.contato_nome ? `, ${e.contato_nome}` : ""}! Lembrete do escritório: para fechar ${rotuloCompetencia(comp)} ainda faltam:\n${lista}\n${quando} É só mandar os arquivos aqui mesmo. 🙂`;
    const res = await enviarAviso(e, texto, {
      nome: config.templates.lembreteDocumentos,
      params: [e.contato_nome ?? "cliente", rotuloCompetencia(comp), p.faltando.map((f) => f.rotulo).join(", "), formatarData(prazo)],
    });
    await registrar(e.id, "documentos", comp, etapa, conta(res));
    if (res.ok) r.documentos++;
  }

  // 2) Guias enviadas e não pagas
  const guias = await q<any>(
    `SELECT g.id, g.tipo, g.valor, g.vencimento::text vencimento, e.id empresa_id, e.escritorio_id, e.whatsapp, e.contato_nome
     FROM guias g JOIN empresas e ON e.id = g.empresa_id
     WHERE g.status IN ('enviada','entregue','lida') AND g.vencimento IS NOT NULL`,
  );
  for (const g of guias) {
    const etapa = etapaVigente(a.data, g.vencimento, ETAPAS_GUIA, 1);
    if (!etapa || (await jaEnviado(g.empresa_id, "guia", String(g.id), etapa))) continue;
    const hojeVence = etapa === "D0";
    const texto = `Lembrete: a guia ${rotuloGuia(g)}${hojeVence ? " — vence hoje" : ""}. Se já pagou, me mande o comprovante por aqui para eu registrar. 🙂`;
    const res = await enviarAviso({ id: g.empresa_id, escritorio_id: g.escritorio_id, whatsapp: g.whatsapp }, texto, {
      nome: config.templates.lembreteGuia,
      params: [g.tipo, g.valor !== null ? Number(g.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "-", formatarData(g.vencimento)],
    });
    await registrar(g.empresa_id, "guia", String(g.id), etapa, conta(res));
    if (res.ok) r.guias++;
  }
  return r;
}

let timer: NodeJS.Timeout | null = null;
export function iniciarScheduler(intervaloMin = 15): void {
  if (!config.scheduler || timer) return;
  timer = setInterval(() => {
    rodarLembretes()
      .then((r) => {
        if (r.documentos || r.guias || r.falhas) console.log("[lembretes]", r);
      })
      .catch((e) => console.error("[lembretes] erro:", e));
  }, intervaloMin * 60 * 1000);
}
