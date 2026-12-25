import { createHash } from "node:crypto";
import { q } from "./db.js";
import { config } from "./config.js";
import { downloadMedia, sendText } from "./kapso.js";
import { classificar } from "./classify.js";
import { responder } from "./agent.js";
import { registrarUsoWhatsapp } from "./llm.js";
import { ROTULO_TIPO, rotuloCompetencia } from "./competencia.js";
import { custoMesUsd, obterOuCriarEmpresa, pendencias, registrarMensagem, textoPendencias, type Empresa } from "./store.js";
import { atualizarStatusPorMensagem, registrarComprovante, rotuloGuia } from "./guias.js";

const MEDIA_TYPES = new Set(["document", "image"]);

async function enviar(empresa: Empresa | null, wa: string, texto: string): Promise<void> {
  const r = await sendText(wa, texto);
  if (!r.ok) console.error(`[enviar] falha para ${wa}: ${r.error}`);
  await registrarMensagem({ empresaId: empresa?.id ?? null, wa, direcao: "out", tipo: r.ok ? "text" : "text_nao_enviado", texto, waMessageId: r.id ?? null });
  if (r.ok) await registrarUsoWhatsapp(empresa?.escritorio_id ?? null);
}

/** Extrae los eventos de un payload Kapso v2 (individual o en lote). */
export function eventos(payload: any): any[] {
  if (payload?.batch && Array.isArray(payload.data)) return payload.data;
  return payload?.message ? [payload] : [];
}

const STATUS_EVENTOS: Record<string, "delivered" | "read" | "failed"> = {
  "whatsapp.message.delivered": "delivered",
  "whatsapp.message.read": "read",
  "whatsapp.message.failed": "failed",
};

/** Eventos de estado (entregado/leído/fallido) de mensajes salientes: actualizan guías y mensajes. */
export async function processarStatus(evento: string, ev: any): Promise<void> {
  const st = STATUS_EVENTOS[evento];
  const id: string | undefined = ev?.message?.id ?? ev?.message_id ?? ev?.status?.id ?? ev?.wamid ?? ev?.id;
  // Registro del formato (sin contenido de mensajes) para confirmar el payload real de Kapso
  console.log(`[status] ${evento} id=${id ?? "?"} chaves=${Object.keys(ev ?? {}).join(",")} msg=${Object.keys(ev?.message ?? {}).join(",")}`);
  if (st && id) await atualizarStatusPorMensagem(id, st);
}

export function eventoDeStatus(evento: string | undefined): boolean {
  return !!evento && evento in STATUS_EVENTOS;
}

export async function processarEvento(ev: any): Promise<void> {
  const msg = ev.message ?? {};
  if (msg.kapso?.direction && msg.kapso.direction !== "inbound") return;
  const wa: string | undefined = msg.from ?? ev.conversation?.phone_number;
  if (!wa) return;
  const tipo: string = msg.type ?? "unknown";
  const texto: string | null = msg.text?.body ?? msg[tipo]?.caption ?? msg.kapso?.content ?? null;

  const empresa = await obterOuCriarEmpresa(wa, ev.conversation?.contact_name);
  const nova = await registrarMensagem({ empresaId: empresa?.id ?? null, wa, direcao: "in", tipo, texto, waMessageId: msg.id ?? null });
  if (!nova) return; // duplicada

  if (!empresa) {
    await enviar(null, wa, "Olá! Este número ainda não está cadastrado no escritório. Vou avisar a equipe para fazer o cadastro. 🙂");
    return;
  }

  if (tipo === "text") {
    const resposta = await responder(empresa, wa);
    await enviar(empresa, wa, resposta);
  } else if (MEDIA_TYPES.has(tipo)) {
    await receberDocumento(empresa, wa, ev);
  } else {
    await enviar(empresa, wa, "Por enquanto consigo ler apenas mensagens de texto e arquivos (PDF, XML, OFX ou foto). Pode me mandar assim?");
  }

  const custo = await custoMesUsd(empresa.escritorio_id);
  if (custo > config.costAlertUsd) console.warn(`[custo] escritório ${empresa.escritorio_id} passou do limite: US$ ${custo.toFixed(2)} no mês`);
}

