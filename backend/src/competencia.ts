import { config } from "./config.js";

/** "YYYY-MM" de una fecha en la zona del escritório. */
export function ym(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone, year: "numeric", month: "2-digit" }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")!.value;
  const m = parts.find((p) => p.type === "month")!.value;
  return `${y}-${m}`;
}

/** Competência que se está cerrando: el mes anterior a hoy. */
export function competenciaAtual(now = new Date()): string {
  const [y, m] = ym(now).split("-").map(Number);
  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  return `${prev.y}-${String(prev.m).padStart(2, "0")}`;
}

export function rotuloCompetencia(c: string): string {
  const meses = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const [y, m] = c.split("-").map(Number);
  return `${meses[m - 1]}/${y}`;
}

export const ROTULO_TIPO: Record<string, string> = {
  nfe_saida: "Notas fiscais de saída",
  nfe_entrada: "Notas fiscais de entrada",
  nfse: "Notas fiscais de serviço (NFS-e)",
  extrato: "Extrato bancário",
  folha: "Folha de pagamento / pró-labore",
  guia: "Guia de imposto",
  comprovante: "Comprovante de pagamento",
  outro: "Outro documento",
};
