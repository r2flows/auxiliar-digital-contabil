# Plan: producto sobre WhatsApp que dé el mayor valor a los escritórios contábeis

## Contexto
Ya existe un MVP funcionando (backend en Railway + Kapso + DeepSeek): recibe documentos por WhatsApp, lleva un checklist por empresa, valida CBS/IBS en NF-e, conversa, deriva a la equipe y genera un informe. Ahora hay que decidir **qué construir encima para que el contador pague y no se vaya**. Se investigaron fuentes brasileñas (CFC, Fenacon, Sescon-SP, IOB, Omie, Contábeis, Jornal Contábil, Reclame Aqui, Agência Gov, STF) a dic-2026. Este plan traduce esos dolores en producto, prioriza y define cómo validarlo.

## Lo que dice la evidencia (los dolores, ordenados por solidez)

| # | Dolor | Evidencia clave | Qué implica para el producto |
|---|---|---|---|
| 1 | **Retrabajo manual y tareas repetitivas** | 34% lo señala como su mayor dificultad (IOB/CFC/Fenacon, n=393, 2026); 80% de los mensajes de WhatsApp serían repetitivos (dato de proveedor) | Automatizar el vaivén repetitivo, no "chatear" |
| 2 | **Falta de personal y sobrecarga** | 87% tiene dificultad para contratar; 61% trabaja >40 h/semana; auxiliar gana ~R$ 2.300 (Omie/Sescon-SP, n=271, oct-2026); solo 3% planea contratar, 30% apuesta a automatizar | Vender "un auxiliar más sin contratar": capacidad, no reemplazo |
| 3 | **Clientes desorganizados que no mandan documentos** | 41% de los desafíos de conformidad vienen del cliente (Omie 1S2026); ejemplo típico: 240 ítems/mes y 60 cobros manuales en un escritório de 60 clientes | El núcleo: ciclo de cobro automático hasta completar el mes |
| 4 | **WhatsApp caótico y riesgoso** | Número personal del empleado, mensajes perdidos, respuestas a las 22 h, sin historial, riesgo LGPD y laboral; bloqueos de número con APIs no oficiales | Número oficial único, historial por CNPJ, horario, bandeja compartida |
| 5 | **Reforma tributaria: carga nueva y clientes preguntando** | 56% sin plan de acción, 68% ya recibe consultas de clientes (Omie, jul-2026); 91% espera más demanda, 71% revisará honorarios (IOB, nov-2026); **817.461 empresas del Simples pidieron el régimen regular de IBS/CBS** para 2027; **el cobro de CBS/IBS se aplazó al 1/3/2027** (acuerdo homologado en el STF el 21/12/2026, pendiente del Plenario); rechazo de notas sin IBS/CBS aplazado sin fecha; NFS-e nacional obligatoria para Simples prestadoras desde 01/09/2026 | Comunicación masiva a la cartera, preguntas frecuentes con fechas vigentes, recolección de datos para la decisión del Simples (ventana del 2º semestre en mar/abr-2027) y monitoreo de notas |
| 6 | **Errores y sorpresas que hacen perder clientes** | Guías con valor erróneo, pendencias que se descubren al pedir la CND, cargos sorpresa (Reclame Aqui); 40% de los clientes piensa en cambiar de escritório (Omie, 2026) | Entrega de guías con confirmación y alertas preventivas: el cliente percibe un servicio proactivo |
| 7 | **Honorarios bajos y servicios extra no cobrados** | Evidencia débil/antigua (morosidad 10,8%); solo 37% considera la organización del cliente al cobrar | Dar al contador datos para cobrar (quién atrasa, cuánto trabajo genera) y servicios extra vendibles |

