# Plan: MVP del "auxiliar digital" para escritórios contábeis y pruebas de bajo costo

## Contexto
El informe `reports/Agentes de IA no Brasil 2027.md` eligió como opción #1 (4,30/5) un agente para escritórios contábeis con tres tareas: **(1) cobrar y recibir documentos por WhatsApp**, **(2) responder dudas de rutina y entregar guías (DAS, plazos)** y **(3) validar los XML de NF-e/NFS-e contra los campos CBS/IBS** y entregar un informe de inconsistencias al contador. Desde enero de 2027 la CBS se cobra de verdad, así que el momento de validar es el 1T-2027.

Objetivo de este plan: decidir **cómo construir el MVP más barato que pruebe valor real**, y cómo llegar a **10 pilotos y ≥6 pagando en 90 días** gastando lo mínimo. Restricciones del informe: fundador remoto, poco capital, capacidad técnica propia; costo de mensajes de servicio de WhatsApp incierto; LGPD (datos fiscales, transferencia internacional); el contador revisa y firma, el agente no presta servicio contable.

Principio rector: **vender y aprender antes de automatizar**. Cada etapa sólo se construye si la anterior pasa su go/no-go.

---

## Benchmark de servicios existentes (dic-2026) y diferenciación

Fuentes: páginas oficiales, Reclame Aqui, prensa 2026. La mayoría de los incumbentes **no publica precios** (venden por demo); lo marcado [est.] es estimación.

| Actor | T1 Recolección de documentos + faltantes | T2 Dudas + guías | T3 Validación CBS/IBS | Canal | Precio / unidad |
|---|---|---|---|---|---|
| Domínio / Onvio / Gestta (Thomson Reuters) | Portal (parcial) | Onvio Messenger; "Domínio IA" es para el contador, no para el cliente | No | Portal/app | Paquete por escritório, demo |
| Acessórias | GED + Komunic (WhatsApp con flujos) | Parcial | No | Portal + WhatsApp | Demo; Reclame Aqui 6,4/10, quejas por reajustes |
| Questor, Alterdata, SCI [est.] | Portal | IA sólo interna (Questor: 66% respuestas útiles) | No | Portal | Usuario/módulo |
| Nibo / Conta Azul Mais | Portal / captura de notas con IA | No | No | App | **Por CNPJ** (Nibo ~R$ 64+; CA R$ 99,90–199,90 por licencia) |
| Qive / SIEG | Captura automática de XML (no extractos ni folha) | No | Contenido sobre la reforma; validación no confirmada | Web | Por cartera/CNPJ, demo |
| e-Auditoria / é-Simples | XML + cruces | No | **Simulación** de la reforma (DAS vs. híbrido), no valida el XML | Web | Demo |
| KontaHub | Pide documentos | Sí (IA, recalcula DAS) | No | WhatsApp | **R$ 399 (100 interacciones) / R$ 599 (300)** |
| Whats Contábil Pro | Envío de documentos con IA | Sí | No | WhatsApp API oficial | **Desde R$ 497/mes** |
| ContDoc, ContadorBot, ZapSinc, Digisac | Salida de guías / cobro de pendientes | Sí | No | WhatsApp | Demo / por volumen |
| Validadores gratis (buscadorncm, contbit, nexocfo, auditor-fiscal en GitHub NT 2025.002-RTC) | — | — | **XML suelto, gratis** | Web | Gratis |
| Meta Business Agent | — | Genérico, sin conocimiento contable | No | WhatsApp nativo | Gratis al inicio |

**Brechas encontradas**
1. **Nadie combina T1+T2+T3**: los bots de WhatsApp no tocan la reforma; los auditores fiscales no hablan con el cliente final.
2. **Recolección entrante completa** (XML + extracto bancario + folha) con checklist por CNPJ y por mes ("falta el extracto de noviembre del Itaú") está poco resuelta: los bots sólo "piden", los capturadores sólo ven XML.
3. **Validar un XML suelto ya es gratis** → el valor no está en el validador sino en el **reporte por cartera**, priorizado y en lenguaje de contador, cruzado con el régimen de cada cliente (DAS vs. Simples híbrido).
4. **Precio**: bots IA arrancan en R$ 399–497 con topes de interacciones; incumbentes cobran por CNPJ o por demo. No hay plan transparente para escritórios de 2–5 personas.
5. **Canal**: los incumbentes son "portal-first", pero el cliente del Simples vive en WhatsApp.

