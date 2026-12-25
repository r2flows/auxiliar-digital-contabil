/**
 * Envíos salientes con la regla de WhatsApp: dentro de las 24 h desde el último mensaje del
 * cliente se puede escribir libremente; fuera de esa ventana solo con plantilla aprobada.
 */
import { q } from "./db.js";
import { config } from "./config.js";
import { sendDocument, sendTemplate, sendText, type KapsoResult } from "./kapso.js";
import { registrarUsoWhatsapp } from "./llm.js";
import { registrarMensagem, type Empresa } from "./store.js";

export interface ResultadoEnvio {
  ok: boolean;
  id?: string;
  via?: "texto" | "template";
  motivo?: string;
}

export async function janelaAberta(wa: string): Promise<boolean> {
  const rows = await q<{ ultima: Date | null }>(`SELECT MAX(created_at) ultima FROM mensagens WHERE wa_contato = $1 AND direcao = 'in'`, [wa]);
  const u = rows[0]?.ultima;
  return !!u && Date.now() - new Date(u).getTime() < 23.5 * 3600 * 1000;
}

/** Traduce errores de Kapso/Meta a mensajes claros para el contador. */
export function motivoLegivel(erro?: string): string | undefined {
  if (!erro) return erro;
  if (erro.includes("sandbox session")) return "Número não ativo no Sandbox do Kapso (o cliente precisa ativar o Sandbox)";
  if (erro.includes("insufficient_credits") || erro.startsWith("402")) return "Sem saldo no Kapso para a tarifa da Meta";
  if (/template/i.test(erro) && /not found|does not exist|132001/i.test(erro)) return "Template não encontrado ou não aprovado na Meta";
  if (/131047|re-engagement|24 hours/i.test(erro)) return "Fora da janela de 24 h: é preciso um template aprovado";
  if (/131026|undeliverable|not a valid whatsapp/i.test(erro)) return "Número sem WhatsApp ou inválido";
  return erro.slice(0, 160);
}

async function registrar(empresa: Pick<Empresa, "id" | "escritorio_id" | "whatsapp">, tipo: string, texto: string, r: KapsoResult): Promise<void> {
  await registrarMensagem({ empresaId: empresa.id, wa: empresa.whatsapp, direcao: "out", tipo: r.ok ? tipo : `${tipo}_nao_enviado`, texto, waMessageId: r.id ?? null });
  if (r.ok) await registrarUsoWhatsapp(empresa.escritorio_id);
  else console.error(`[envio] falha para ${empresa.whatsapp}: ${r.error}`);
}

interface Template {
  nome: string;
  params: string[];
}

/** Texto libre si la ventana está abierta; si no, la plantilla indicada (si está configurada). */
export async function enviarAviso(empresa: Pick<Empresa, "id" | "escritorio_id" | "whatsapp">, texto: string, template?: Template): Promise<ResultadoEnvio> {
  if (await janelaAberta(empresa.whatsapp)) {
    const r = await sendText(empresa.whatsapp, texto);
    await registrar(empresa, "text", texto, r);
    return { ok: r.ok, id: r.id, via: "texto", motivo: motivoLegivel(r.error) };
  }
  if (template?.nome) {
    const r = await sendTemplate(empresa.whatsapp, template.nome, config.templates.idioma, template.params);
    await registrar(empresa, "template", `[template ${template.nome}] ${texto}`, r);
    return { ok: r.ok, id: r.id, via: "template", motivo: motivoLegivel(r.error) };
  }
  return { ok: false, motivo: "fora da janela de 24 h e sem template aprovado configurado" };
}

export async function enviarDocumento(
  empresa: Pick<Empresa, "id" | "escritorio_id" | "whatsapp">,
  d: { url: string; filename: string; legenda: string; template?: Template },
): Promise<ResultadoEnvio> {
  if (await janelaAberta(empresa.whatsapp)) {
    const r = await sendDocument(empresa.whatsapp, d.url, d.filename, d.legenda);
    await registrar(empresa, "document", d.legenda, r);
    return { ok: r.ok, id: r.id, via: "texto", motivo: motivoLegivel(r.error) };
  }
  if (d.template?.nome) {
    const r = await sendTemplate(empresa.whatsapp, d.template.nome, config.templates.idioma, d.template.params, { link: d.url, filename: d.filename });
    await registrar(empresa, "template", `[template ${d.template.nome}] ${d.legenda}`, r);
    return { ok: r.ok, id: r.id, via: "template", motivo: motivoLegivel(r.error) };
  }
  return { ok: false, motivo: "fora da janela de 24 h e sem template aprovado configurado" };
}
