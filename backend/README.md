# Backend — Auxiliar Digital (Etapa B del MVP)

Servicio en TypeScript (Hono + Postgres) que recibe los mensajes de WhatsApp vía Kapso, archiva los documentos, lleva el checklist mensual por empresa, valida los XML de NF-e para CBS/IBS, conversa con un LLM (DeepSeek `deepseek-flash` por defecto, vía su API compatible con Anthropic) y genera el informe para el contador.

**Producción (Railway, proyecto `auxiliar-digital-contable-br`, servicio `backend`):** https://backend-production-1005ea25.up.railway.app

## Flujo

1. Kapso envía `whatsapp.message.received` a `POST /webhooks/kapso` (firma HMAC-SHA256 en `X-Webhook-Signature`, deduplicación por `X-Idempotency-Key`).
2. El número se busca en `empresas`. Con `AUTO_REGISTER=true` (solo pruebas) un número desconocido se registra como empresa demo del escritório 1.
3. **Texto** → LLM (`AUXILIAR_MODEL`, por defecto `deepseek-flash`) con dos herramientas: `consultar_pendencias` y `encaminhar_para_equipe`. Si el LLM falla, se responde un aviso y se crea una derivación.
4. **Archivo** (documento o imagen) → descarga desde Kapso → clasificación (XML de NF-e/NFS-e y OFX de forma determinista; PDF con el texto extraído en el servidor e imagen directamente, clasificados por el LLM; nombre de archivo como último recurso) → validación CBS/IBS si es NF-e → se guarda en `documentos` → respuesta con lo recibido y lo que falta del mes.
5. **Guías (P0):** el contador sube PDFs en lote en el panel; se leen CNPJ, valor, vencimiento y competência, se asocian a la empresa y se envían por WhatsApp con enlace al PDF. Los eventos de Kapso (`delivered`, `read`, `failed`) actualizan el estado; cuando el cliente manda el comprobante (clasificado como `comprovante`) la guía pasa a **paga**.
6. **Recordatorios (P0):** cada 15 min, en horario comercial (lun–vie 9–18 h), documentos pendientes en D-5, D-2 y D+1 del plazo del escritório (por defecto día 5) y guías no pagadas en D-3 y D0. Dentro de la ventana de 24 h van como texto; fuera, con plantilla aprobada (ver [TEMPLATES.md](TEMPLATES.md)).
7. Cada llamada al LLM y cada mensaje enviado se registran en `uso` con su costo; si el mes supera `COST_ALERT_USD` se registra una alerta en los logs.

## Panel del contador

`/painel?t=<token del escritório>` (obtener el enlace con `GET /admin/painel-link`): carga de guías en lote, cola de revisión (asociar empresa, corregir valor/vencimiento), envío y reenvío, estado enviada/entregue/lida/paga, empresas con faltantes y notas con problemas de CBS/IBS, responder y resolver encaminhamentos por WhatsApp, historial de conversación por empresa, registro de recordatorios y botón para ejecutarlos.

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
| GET | `/admin/painel-link?escritorio=1` | Enlace del panel del escritório |
| PATCH | `/admin/escritorios/:id` | Ajustes `{prazo_documentos?, nome?, whatsapp_contador?}` |
| POST | `/admin/lembretes/rodar?forcar=1&agora=ISO` | Ejecutar recordatorios (forzar horario / simular fecha para pruebas) |
| PATCH | `/admin/derivacoes/:id` | Cambiar estado `{status: "resolvida"}` |

## Variables de entorno

`DATABASE_URL`, `KAPSO_API_KEY`, `KAPSO_PHONE_NUMBER_ID`, `KAPSO_WEBHOOK_SECRET`, `ADMIN_TOKEN`, `LLM_API_KEY` (clave de DeepSeek; también acepta `DEEPSEEK_API_KEY` o `ANTHROPIC_API_KEY`) (obligatorias); `LLM_BASE_URL` (por defecto `https://api.deepseek.com/anthropic`; vacío = API de Anthropic), `AUXILIAR_MODEL`, `AUTO_REGISTER`, `CONTADOR_WHATSAPP`, `COST_ALERT_USD`, `USD_BRL`, `TZ_ESCRITORIO`, `PUBLIC_URL`, `TEMPLATE_LANG`, `TEMPLATE_LEMBRETE_DOCS`, `TEMPLATE_GUIA`, `TEMPLATE_LEMBRETE_GUIA`, `SCHEDULER` (`off` para desactivar) (opcionales).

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
- Los recordatorios y guías fuera de la ventana de 24 h requieren plantillas aprobadas en un número propio; el Sandbox no admite plantillas.
- La lectura de guías se basa en el texto del PDF (DAS, DARF, FGTS, GPS…); guías escaneadas o con formato raro quedan en la cola de revisión.
- El enlace del PDF de la guía es público pero con token aleatorio de 144 bits.
- Los archivos se guardan en Postgres (suficiente para el piloto).
- DeepSeek no recibe PDFs en base64: se extrae el texto en el servidor; un PDF escaneado (solo imagen) cae en la clasificación por nombre de archivo.
- Costos de DeepSeek registrados con la tarifa pico (US$ 0,30 / 1,20 por millón de tokens de entrada/salida); fuera de pico cuesta la mitad. Los datos de los clientes se envían a la API de DeepSeek: revisar el impacto en LGPD (transferencia internacional) antes de usar datos reales.
