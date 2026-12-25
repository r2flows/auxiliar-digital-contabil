# Auxiliar Digital — agente de IA para escritórios contábeis (Brasil 2027)

Proyecto para lanzar en 2027 un negocio digital basado en agentes de IA en Brasil. La investigación de mercado eligió como oportunidad principal un **agente para escritórios contábeis** que trabaja por WhatsApp oficial y cubre tres tareas:

1. **Cobrar y recibir documentos** de las empresas cliente (XML de NF-e/NFS-e, extractos, folha), organizarlos por CNPJ y mes y avisar lo que falta.
2. **Responder dudas de rutina y entregar guías** (vencimiento del DAS, segunda vía), derivando al contador todo lo técnico.
3. **Conferir las notas para la reforma tributaria (CBS/IBS)** y entregar un informe de la cartera con los clientes que necesitan atención primero.

El catalizador: en **enero de 2027 la CBS empieza a cobrarse y PIS/Cofins se extinguen**; hasta 2033 conviven dos sistemas de impuestos.

## Estado

Etapa 0 del plan de MVP (preparación sin código): landing y guion de entrevistas listos; pendientes la confirmación de precios de WhatsApp, la estructura legal y las primeras entrevistas.

## Contenido

| Archivo | Qué es |
|---|---|
| [reports/Agentes de IA en Brasil 2027.md](reports/Agentes%20de%20IA%20en%20Brasil%202027.md) | Informe de mercado (español): 23 oportunidades puntuadas, top 3 con tesis de negocio, plan de 90 días |
| [reports/Agentes de IA no Brasil 2027.md](reports/Agentes%20de%20IA%20no%20Brasil%202027.md) | Mismo informe en portugués, con una explicación simple de la reforma tributaria |
| [reports/Plan MVP auxiliar contable.md](reports/Plan%20MVP%20auxiliar%20contable.md) | Plan del MVP: benchmark de competidores, diferenciación, arquitectura por etapas y pruebas de bajo costo |
| [mvp/landing/index.html](mvp/landing/index.html) | Landing en PT-BR para captar escritórios piloto (configurar nombre, WhatsApp y endpoint del formulario al final del archivo) |
| [mvp/guion-entrevistas.md](mvp/guion-entrevistas.md) | Mensajes de prospección, guion de entrevista de 20 min, ficha de registro y consolidado go/no-go |
| [research_notes/](research_notes/) | Notas de investigación con fuentes (macro y regulación, ecosistema, demanda por vertical, unit economics) |

## Despliegue

- **Landing (Railway):** https://landing-production-a1851b16.up.railway.app — proyecto Railway `auxiliar-digital-contable-br`, servicio `landing` (Caddy, ver [mvp/landing/Dockerfile](mvp/landing/Dockerfile)). Para redesplegar: `cd mvp/landing && railway up --service landing --ci`.
- **Backend del MVP (Etapa B, Railway):** https://backend-production-1005ea25.up.railway.app — recibe los mensajes del Sandbox de Kapso, archiva documentos, lleva el checklist, valida CBS/IBS, conversa con Claude e informa al contador. Detalles en [backend/README.md](backend/README.md).
- **Agente de prueba anterior (Kapso, desactivado):** [mvp/kapso/](mvp/kapso/) contiene el prompt, la base FAQ y `deploy_agent.py`, que crea un workflow con nodo agente y lo conecta a un número de WhatsApp vía la API de Kapso. Requiere en `.env` (no versionado) `KAPSO_API_KEY_CONTABIL` y `KAPSO_PHONE_NUMBER_ID_CONTABIL` de un proyecto Kapso dedicado. Primero `python3 -I mvp/kapso/deploy_agent.py` (simulación) y luego `--apply`.
  - **Estado actual (prueba):** workflow `auxiliar-digital-teste` activo en el **Sandbox de WhatsApp de Kapso** (+56 9 2040 3095), dentro de un proyecto Kapso existente. Se desplegó con `python3 -I mvp/kapso/deploy_agent.py --key-var KAPSO_API_KEY --phone 597907523413541 --apply`. Para probarlo, unirse al Sandbox desde el panel de Kapso y escribirle al número.

## Ver la landing localmente

```bash
python3 -m http.server 8765 --directory mvp/landing
```

Luego abrir http://localhost:8765.

## Advertencias

- Las cifras provienen de fuentes públicas a diciembre de 2026, muchas a través de prensa o resúmenes; las estimaciones propias están marcadas como tales.
- Nada de esto es asesoría contable, legal o tributaria.
