# Backend — Auxiliar Digital (Etapa B del MVP)

Servicio en TypeScript (Hono + Postgres) que recibe los mensajes de WhatsApp vía Kapso, archiva los documentos, lleva el checklist mensual por empresa, valida los XML de NF-e para CBS/IBS, conversa con un LLM (DeepSeek `deepseek-flash` por defecto, vía su API compatible con Anthropic) y genera el informe para el contador.

**Producción (Railway, proyecto `auxiliar-digital-contable-br`, servicio `backend`):** https://backend-production-1005ea25.up.railway.app

## Flujo

1. Kapso envía `whatsapp.message.received` a `POST /webhooks/kapso` (firma HMAC-SHA256 en `X-Webhook-Signature`, deduplicación por `X-Idempotency-Key`).
2. El número se busca en `empresas`. Con `AUTO_REGISTER=true` (solo pruebas) un número desconocido se registra como empresa demo del escritório 1.
3. **Texto** → LLM (`AUXILIAR_MODEL`, por defecto `deepseek-flash`) con dos herramientas: `consultar_pendencias` y `encaminhar_para_equipe`. Si el LLM falla, se responde un aviso y se crea una derivación.
4. **Archivo** (documento o imagen) → descarga desde Kapso → clasificación (XML de NF-e/NFS-e y OFX de forma determinista; PDF con el texto extraído en el servidor e imagen directamente, clasificados por el LLM; nombre de archivo como último recurso) → validación CBS/IBS si es NF-e → se guarda en `documentos` → respuesta con lo recibido y lo que falta del mes.
5. Cada llamada al LLM y cada mensaje enviado se registran en `uso` con su costo; si el mes supera `COST_ALERT_USD` se registra una alerta en los logs.

## Endpoints de administración (requieren `?token=` o `Authorization: Bearer` con `ADMIN_TOKEN`)

| Método | Ruta | Para qué |
|---|---|---|
| GET | `/admin/relatorio?competencia=YYYY-MM` | Informe HTML: documentos por empresa, faltantes, notas con problemas de CBS/IBS, derivaciones abiertas, costo del mes |
| GET | `/admin/relatorio.json` | Lo mismo en JSON |
| GET | `/admin/export/:empresaId/:YYYY-MM.zip` | ZIP con los documentos del mes, por tipo |
| POST | `/admin/escritorios` | Crear escritório `{nome, email_contador?, whatsapp_contador?}` |
| POST | `/admin/empresas` | Crear o actualizar empresa `{razao_social, whatsapp, cnpj?, regime?, contato_nome?, escritorio_id?, checklist?}` |
| POST | `/admin/empresas/:id/documentos?filename=&mime=` | Subir un documento a mano (cuerpo crudo); pasa por el mismo flujo que WhatsApp |
| GET | `/admin/conversa/:whatsapp` | Historial de la conversación con un número |
| PATCH | `/admin/derivacoes/:id` | Cambiar estado `{status: "resolvida"}` |

## Variables de entorno

`DATABASE_URL`, `KAPSO_API_KEY`, `KAPSO_PHONE_NUMBER_ID`, `KAPSO_WEBHOOK_SECRET`, `ADMIN_TOKEN`, `LLM_API_KEY` (clave de DeepSeek; también acepta `DEEPSEEK_API_KEY` o `ANTHROPIC_API_KEY`) (obligatorias); `LLM_BASE_URL` (por defecto `https://api.deepseek.com/anthropic`; vacío = API de Anthropic), `AUXILIAR_MODEL`, `AUTO_REGISTER`, `CONTADOR_WHATSAPP`, `COST_ALERT_USD`, `USD_BRL`, `TZ_ESCRITORIO` (opcionales).

## Desarrollo

```bash
npm install
npm test          # requiere Node 22 (unpdf); con Docker: docker run --rm -v "$PWD":/app -w /app node:22-alpine npx tsx --test test/*.test.ts
npm run typecheck
railway up --service backend --ci   # desplegar
```

## Limitaciones conocidas

- Las reglas de CBS/IBS son **preliminares** (estructura del grupo IBSCBS de la NT 2025.002-RTC y alícuotas de prueba de 2026); un contador debe revisarlas.
- El formato exacto del payload de Kapso para documentos (PDF/XML) no está en su documentación; el código asume `message.document.id`/`filename`/`mime_type` y debe confirmarse con un envío real.
- Recordatorios proactivos con plantillas y el envío automático del informe semanal por correo aún no están implementados (el Sandbox no admite plantillas).
- Los archivos se guardan en Postgres (suficiente para el piloto).
- DeepSeek no recibe PDFs en base64: se extrae el texto en el servidor; un PDF escaneado (solo imagen) cae en la clasificación por nombre de archivo.
- Costos de DeepSeek registrados con la tarifa pico (US$ 0,30 / 1,20 por millón de tokens de entrada/salida); fuera de pico cuesta la mitad. Los datos de los clientes se envían a la API de DeepSeek: revisar el impacto en LGPD (transferencia internacional) antes de usar datos reales.
