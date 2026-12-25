function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name}`);
  return v;
}

function optional(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const config = {
  port: Number(optional("PORT", "8080")),
  databaseUrl: () => required("DATABASE_URL"),
  kapsoApiKey: () => required("KAPSO_API_KEY"),
  kapsoPhoneNumberId: () => required("KAPSO_PHONE_NUMBER_ID"),
  kapsoWebhookSecret: () => required("KAPSO_WEBHOOK_SECRET"),
  adminToken: () => required("ADMIN_TOKEN"),
  /** Modelo para conversación y clasificación. Por defecto DeepSeek Flash vía su API compatible con Anthropic. */
  model: optional("AUXILIAR_MODEL", "deepseek-flash"),
  /** Endpoint compatible con la API de Anthropic. Vacío = API de Anthropic. */
  llmBaseUrl: optional("LLM_BASE_URL", "https://api.deepseek.com/anthropic"),
  /** Clave del proveedor LLM (DeepSeek por defecto; ANTHROPIC_API_KEY como respaldo). */
  llmApiKey: () => process.env.LLM_API_KEY || process.env.DEEPSEEK_API_KEY || required("ANTHROPIC_API_KEY"),
  /** Si es "true", un número desconocido se registra como empresa demo (solo pruebas). */
  autoRegister: optional("AUTO_REGISTER", "false") === "true",
  /** WhatsApp del contador (solo dígitos) para avisar derivaciones; opcional. */
  contadorWhatsapp: optional("CONTADOR_WHATSAPP"),
  /** Límite de costo variable mensual por escritório en USD (alarma). ~R$150. */
  costAlertUsd: Number(optional("COST_ALERT_USD", "26")),
  /** Tipo de cambio para mostrar costos en BRL. */
  usdBrl: Number(optional("USD_BRL", "5.70")),
  timezone: optional("TZ_ESCRITORIO", "America/Sao_Paulo"),
};

/**
 * Precios USD por millón de tokens. DeepSeek: tarifa PICO de su página de precios (dic-2026);
 * fuera de pico es la mitad, así que el costo real será igual o menor. Anthropic: tabla oct-2026.
 */
export const PRICES: Record<string, { input: number; output: number; cacheRead?: number }> = {
  "deepseek-flash": { input: 0.3, output: 1.2, cacheRead: 0.006 },
  "deepseek-v4-pro": { input: 1.32, output: 3.96, cacheRead: 0.044 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};
