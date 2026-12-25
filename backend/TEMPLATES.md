# Plantillas de WhatsApp para aprobar en Meta (vía Kapso)

WhatsApp solo permite escribir libremente dentro de las 24 h siguientes al último mensaje del cliente. Para recordatorios y envío de guías fuera de esa ventana hacen falta **plantillas de categoría Utilidad aprobadas** en el número propio del escritório (el Sandbox de Kapso no admite plantillas).

Una vez aprobadas, configurar sus nombres en las variables del servicio `backend` en Railway. Si una variable está vacía, el sistema solo envía dentro de la ventana de 24 h y registra el resto como `sem_janela` en el panel.

Idioma: `pt_BR` (variable `TEMPLATE_LANG`).

## 1. Recordatorio de documentos — `TEMPLATE_LEMBRETE_DOCS`
- Nombre sugerido: `lembrete_documentos_mes`
- Categoría: Utilidad
- Cuerpo (4 variables, en este orden):

> Olá, {{1}}! Para fechar {{2}} ainda faltam estes documentos: {{3}}. O prazo é dia {{4}}. É só responder esta mensagem com os arquivos.

Ejemplo: `{{1}}`=Marina, `{{2}}`=dezembro/2026, `{{3}}`=Extrato bancário, Folha de pagamento, `{{4}}`=05/01/2027.

## 2. Envío de guía — `TEMPLATE_GUIA`
- Nombre sugerido: `envio_guia_imposto`
- Categoría: Utilidad
- Encabezado: **Documento** (el sistema adjunta el PDF de la guía)
- Cuerpo (3 variables):

> Segue a guia {{1}} no valor de R$ {{2}}, com vencimento em {{3}}. Depois de pagar, responda esta mensagem com o comprovante.

Ejemplo: `{{1}}`=DAS, `{{2}}`=1.234,56, `{{3}}`=20/01/2027.

## 3. Recordatorio de guía — `TEMPLATE_LEMBRETE_GUIA`
- Nombre sugerido: `lembrete_vencimento_guia`
- Categoría: Utilidad
- Cuerpo (3 variables):

> Lembrete: a guia {{1}} de R$ {{2}} vence em {{3}}. Se já pagou, responda esta mensagem com o comprovante.

## Notas
- Las plantillas de Utilidad tienen costo por mensaje en Brasil (≈ R$ 0,035 en la tabla de oct-2026; confirmar el valor vigente en Kapso).
- Meta rechaza plantillas con tono promocional en la categoría Utilidad: mantener el texto informativo.