**Ángulos de diferenciación que adopta el MVP**
1. **"Fechamento do mês" por WhatsApp de punta a punta**: cobrar, recibir, clasificar (XML, extracto, folha) y cerrar el checklist por CNPJ/mes. Es la promesa central.
2. **Reporte de reforma por cartera**: valida en lote los XML ya recibidos en T1 y entrega un ranking de "clientes en riesgo" antes de cada cierre. Se reutiliza un validador abierto (evaluar licencia del repo auditor-fiscal) en lugar de construirlo desde cero.
3. **Foco Simples Nacional**: el reporte incluye la lectura DAS vs. híbrido con los datos reales del cliente (lo que e-Auditoria sólo simula).
4. **Precio transparente por empresa cliente activa, sin tope de interacciones**, con plan de entrada por debajo de R$ 399 (propuesta: mínimo R$ 197 hasta 40 empresas, luego ~R$ 4/empresa; validar en pilotos).
5. **Complemento del ERP, no reemplazo**: exportar a Domínio/Questor/Alterdata y a Acessórias/Gestta. Es requisito de entrada (KontaHub y WCP ya integran).
6. **API oficial de Meta + LGPD como argumento de venta** (DPA firmado, datos cifrados, opción de inferencia en Brasil).
7. **Respuestas acotadas y derivación al contador**: el agente sólo responde con datos del sistema (vencimientos, guías) y deriva lo técnico; precisión medible frente al 66% de Questor.

**Amenazas a vigilar**: KontaHub/WCP/ZapSinc pueden sumar validación CBS/IBS rápido; Qive/SIEG pueden sumar WhatsApp; Thomson Reuters puede llevar Domínio IA al cliente final. La defensa es velocidad, nicho Simples y precio transparente.

---

## Decisión de arquitectura: construir por etapas, no elegir una sola vía

| Etapa | Cómo se hace | Costo | Para qué sirve |
|---|---|---|---|
| A. Concierge ("mago de Oz") | El fundador hace el trabajo a mano con WhatsApp Business App + Google Drive + planilla, ayudado por Claude en chat | ~R$ 0–100/mes | Probar el dolor y la disposición a pagar sin escribir código |
| B. MVP liviano (código propio, mínimo) | WhatsApp Cloud API oficial + backend pequeño + LLM + validador determinista | ~R$ 150–400/mes total | Automatizar lo que en A se repitió; atender 10 pilotos |
| C. Producto | Panel web para el contador, multi-escritório, integraciones Domínio/Alterdata/Questor | después del día 90 | Escalar si hay ≥15 pagando |

**Descartado:** APIs no oficiales de WhatsApp (Evolution, Z-API sobre WhatsApp Web) — riesgo de bloqueo del número con datos reales de clientes; y n8n como base del producto — rápido para demo pero frágil para validación de XML y multi-cliente. n8n puede usarse sólo como pegamento en la etapa A si ayuda.

---

## Etapa 0 (días 1–10) — Preparación sin código
1. **Confirmar costo WhatsApp por escrito**: abrir cuenta Meta Business, leer la tabla oficial de precios BR vigente y preguntar a Meta/2 BSPs si los mensajes de servicio de un bot empresarial con IA son gratis dentro de la ventana de 24 h. Es el riesgo #1 del margen.
2. **Estructura de cobro mínima**: consulta pagada (~R$ 300–600) con un contador/abogado brasileño sobre MoR (Paddle) vs. LTDA con socio residente. Para los pilotos gratuitos no hace falta cobrar.
3. **Kit legal LGPD**: plantilla de contrato de operador (DPA) con el escritório + cláusulas estándar ANPD (Res. 19/2024) si se usan LLM fuera de Brasil; alternativa Maritaca (inferencia en Brasil) para el MVP si un piloto lo exige.
4. **Landing en PT-BR** (una página): promesa "seus clientes mandam os documentos no prazo e você recebe as notas já conferidas para CBS/IBS", formulario de piloto, video corto de demo. Costo: dominio + hosting gratis.
5. **Benchmark práctico ("cliente incógnito")**: pedir demo a KontaHub, Whats Contábil Pro, Acessórias y Qive; probar los validadores gratuitos con XML de ejemplo. Registrar qué hacen realmente, tiempos de onboarding y precio cotizado. Costo: sólo tiempo (~6 h).
6. **Lista de prospectos**: escritórios por CNAE 6920-6/01 de los datos abiertos del CNPJ, filtrando 2–30 personas; complementar con LinkedIn y grupos Fenacon/Sescon/CRC.

## Etapa A (días 5–30) — Entrevistas + concierge con 3–5 escritórios
- **25 entrevistas** de 20 min (guion: cómo cobran documentos hoy, cuántas horas/mes, % que llega tarde, cómo se preparan para CBS/IBS, qué software usan, cuánto pagarían). Go: ≥60% pone documentos o CBS/IBS en su top-3 de dolores.
- **Concierge**: 3–5 escritórios dan acceso a 10–20 de sus empresas cliente. El fundador, con un número de WhatsApp Business dedicado, envía recordatorios, recibe documentos, los ordena en Drive por empresa/mes y devuelve una planilla de faltantes. Los XML se revisan con un script local simple + Claude.
- **Medir línea de base**: horas/mes en cobrar documentos, % entregado a tiempo, nº de preguntas repetidas y cuáles son (alimenta el FAQ del agente).
- Entregable: lista priorizada de las 10 tareas más repetidas y 20 preguntas frecuentes reales.

## Etapa B (días 25–60) — MVP automatizado para 10 pilotos
Sólo lo necesario para las tres tareas; nada de panel sofisticado.