Funciones que los contadores más valoran en WhatsApp (proveedores, blogs, Reclame Aqui): envío masivo de guías por CNPJ con recordatorio antes del vencimiento, cobro de documentos, número oficial con reparto por departamento, bandeja para varios agentes, integración con el sistema contable. **Nadie combina** cobro de documentos + entrega de guías + reforma; los portales fracasan porque "si es más difícil que mandar una foto por WhatsApp, el cliente no migra".

## Tesis de producto
**"El auxiliar que cierra el mes por WhatsApp":** el cliente del escritório nunca entra a un portal y el contador nunca sale de su sistema contable. El producto asume el vaivén repetitivo del mes (pedir, recibir, entregar, recordar, responder lo básico) por el número oficial del escritório, deja todo registrado por CNPJ y le entrega al contador un tablero con lo que falta y lo que está en riesgo.

Principios:
1. **Cero esfuerzo del cliente**: todo ocurre en la conversación; nada de portales ni contraseñas.
2. **El contador no cambia de sistema**: sube las guías en lote o exporta; el producto empareja por CNPJ.
3. **Número oficial y trazabilidad** como argumento de venta (LGPD, sin bloqueos, historial).
4. **Humano en el circuito**: el agente nunca da parecer técnico; deriva con registro.
5. **Precio por CNPJ activo, sin sorpresas** (respuesta directa a las quejas por reajustes).

## Pilares y priorización

### P0 — Próximas 4 semanas: el ciclo mensal completo (mayor dolor × ya casi construido)
1. **Cobro escalonado de documentos** (dolores 1, 3): calendario por empresa; recordatorios automáticos D-5, D-2 y D+1 respecto del plazo del escritório (por defecto día 5), con lo que falta exactamente; se detiene al completar el checklist. Reutiliza `pendencias()` y `textoPendencias()` en `backend/src/store.ts`.
2. **Entrega de guías con confirmación** (dolores 1, 6): el contador sube en lote los PDF de DAS/DARF/guías (endpoint y pantalla simple); el sistema extrae CNPJ, valor y vencimiento del texto del PDF (ya hay extracción con `textoDoPdf()` en `backend/src/classify.ts`), empareja con la empresa, envía, registra entrega/lectura (estados de Kapso) y recuerda D-3/D-0 hasta que el cliente mande el comprobante (que se archiva como tipo `guia`). Guías que no se pudieron emparejar quedan en una cola para revisión manual.
3. **Tablero del contador mínimo** (dolores 2, 4): ampliar el informe actual (`backend/src/report.ts`) a un panel con: estado del mes por empresa, guías enviadas/leídas/pagadas, derivaciones abiertas con botón "resolver" y respuesta, historial por CNPJ. Acceso por enlace con token por escritório (sin cuentas todavía).
4. **Requisito técnico bloqueante: número propio verificado** (no el Sandbox) en un proyecto Kapso dedicado, con plantillas de utilidad aprobadas para recordatorios y entrega de guías fuera de la ventana de 24 h. Confirmar por escrito el costo por mensaje (el Sandbox ya mostró que Kapso cobra la tarifa de Meta incluso en respuestas).

### P1 — Semanas 5–8: kit de la reforma (urgencia con fecha: 1/3/2027 y ventana del Simples de mar/abr)
5. **Comunicados masivos a la cartera** redactados por el escritório o desde plantillas (p. ej. "el cobro de CBS empieza el 1/3, nada cambia en tu DAS de febrero"), con medición de lectura.
6. **Preguntas frecuentes de la reforma con fechas vigentes y versionadas** (¿se acaba el Simples?, ¿por qué rechazan mi nota?, NFS-e nacional), mantenidas en una base editable y con fecha de revisión; lo dudoso se deriva.
7. **Recolección de datos para la decisión del Simples (DAS vs. IBS/CBS por fuera)**: cuestionario corto por WhatsApp (facturación, % de ventas a empresas, compras con crédito) que llena una ficha por empresa para que el contador decida y cobre la consultoría. El agente no recomienda.
8. **Monitoreo de notas** con el validador existente (`backend/src/validator.ts`), con reglas actualizadas a la NT 2025.002 v1.61 y aviso al contador antes de que vuelva el rechazo.