async function receberDocumento(empresa: Empresa, wa: string, ev: any): Promise<void> {
  const msg = ev.message;
  const media = msg[msg.type] ?? {};
  const mediaId: string | undefined = media.id;
  const phoneNumberId: string = ev.phone_number_id ?? ev.conversation?.phone_number_id ?? config.kapsoPhoneNumberId();
  const filename: string = media.filename ?? msg.kapso?.media_data?.filename ?? "";
  if (!mediaId) {
    await enviar(empresa, wa, "Não consegui abrir o arquivo. Pode enviar de novo?");
    return;
  }
  let bytes: Buffer, mime: string;
  try {
    ({ bytes, mime } = await downloadMedia(mediaId, phoneNumberId));
    mime = media.mime_type ?? msg.kapso?.media_data?.content_type ?? mime;
  } catch (e) {
    console.error("[documento] download falhou:", e);
    await enviar(empresa, wa, "Não consegui baixar o arquivo. Pode enviar de novo, por favor?");
    return;
  }

  const r = await registrarDocumento(empresa, { bytes, filename, mime, legenda: media.caption, waMessageId: msg.id ?? null });
  await enviar(empresa, wa, r.texto);
}

/** Clasifica, valida y guarda un documento; devuelve el texto de confirmación para el cliente. */
export async function registrarDocumento(
  empresa: Empresa,
  d: { bytes: Buffer; filename: string; mime: string; legenda?: string; waMessageId?: string | null },
) {
  const c = await classificar({ bytes: d.bytes, filename: d.filename, mime: d.mime, cnpjEmpresa: empresa.cnpj, escritorioId: empresa.escritorio_id, legenda: d.legenda });
  const sha = createHash("sha256").update(d.bytes).digest("hex");
  const ins = await q(
    `INSERT INTO documentos (empresa_id, competencia, tipo, filename, mime, tamanho, sha256, conteudo, resumo, validacao, wa_message_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (empresa_id, sha256) DO NOTHING RETURNING id`,
    [empresa.id, c.competencia, c.tipo, d.filename || null, d.mime, d.bytes.length, sha, d.bytes, c.resumo, c.validacao ? JSON.stringify(c.validacao) : null, d.waMessageId ?? null],
  );
  if (!ins.length) {
    return { novo: false, classificacao: c, texto: "Esse arquivo já tinha sido recebido antes, então não precisei registrar de novo. 👍" };
  }
  if (c.tipo === "comprovante") {
    const g = await registrarComprovante(empresa.id, Number(ins[0].id));
    const texto = g
      ? `Comprovante recebido ✅ A guia ${rotuloGuia(g)} ficou registrada como paga. Obrigado!`
      : "Comprovante recebido ✅ Vou deixar registrado para a equipe conferir.";
    return { novo: true, classificacao: c, texto };
  }
  let texto = `Recebido ✅ ${ROTULO_TIPO[c.tipo] ?? "Documento"} (${rotuloCompetencia(c.competencia)}).`;
  if (c.validacao?.modelo === "nfe" && c.validacao.status !== "ok") {
    const n = c.validacao.issues.filter((i) => i.nivel !== "info").length;
    texto += ` A nota tem ${n} ponto(s) de IBS/CBS que o contador vai revisar.`;
  }
  texto += `\n${textoPendencias(await pendencias(empresa, c.competencia))}`;
  return { novo: true, classificacao: c, texto };
}

export async function jaProcessado(chave: string | undefined): Promise<boolean> {
  if (!chave) return false;
  const rows = await q(`INSERT INTO webhook_eventos (chave) VALUES ($1) ON CONFLICT DO NOTHING RETURNING chave`, [chave]);
  return rows.length === 0;
}