**Componentes**
1. **Canal**: WhatsApp Cloud API oficial (directa con Meta, sin BSP al inicio). Un número por escritório o un número compartido con identificación de empresa (decidir según lo aprendido en A; compartido es más barato).
2. **Backend**: TypeScript, funciones serverless (p. ej. Vercel) + Postgres administrado + almacenamiento de archivos privado. Webhook de WhatsApp → cola → procesamiento.
3. **Tarea 1 — Cobro de documentos**: calendario por empresa cliente (qué documento, qué día); recordatorios con **plantillas de utilidad** (R$ 0,035 c/u); recepción de PDF/XML/foto, clasificación con LLM barato (Haiku), guardado por empresa/mes, aviso de faltantes.
4. **Tarea 2 — Dudas y guías**: respuestas desde una base de FAQ por escritório (lo recogido en A) + datos de la empresa (vencimiento DAS, guías que el contador sube). Regla estricta: si no está en la base o es una consulta técnica, **deriva al contador** (cumple el Decreto SAC de acceso humano y evita "prestar servicio contable").
5. **Tarea 3 — Reporte de reforma por cartera**: validación **determinista, no LLM**, reutilizando un validador abierto si la licencia lo permite (NT 2025.002-RTC: grupos IBS/CBS, CST × cClassTrib, alícuotas, totales). El diferencial está encima: validación en lote de todos los XML recibidos, ranking de clientes en riesgo y lectura DAS vs. híbrido para los del Simples. El LLM sólo redacta el resumen legible para el contador.
   - En la Tarea 1, el checklist por CNPJ/mes cubre **XML + extracto bancario (OFX/PDF) + folha**, no sólo notas: es la brecha que nadie cubre.
6. **Salida para el contador**: correo/planilla semanal por empresa (documentos recibidos, faltantes, inconsistencias) + exportación simple (ZIP por empresa/mes). Sin integración con Domínio/Alterdata todavía.
7. **Costos y control**: registrar por escritório nº de mensajes, tokens y costo real; alarma si supera R$ 150/mes.

**Presupuesto estimado del MVP (mensual, 10 pilotos)**: hosting/DB/storage R$ 0–150 (planes gratuitos/bajos), LLM R$ 50–150, plantillas WhatsApp ~R$ 140, dominio/correo R$ 30. **Total ≈ R$ 250–450/mes.** Tiempo de construcción estimado: 3–4 semanas a dedicación parcial.

## Etapa B2 (días 45–75) — Pilotos y conversión
- 10 pilotos gratis de 30 días (incluye a los de concierge). Onboarding de 30 min: cargar empresas cliente, calendario de documentos, FAQ.
- Métricas semanales: ≥50% de empresas cliente responden al agente en 14 días; ≥70% de documentos a tiempo; costo variable ≤R$ 150/escritório; nº de inconsistencias CBS/IBS detectadas que el contador considera útiles.
- Día 30 de cada piloto: probar dos esquemas de precio (A/B entre pilotos): **(a)** planes R$ 490 (≤100 empresas) / R$ 990 (≤300) del informe; **(b)** precio por empresa cliente activa sin tope de interacciones (mínimo R$ 197, ~R$ 4/empresa), pensado para quedar debajo de KontaHub/WCP. Go: **≥6 de 10 pagan** (≥R$ 197 en escritórios chicos, ≥R$ 390 en los de >100 empresas) y ahorro medido ≥20 h/mes.
- En cada entrevista de cierre preguntar qué otra herramienta usan o evaluaron (Acessórias, KontaHub, Qive…) y por qué elegirían esta: confirma o corrige los ángulos de diferenciación.

## Prueba de humo paralela (≤10% del tiempo) — plan B licitaciones
Landing separada + R$ 1.500 de anuncios + demo manual (resumen de un edital del PNCP con Claude). Go del plan B: ≥3% visita→registro y ≥5 cartas de intención.

---

## Riesgos y cómo el MVP los mitiga
- **Precio de mensajes de servicio sube**: diseño con pocos turnos; los documentos se suben por enlace a un portal simple si hace falta; plantillas de utilidad para recordatorios.
- **Error del validador**: determinista y testeado con XML reales anonimizados de los pilotos; el contador siempre revisa.
- **LGPD**: DPA firmado antes de recibir datos, cifrado en reposo, retención limitada, opción de inferencia en Brasil.
- **Baneo/plataforma**: sólo API oficial; número verificado; plantillas aprobadas.

## Verificación (cómo sabremos que funciona)
- **Técnica**: suite de pruebas del validador con ≥50 XML reales/anonimizados (casos correctos y con errores conocidos); prueba de punta a punta enviando un documento por WhatsApp a un número de prueba y viendo que aparece clasificado en la empresa correcta y en el informe semanal.
- **Negocio**: tablero simple (planilla) con las métricas go/no-go de cada etapa; decisión explícita en los días 15, 45, 75 y 90 según los umbrales del informe (≥15 escritórios pagando, retención 30 días ≥85%, CAC ≤R$ 2.000, margen ≥70%).

## Decisiones abiertas (a confirmar al inicio de la ejecución)
- Número de WhatsApp compartido vs. uno por escritório.
- LLM principal: Claude (Haiku/Sonnet) vs. Maritaca para inferencia en Brasil.
- MoR vs. entidad local para empezar a cobrar en el día ~45.
