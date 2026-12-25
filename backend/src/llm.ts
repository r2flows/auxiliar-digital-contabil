import Anthropic from "@anthropic-ai/sdk";
import { config, PRICES } from "./config.js";
import { q } from "./db.js";

let client: Anthropic | null = null;
/** Cliente con el SDK de Anthropic apuntado al endpoint configurado (DeepSeek por defecto). */
export function llm(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: config.llmApiKey(), baseURL: config.llmBaseUrl || undefined });
  return client;
}

export async function registrarUsoLlm(escritorioId: number | null, model: string, usage: Anthropic.Usage): Promise<void> {
  const p = PRICES[model] ?? { input: 0, output: 0 };
  const cacheRead = p.cacheRead ?? p.input * 0.1;
  const tin = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  const tout = usage.output_tokens ?? 0;
  const custo = ((usage.input_tokens ?? 0) * p.input + (usage.cache_creation_input_tokens ?? 0) * p.input + (usage.cache_read_input_tokens ?? 0) * cacheRead + tout * p.output) / 1_000_000;
  await q(`INSERT INTO uso (escritorio_id, tipo, modelo, tokens_in, tokens_out, custo_usd) VALUES ($1,'llm',$2,$3,$4,$5)`, [escritorioId, model, tin, tout, custo]);
}

export async function registrarUsoWhatsapp(escritorioId: number | null): Promise<void> {
  // Mensajes de servicio (dentro de la ventana de 24 h): costo asumido 0; se cuentan para auditar.
  await q(`INSERT INTO uso (escritorio_id, tipo, custo_usd) VALUES ($1,'whatsapp_servico',0)`, [escritorioId]);
}