### P2 — Semanas 9–12: servicios extra que el contador revende (retención y margen)
9. **Alertas de pendencias fiscales al cliente** (e-CAC, Dívida Ativa, vencimiento de CND) vía la API Integra Contador del SERPRO o un proveedor que ya la integre; el contador lo ofrece como servicio adicional.
10. **Resumen mensal al cliente**: qué pagó, qué falta, qué vence; convierte la rutina en asesoría visible.
11. **Avisos de reajuste o servicios extra con aceptación registrada** en el chat.

**Fuera de alcance por ahora:** conectores directos con Domínio/Alterdata/Questor (se reemplazan por carga en lote y exportación ZIP hasta tener tracción), bandeja multiagente completa estilo Digisac, BPO financiero.

## Validación con contadores (en paralelo, antes y durante P0)
- Actualizar `mvp/guion-entrevistas.md` con preguntas sobre: cómo entregan hoy las guías y cuántas vuelven con dudas; si cobrarían el kit de la reforma y cuánto; cuántos clientes del Simples pidieron el régimen regular; si usan o pagarían alertas de pendencias fiscales.
- Prueba de "humo" del pilar 2 (guías) y del pilar 7 (decisión del Simples) en la landing: dos titulares, medir registros.
- Meta del piloto: 10 escritórios; éxito = ≥6 pagan, ≥70% de documentos a tiempo, ≥80% de guías leídas antes del vencimiento, ≥20 h/mes ahorradas por escritório.

## Cambios técnicos previstos (backend existente)
- `backend/src/db.ts`: tablas `guias` (empresa, tipo, valor, vencimento, arquivo, estado enviada/lida/paga), `lembretes` (programación y estado), `comunicados`, `faq` editable, `fichas_simples`; ajustes por escritório (plazo de documentos, horario).
- Nuevos módulos `guias.ts` (extracción de CNPJ/valor/vencimiento de PDF y emparejamiento), `scheduler.ts` (recordatorios; ejecución por cron de Railway o Vercel-like schedule en el mismo servicio), `templates.ts` (plantillas Kapso).
- `backend/src/webhook.ts`: procesar eventos de estado (`whatsapp.message.delivered/read` si Kapso los envía) y comprobantes de pago.
- `backend/src/report.ts` → panel con acciones; `backend/src/agent.ts`: herramientas nuevas (`consultar_guias`, respuestas de FAQ de reforma desde la base).
- Kapso: proyecto y número dedicados, plantillas aprobadas, webhook con eventos de estado.

## Riesgos
- **Costo por mensaje de Kapso/Meta** más alto de lo previsto → diseñar con pocas plantillas y agrupar recordatorios; medir costo real por escritório (ya se registra en `uso`).
- **Fechas de la reforma cambiantes** (aplazamiento al 1/3/2027 pendiente del Plenario del STF; rechazo de notas sin fecha) → contenido versionado con fecha de revisión y fuente.
- **LGPD con DeepSeek** (datos fuera de Brasil) → DPA, cláusulas estándar o cambiar a inferencia en Brasil para datos sensibles.
- **Extracción de guías desde PDF** con formatos variados → cola de revisión manual y pruebas con guías reales.

## Verificación
- Pruebas unitarias nuevas para extracción de guías (DAS, DARF reales anonimizadas), programación de recordatorios y emparejamiento por CNPJ.
- Prueba de punta a punta en el número propio: cargar 10 guías en lote → verificar envío, estado de lectura y recordatorio; dejar una empresa sin documentos y verificar los recordatorios D-5/D-2/D+1; verificar el panel.
- Revisión de las preguntas frecuentes de la reforma contra fuentes oficiales (Portal do Simples, gov.br/nfse, STF) antes de activarlas.
