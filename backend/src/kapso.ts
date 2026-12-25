import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "./config.js";

const META = "https://api.kapso.ai/meta/whatsapp";
const META_V = `${META}/v24.0`;

/** HMAC-SHA256 hex del cuerpo crudo con el secret del webhook (header X-Webhook-Signature). */
export function verifySignature(rawBody: string, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature.trim().toLowerCase(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface KapsoResult {
  ok: boolean;
  error?: string;
  id?: string;
}

async function postMessage(to: string, payload: Record<string, unknown>): Promise<KapsoResult> {
  const res = await fetch(`${META_V}/${config.kapsoPhoneNumberId()}/messages`, {
    method: "POST",
    headers: { "X-API-Key": config.kapsoApiKey(), "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, ...payload }),
  });
  const text = await res.text();
  if (!res.ok) return { ok: false, error: `${res.status} ${text.slice(0, 300)}` };
  try {
    return { ok: true, id: JSON.parse(text)?.messages?.[0]?.id };
  } catch {
    return { ok: true };
  }
}

export function sendText(to: string, body: string): Promise<KapsoResult> {
  return postMessage(to, { type: "text", text: { body: body.slice(0, 4000) } });
}

/** Documento por enlace público (el PDF se sirve desde el backend). */
export function sendDocument(to: string, link: string, filename: string, caption: string): Promise<KapsoResult> {
  return postMessage(to, { type: "document", document: { link, filename, caption: caption.slice(0, 1000) } });
}

/** Plantilla aprobada (necesaria fuera de la ventana de 24 h). Header de documento opcional. */
export function sendTemplate(to: string, name: string, lang: string, bodyParams: string[], headerDocument?: { link: string; filename: string }): Promise<KapsoResult> {
  const components: unknown[] = [];
  if (headerDocument) components.push({ type: "header", parameters: [{ type: "document", document: headerDocument }] });
  if (bodyParams.length) components.push({ type: "body", parameters: bodyParams.map((t) => ({ type: "text", text: t.slice(0, 1000) })) });
  return postMessage(to, { type: "template", template: { name, language: { code: lang }, components } });
}

export interface DownloadedMedia {
  bytes: Buffer;
  mime: string;
}

/** media id → URL temporal (Kapso) → bytes. */
export async function downloadMedia(mediaId: string, phoneNumberId: string): Promise<DownloadedMedia> {
  const meta = await fetch(`${META_V}/${encodeURIComponent(mediaId)}?phone_number_id=${encodeURIComponent(phoneNumberId)}`, {
    headers: { "X-API-Key": config.kapsoApiKey() },
  });
  if (!meta.ok) throw new Error(`media lookup ${meta.status}: ${(await meta.text()).slice(0, 200)}`);
  const info = (await meta.json()) as { download_url?: string; url?: string; mime_type?: string };
  const url = info.download_url
    ? info.download_url.startsWith("http") ? info.download_url : `https://api.kapso.ai${info.download_url}`
    : null;
  if (!url) throw new Error("media sin download_url");
  const file = await fetch(url);
  if (!file.ok) throw new Error(`media download ${file.status}`);
  return { bytes: Buffer.from(await file.arrayBuffer()), mime: info.mime_type ?? file.headers.get("content-type") ?? "application/octet-stream" };
}
