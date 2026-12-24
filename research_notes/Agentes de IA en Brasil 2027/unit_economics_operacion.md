# Unit economics y operación de un negocio de agentes de IA vendiendo a Brasil (2027), incluido fundador remoto (p. ej. desde Chile)

Research date: 24 Dec 2026. **Exchange rate used: US$1 = R$5.70** (PTAX venda moved between about R$5.68 and R$5.79 in mid/late Dec 2026: R$5.7407 on 11-Dec, R$5.6759 on 21-Dec; Focus median for end-2026 is R$5.60) — [Mixvale PTAX 22-12-2026](https://www.mixvale.com.br/2026/12/22/dolar-hoje-cotacao-esta-em-r-567-veja-a-ptax-do-banco-central-22-12-2026/); [Brasil61, 16-Dec-2026](https://brasil61.com/n/preco-do-dolar-fecha-em-r-5-77-e-euro-encerra-a-r-6-15-bras2617642.amp). Search snippets disagreed slightly on daily values, so check the official BCB series.

Scope note: I hit the tool-call budget before covering every sub-topic. Gaps are listed explicitly below: official OpenAI/Gemini rate cards, Twilio BR numbers, Asaas/Pagar.me/Iugu fees, dLocal/EBANX, Brazil-specific churn/CAC data, and accountant-channel economics.

---

## 1. Costo por interacción: LLM APIs, WhatsApp, voz

### Takeaway
LLM cost per WhatsApp customer-service conversation is now tiny compared with WhatsApp template fees and human labour. It runs from fractions of a US cent (Claude Haiku 5.5, Maritaca S5/Sabiazinho, GPT-5 mini) to about US$0.04–0.05 on a frontier mid-tier model (Sonnet 5.6). In Brazil the per-message WhatsApp marketing fee (R$0.32 ≈ US$0.056) is the larger variable cost for outbound use. Voice agents cost about US$0.07–0.31 per minute all-in.

### Cited Findings

**Anthropic Claude (official pricing page, read 24-Dec-2026; USD per million tokens, input/output):**
- Claude Haiku 5.5 (prompts ≤100k tokens): $0.10 / $0.50; cache hit $0.01; batch $0.05 / $0.25. Prompts over 100k cost $0.50 / $2.50 — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Claude Haiku 4.5: $1 / $5 — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Claude Sonnet 5.5 / 5.6: $2 / $10, with cache hits at $0.10 (0.05x). Sonnet 5 is also $2 / $10: the introductory price became standard, and the increase to $3/$15 planned for 1-Sep-2026 "will not occur" — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Claude Opus 5.5 / 5.6: $4 / $20. Fable 5.2: $8 / $40 — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Batch API gives a 50% discount. The 5-min cache write costs 1.25x input and the 1-h write 2x. US-only inference (`inference_geo: "us"`) costs 1.1x — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Claude 4.7+ models use a new tokenizer that yields about 30% more tokens for the same text, which matters when comparing cost per conversation across vendors — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Tool use adds about 285–500 system-prompt tokens per request, depending on the model — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Managed Agents add $0.08 per session-hour of running time on top of tokens — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Billing is in USD by credit card, with no free tier and a $5 minimum credit purchase — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing.md)

**OpenAI / Google (third-party aggregators only; official pages not verified):**
- GPT-5 mini: $0.25 input / $2.00 output per M tokens, per several aggregators (one says verified 7-Jun-2026) — [aicostcheck](https://aicostcheck.com/compare/gemini-3-6-flash-vs-gpt-5-mini); [anotherwrapper](https://anotherwrapper.com/tools/llm-pricing/gpt-5-mini-2025-08-07/gemini-3.7-flash)
- Gemini 3.6 Flash: sources conflict. One says $1.50 / $7.50 ([Hashnode](https://hashnode.com/blog/gemini-api-pricing-2026)); another says $0.75 / $3.75 ([futureagi](https://futureagi.com/models/compare/gemini-3-6-flash-vs-gpt-5-mini/)). Gemini 3.7 Flash is listed at $0.75 / $3.75 ([anotherwrapper](https://anotherwrapper.com/tools/llm-pricing/gpt-5-mini-2025-08-07/gemini-3.7-flash)). Gemini 2.5 Flash is $0.30 / $2.50 and 2.0 Flash-Lite $0.075 / $0.30 — [aicostcheck](https://aicostcheck.com/compare/gemini-2-5-flash-vs-gpt-5-mini)

**Maritaca AI (Brazilian; official pricing page, prices in R$ per M tokens):**
- S5: R$0.50 input / R$2.50 output. Sabiazinho-4: R$1 / R$4. Sabiá-4: R$5 / R$20. Sabiá-4 Thinking: R$5 / R$40 — [Maritaca pricing](https://www.maritaca.ai/en/pricing)
- At R$5.70/US$, S5 ≈ $0.09 / $0.44 and Sabiá-4 ≈ $0.88 / $3.51. (The page's own conversion used R$5.14.) — [Maritaca pricing](https://www.maritaca.ai/en/pricing)
- Standard inference runs 100% in Brazil. "br-sp" versions with national-territory data residency cost 30% more. Night and batch use gets up to 50% off. Billing in BRL is an advantage for a Brazilian entity, since it avoids FX and the import-of-services tax on a foreign vendor — [Maritaca pricing](https://www.maritaca.ai/en/pricing)
- Older listing: Sabiá-3 at US$1 / $2 per M (probably superseded) — [Maritaca site](https://maritaca.ai/en)
- The API is compatible with the OpenAI SDK and offers a 1M-token context on S5 — [Maritaca API](https://www.maritaca.ai/en/api)

**WhatsApp Business Platform, Brazil:**
- Meta moved to per-message pricing on 1-Jul-2025. Categories are marketing, utility, authentication and service. Meta may change rates only on the first day of a quarter, with notice — [Meta developer docs](https://developers.facebook.com/docs/whatsapp/pricing)
- Brazil is billed in BRL (rate card effective 1-Oct-2026): marketing **R$0.3217**, utility **R$0.0350**, authentication **R$0.0350** per message. Utility and authentication have volume tiers with discounts of up to 25% (R$0.0263); marketing has no tiers — [ChatMaxima Brazil rate card](https://chatmaxima.com/whatsapp-api-pricing/brazil/)
- USD equivalent at R$5.70: marketing ≈ US$0.056, utility/auth ≈ US$0.0061. An older USD card put Brazil at $0.0625 marketing and $0.0068 utility/auth — [Whautomate](https://whautomate.com/whatsapp-business-api-pricing-brazil)
- **Conflict on service messages:** Meta's model makes service (user-initiated, inside the 24-h window) replies free ([Whautomate](https://whautomate.com/whatsapp-business-api-pricing-brazil); [Meta docs](https://developers.facebook.com/docs/whatsapp/pricing)). ChatMaxima's Oct-2026 table instead lists "Service R$0.0350, first 1,000 free per phone number monthly" ([ChatMaxima](https://chatmaxima.com/whatsapp-api-pricing/brazil/)). TechCrunch reported a $0.0625 charge per "non-template message" in Brazil from 11 March, possibly tied to AI-chatbot/third-party traffic ([TechCrunch](https://techcrunch.com/?p=3099928)). The writer should flag this as unresolved and material for inbound-AI-agent margins.
- Another third-party source gives ranges of R$0.31–0.38 for marketing and R$0.04–0.05 for utility, but R$0.15–0.19 for authentication, which conflicts with the R$0.035 above — [Messagecentral](https://www.messagecentral.com/blog/whatsapp-business-api-pricing-brazil)
- BSP fees sit on top of Meta's charges — [Whautomate](https://whautomate.com/whatsapp-business-api-pricing-brazil)

**Voice agents (per minute):**
- Retell AI: usage-based at about $0.07–0.31 per minute depending on voice and LLM. Voice engine from $0.015/min (Retell/Cartesia/OpenAI voices), ElevenLabs voices about $0.04/min. Knowledge base add-on +$0.005/min — [CloudTalk on Retell pricing](https://www.cloudtalk.io/blog/retell-ai-pricing/); [Retell blog](https://retellai.com/blog/ai-voice-agent-pricing-full-cost-breakdown-platform-comparison-roi-analysis)
- Vapi: $0.05/min orchestration fee only. STT, TTS, LLM and telephony are passed through, so the all-in total is several times higher — [Zeeg guide](https://zeeg.me/en/blog/post/ai-voice-agent-pricing-guide); [ElevenLabs blog](https://elevenlabs.io/blog/vapi-alternatives)
- ElevenLabs Agents: about $0.08/min after included minutes, plans from $6/month, LLM billed separately (about $0.003/min with Gemini 2.5 Flash) — [ElevenLabs blog](https://elevenlabs.io/blog/vapi-alternatives); [Hackceleration index](https://hackceleration.com/labs/pricing-index/ai-voice-agent-pricing)

### Inferences
- **Illustrative cost per WhatsApp support conversation** (my assumption: about 10 turns, a 3–4k-token cached system prompt plus tools, about 40k cumulative input tokens of which about 30k are cache hits, about 2k output tokens):
  - Claude Haiku 5.5: 10k×$0.10 + 30k×$0.01 + 2k×$0.50 per M ≈ **US$0.0023 (≈R$0.013)**
  - Claude Sonnet 5.6: 10k×$2 + 30k×$0.10 + 2k×$10 per M ≈ **US$0.043 (≈R$0.25)**
  - Maritaca S5: ≈ R$0.03 if uncached
  - GPT-5 mini: ≈ US$0.014 uncached
  - Add about 30% if using a Claude 4.7+ tokenizer measured against older estimates.
- At 2,000 conversations a month, LLM cost runs about R$26 on Haiku-class models to R$500 on Sonnet-class models. Outbound marketing templates (R$0.32 each) and BSP fees can easily exceed that, so pricing should pass through or cap template volume.
- A hybrid router (cheap model by default, escalating to a stronger model on complex turns) keeps LLM cost well below 5% of a R$500–1,000/month ticket.
- Voice runs about US$0.10–0.20/min all-in, or R$0.57–1.14/min. A 3-min call costs about R$2–3.5, so voice must be priced per minute or in bundles.

### Gaps
- Official OpenAI and Google pricing pages were not fetched. The Gemini Flash figures conflict.
- Open-weight hosting prices (Together, Groq, Fireworks, DeepInfra for Llama/Qwen/DeepSeek) were not researched.
- Twilio Brazil numbers and BR telephony per-minute rates were not found. Note that Brazilian DIDs typically require local documentation; this is unverified.
- No empirical benchmark of tokens per customer-service conversation was found. The figures above are my assumptions.
- The WhatsApp service-message charge for AI-agent traffic is unresolved (see conflict above). Meta volume-tier thresholds are not given.

---

## 2. Precios que pagan las PyMEs brasileñas (SaaS, chatbots, ERPs) y fees de implementación

### Takeaway
Brazilian SMB ERPs start at about R$50–60/month (Bling) and R$300–350/month (Omie, Conta Azul), scaling with revenue. AI/WhatsApp agent offerings cluster at R$99–1,200/month. Agencies charge setups of about R$500–5,000, with at least one public example at R$990/month plus R$990 setup.

### Cited Findings
- Bling: plans from about R$50–60/month (Cobalto about R$60, Sept-2026 survey), tiered by marketplace/API orders. Bling announced a price update on 13-Feb-2026 — [Serasa Experian comparison](https://www.serasaexperian.com.br/conteudos/plataformas-gestao-financeira-melhor-custo-beneficio/); [Bling blog](https://blog.bling.com.br/atualizacao-valores-planos-bling/)
- Omie: priced by monthly gross-revenue band. ERP Padrão from R$339/month and Multivarejo from R$468/month (Dec-2026 guide); another survey cites R$309 — [Omie preços](https://www.omie.com.br/precos/index.md); [Serasa](https://www.serasaexperian.com.br/conteudos/plataformas-gestao-financeira-melhor-custo-beneficio/)
- Conta Azul: MEI from about R$159.90–179.90/month, Essencial from about R$269.90 (quarterly), Controle from R$349.90/month — [Conta Azul planos](https://contaazul.com/planos/)
- WhatsApp AI agent for SMBs: a 2026 guide estimates R$99–1,200/month all-in for 1,000–5,000 conversations a month. Some vendors charge setup of R$500–5,000 and others charge none — [SocialHub](https://www.socialhub.pro/blog/quanto-custa-chatbot-whatsapp-2026/)
- Agentei (São Paulo agency): from R$990/month with no lock-in, setup R$990 (waived for the first 10 clients), via a directory citing the agency site — [Reportei directory](https://reportei.com/agencias/agentei/)
- BSP model: fixed monthly fee plus pass-through of Meta fees — [SocialHub](https://www.socialhub.pro/blog/quanto-custa-chatbot-whatsapp-2026/)
- Meta launched its own "Business AI / Meta Business Agent" agentic tool for SMBs on WhatsApp Business in Feb-2026. This is a competitive and free-tier threat — [Forbes Brasil](https://forbes.com.br/forbes-tech/2026/02/whatsapp-business-lanca-ia-agentica-para-pmes/); [Zenvia](https://zenvia.com/blog/meta-business-agent/)

### Inferences
- An SMB's ERP spend (R$60–350) anchors willingness to pay. A narrow AI agent priced at R$300–1,000/month competes with the cost of a part-time attendant: about R$2,000+/month with encargos. This minimum-wage comparison is my inference and not sourced here.
- Meta's native agent will commoditise basic FAQ bots. Value must come from integrations (ERP/CRM, scheduling, Pix collection) and vertical know-how.

### Gaps
- Official current price pages for Bling and Conta Azul tiers were not fully verified, and the numbers vary by billing cycle.
- No survey-based data on average setup fees across Brazilian AI agencies was found. Only anecdotal vendor and agency figures are available.
- CRM (RD Station, Kommo, Ploomes) pricing was not researched.

---

## 3. Benchmarks SaaS PyME (churn, CAC, payback, canal contadores)

### Takeaway
I found no reliable Brazil-specific SMB SaaS benchmark with churn, CAC or payback figures. Global proxies: SMB-heavy logo churn is about 4% a month, and median CAC payback is about 16 months overall and about 11 months for ACV under US$5k.

### Cited Findings
- Median B2B SaaS CAC payback in 2025 was 16 months (198 companies, interquartile range 10–24), down from 18. For ACV under US$5k the median was about 11 months — [Aleph × Benchmarkit 2026 takeaways](https://www.getaleph.com/blog/2026-saas-benchmarks-takeaways)
- Median gross revenue retention fell from 88% to 84% in 2025 (342 companies) — [Aleph](https://www.getaleph.com/blog/2026-saas-benchmarks-takeaways)
- Monthly logo churn is about 4.1% for SMB-heavy businesses and 1.3% for mid-market (ChartMogul data via an aggregator; verify against the original) — [Voxbooster](https://www.voxbooster.com/pt-BR/blog/saas-churn-statistics-2026/)
- Brazil, Customer Report Brasil 2026 (382 respondents): 71% expect Customer Success to reduce churn, 60% don't know their CS spend, and 36% don't track NRR — [Monitor Mercantil](https://monitormercantil.com.br/alta-rotatividade-de-clientes-pressiona-empresas-de-saas-e-acelera-uso-de-ia-para-prever-cancelamentos/)

### Inferences
- For planning, assume 3–5% monthly logo churn for Brazilian micro and small businesses. This is the global SMB proxy; Brazilian SMB mortality and price sensitivity likely push it to the upper end, though that is unverified.
- With a R$500/month ticket, about 70% gross margin and a 12-month payback target, the allowable CAC is about R$4,200.

### Gaps
- No Brazilian data on CAC by channel (Meta Ads, Google), and none on SaaSholic, Distrito or ABStartups numbers.
- Accountant/reseller channel economics were not researched in this pass: typical revenue share, how Omie and Conta Azul run accountant partner programmes. Conta Azul's "Conta Azul Mais/Domínio" for accountants exists ([contaazul.com/mais/dominio](https://contaazul.com/mais/dominio)), but terms were not reviewed.

---

## 4. Setup legal/operativo para extranjero; cobros; NFS-e

### Takeaway
A founder abroad can sell to Brazilian companies without a Brazilian entity, by exporting services from a Chilean or other foreign company. However, the Brazilian B2B client then bears import-of-services taxes: IRRF 15% (25% for tax havens), plus CIDE 10%, PIS/COFINS-Importação 9.25% and ISS 2–5% depending on characterisation. That is roughly 25–40%+ in extra cost and a major sales friction. A Brazilian LTDA needs a CPF, a resident attorney-in-fact (procurador) and an RDE-IED registration at the BCB. It **cannot use Simples Nacional if it has a non-resident partner.** A Merchant of Record such as Paddle supports Pix and Pix Automático without a local entity.

### Cited Findings

**Selling from abroad (import of services from the client's side):**
- The Receita (SC Cosit 107/2023) treats software-licence remittances as royalties for IRRF at 15%, or 25% for favoured-tax jurisdictions. It treats them as services for PIS/COFINS-Importação (1.65% + 7.6%), and CIDE also applies — [EY tax alert](https://assets.ey.com/content/dam/ey-sites/ey-com/pt_br/topics/tax-alert/ey-tax-alert-19-04-23.pdf); [Migalhas](https://www.migalhas.com.br/depeso/391165/tributacao-na-importacao-de-servicos-de-software)
- CIDE is 10% on technology and technical-service payments. ISS-Importação is 2–5% depending on the municipality, withheld by the Brazilian client — [Ledware Jul-2026](https://www.ledware.com.br/2026/07/09/importacao-servicos-pis-cofins-irrf-cide-iss/); [Contábeis](https://www.contabeis.com.br/artigos/3014/impostos-pagos-na-importacao-de-servicos/)
- One source describes the cumulative burden as above 40% — [Ledware](https://www.ledware.com.br/2026/07/09/importacao-servicos-pis-cofins-irrf-cide-iss/)
- TRF3 (Apr-2025) allowed ISS to be excluded from the PIS/COFINS-Importação base. This is a regional ruling only — [TRF3 via tagteam](https://tagteam.harvard.edu/hub_feeds/3884/feed_items/13508479/content)
- Brazil and Chile have a double-tax treaty; whether it reduces IRRF on services or royalties was not verified (see Gaps).

**Brazilian LTDA with a foreign partner:**
- A CPF is required for the foreign partner and can be obtained at a Brazilian consulate or through a procurador — [Contabilizei Guia 2026](https://www.contabilizei.com.br/contabilidade-online/abertura-de-empresa-por-estrangeiro-no-brasil)
- A non-resident partner must appoint a resident procurador (Brazilian or resident foreigner) who receives citations and deals with the RFB and BCB. Foreign capital must be registered with the BCB (RDE-IED) after incorporation. Sworn translations and legalised power of attorney are needed, but the partner need not travel — [Contabilizei](https://www.contabilizei.com.br/contabilidade-online/abertura-de-empresa-por-estrangeiro-no-brasil)
- **Conflict:** some sources say a non-resident cannot be the administrador ([Migalhas](https://www.migalhas.com.br/depeso/349030/participacao-de-socio-estrangeiro-em-empresa-brasileira)). A 2026 article says non-residents may be administrators "since 2021" ([Contabilizei](https://www.contabilizei.com.br/contabilidade-online/abertura-de-empresa-por-estrangeiro-no-brasil)); the 2021 legal change was not confirmed in an official source. Confirm with the Junta Comercial or DREI.
- **A company with a non-resident foreign partner cannot opt into Simples Nacional** — [Contabilizei](https://www.contabilizei.com.br/contabilidade-online/abertura-de-empresa-por-estrangeiro-no-brasil)

**Merchant of Record / gateways:**
- Paddle: Pix can be enabled in checkout with "no need to establish a local entity or sign up for any merchant accounts" — [Paddle developer docs – Pix](https://developer.paddle.com/concepts/payment-methods/pix). Paddle Billing added Pix Automático for recurring subscriptions in 2026 — [Paddle changelog](https://developer.paddle.com/changelog/2026/pix-automatico.md); [The Paypers](https://thepaypers.com/payments/news/paddle-billing-adds-pix-automatico-for-brazilian-payments)
- Paddle's Brazil page claims MoR tax compliance and "30+ payment methods, including Pix Automático". It does not state boleto support, Brazil-specific fees, or whether it issues a Brazilian nota fiscal — [Paddle Brazil](https://www.paddle.com/billing/brazil)
- A third-party guide says Paddle registers, collects and remits taxes under the CBS/IBS framework. This is unverified — [ParityDeals](https://www.paritydeals.com/blog/best-payment-gateways-brazil-2026/)
- Nexway also markets accepting Pix without a local entity — [Nexway](https://www.nexway.com/digital-commerce/accept-pix-brazil-without-local-entity/)

**NFS-e (national standard):**
- LC 214/2025 (art. 62) requires municipalities to allow the national-standard NFS-e from 1-Jan-2026, processed in the Ambiente de Dados Nacional (ADN) — [Seu Dinheiro](https://www.seudinheiro.com/2026/seu-negocio/nfs-e-em-padrao-nacional-o-que-e-e-como-funciona-a-nota-fiscal-de-servicos-obrigatoria-em-2026-cbcb/); [Thomson Reuters](https://www.thomsonreuters.com.br/pt/tax-accounting/onesource-mastersaf/blog/nfs-e-reforma-tributaria.html)
- NT SE/CGNFS-e 009 added IBS/CBS fields to the layout — [gov.br/nfse NT 009](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/nt-009-se-cgnfse-v1-02.pdf); [Machado Meyer](https://www.machadomeyer.com.br/pt/inteligencia-juridica/publicacoes-ij/tributario-ij/nota-tecnica-009-26-atualiza-o-leiaute-da-nfs-e-na-reforma-tributaria)
- **Conflicting dates for mandatory IBS/CBS fields:**
  - Regular-regime services, 1-Oct-2026; specific cases, 1-Dec-2026; Simples via Emissor Nacional, 1-Nov-2026 — [Thomson Reuters](https://www.thomsonreuters.com.br/pt/tax-accounting/onesource-mastersaf/blog/nfs-e-reforma-tributaria.html)
  - Simples optants who chose to show IBS/CBS separately in the Sept-2026 window: 1-Jan-2027 — [Contábeis](https://www.contabeis.com.br/noticias/79499/nfs-e-compliance)
  - Belo Horizonte: 3-Aug-2026 for regular-regime companies — [PBH](https://prefeitura.pbh.gov.br/fazenda/bhiss)

### Inferences
- **Option A (sell from Chile, invoice in USD):** works for larger Brazilian clients with tax departments. For SMBs (Simples optants) the withholding and gross-up mechanics on a remessa are prohibitive, and many SMBs pay by Pix or boleto, not international wire or card.
- **Option B (MoR, e.g. Paddle with Pix):** fastest route for self-serve SaaS subscriptions. It removes entity, gateway and tax-collection work, but whether a Brazilian nota fiscal is issued (which B2B clients may require for deductibility) and how withholding is handled for B2B is not confirmed. MoR fees are typically about 5% + fixed (not verified here for Brazil).
- **Option C (Brazilian LTDA):** a non-resident partner forfeits Simples Nacional, forcing Lucro Presumido (my inference: roughly 11–16% federal plus ISS on services, not sourced here). The alternatives are a Brazilian-resident partner holding the majority/admin role or the founder obtaining residence. LTDA plus a local gateway (Asaas, Pagar.me, Mercado Pago, Stripe BR) gives Pix, boleto, cards and NFS-e, and is the most credible option for agency-style services with setup fees.
- Since the CBS/IBS transition began in 2026, NFS-e software must support the IBS/CBS fields. Use a gateway or ERP (Asaas, Omie, Conta Azul) that issues NFS-e automatically.

### Gaps
- Fees and requirements for Asaas, Pagar.me, Iugu, Mercado Pago and Stripe Brazil (CNPJ requirement, MDR %, Pix fees) were not researched.
- dLocal and EBANX B2B SaaS support was not found.
- Lemon Squeezy Brazil and Pix support was not checked.
- Employer-of-record providers (Deel, Remote) for Brazil were not researched.
- Whether the Brazil–Chile tax treaty reduces IRRF on service fees or royalties was not verified.
- Whether Paddle issues a Brazilian NFS-e or how it treats B2B withholding is unknown.

---

## 5. Régimen tributario para pequeña empresa tech (Simples Nacional, Fator R, reforma)

### Takeaway
Software and tech services fall under Simples Anexo III, starting at 6%, when the Fator R (12-month payroll ÷ 12-month revenue) is at least 28%. Otherwise they fall under Anexo V, starting at 15.5%. 2026 tables are unchanged by the reform, but from 2027 CBS replaces PIS/COFINS and Simples companies may opt to collect IBS/CBS separately so B2B clients can take credits.

### Cited Findings
- Fator R = payroll (including pró-labore) over the last 12 months ÷ gross revenue over the last 12 months. At 28% or more, services go to Anexo III; below that, to Anexo V. It is recalculated monthly — [Agilize 2026](https://agilize.com.br/artigos/tabela-anexos-simples-nacional-2026/); [Jornal Contábil](https://www.jornalcontabil.com.br/noticia/fator-r-do-simples-nacional-o-que-e-e-como-funciona-2/)
- Anexo III effective rates range from 6% to 33% (top band nominal); Anexo V from 15.5% to 30.5% — [Agilize](https://agilize.com.br/artigos/tabela-anexos-simples-nacional-2026/)
- 2026 tables remain the same as 2025 despite the reform — [Agilize](https://artigos.agilize.com.br/tabela-simples-nacional-anexos-aliquotas/); [Conta Azul blog](https://contaazul.com/blog/tabela-simples-nacional-completa/)
- Simples optants had a window in Sept-2026 to choose separate IBS/CBS collection, with NFS-e fields mandatory for them from 1-Jan-2027 — [Contábeis](https://www.contabeis.com.br/noticias/79499/nfs-e-compliance)
- A company with a non-resident foreign partner cannot opt into Simples — [Contabilizei](https://www.contabilizei.com.br/contabilidade-online/abertura-de-empresa-por-estrangeiro-no-brasil)

### Inferences
- A solo-founder AI agency that pays a pró-labore of at least 28% of revenue stays in Anexo III, at about 6% on the first band (revenue up to R$180k over 12 months). This is a strong reason for a structure with a Brazilian-resident partner, or for the founder to obtain residency.
- From 2027 (CBS at full rate, IBS phase-in through 2033), B2B clients on the regular regime will prefer suppliers whose invoices carry creditable IBS/CBS. Simples suppliers that do not opt to collect separately become less competitive for those clients.

### Gaps
- The official LC 123 tables and the exact 2027 CBS/IBS rates for Simples optants were not fetched. The full Anexo III/V band table (thresholds and deductions) needs to come from an official source.
- Lucro Presumido rates for services were not sourced.

---

## 6. LGPD para un operador de datos (encarregado, transferencia internacional)

### Takeaway
An AI-agent vendor processing its clients' customer data is usually an operador (processor). Small agents (ME/EPP/startups) are exempt from appointing an encarregado under Res. CD/ANPD 2/2022, but must keep a communication channel and lose the exemption for high-risk processing. Sending data to foreign LLM APIs (US-based Anthropic/OpenAI/Google) is an international transfer, which since 23-Aug-2025 requires ANPD standard contractual clauses (Res. 19/2024) or another valid mechanism.

### Cited Findings
- Res. CD/ANPD 2/2022 defines small processing agents (microempresas, EPP, startups and others) acting as controller or processor. Art. 11 exempts them from appointing an encarregado, but they must provide a communication channel with data subjects and the ANPD. Voluntary appointment counts as good governance (art. 52 §1 IX LGPD) — [Resolução CD/ANPD nº 2/2022](https://www.gov.br/palmares/pt-br/midias/arquivos-menu-acesso-a-informacao/legislacao/resolucao-cd-anpd-n2-2022.pdf); [Mattos Filho](https://www.mattosfilho.com.br/unico/resolucao-lgpd-agentes/)
- The exemption does not apply to agents doing high-risk processing, does not exempt them from other LGPD duties, and the ANPD can revoke flexibilities — [Mattos Filho](https://www.mattosfilho.com.br/unico/resolucao-lgpd-agentes/); [Mayer Brown](https://www.mayerbrown.com/-/media/files/perspectives-events/publications/2022/02/regulation-for-the-application-of-the-general-data-protection-law-lgpd-for-small-business-data-processing-agents/legal-update--regulamento-agentes-de-pequeno-porte.pdf)
- Res. CD/ANPD 19/2024 (international transfers) was published 23-Aug-2024. It gave 12 months, until 23-Aug-2025, to incorporate the ANPD standard contractual clauses into contracts — [Migalhas](https://www.migalhas.com.br/depeso/414728/anpd-regulamenta-transferencia-internacional-de-dados-impactos); [Mayer Brown Aug-2025](https://www.mayerbrown.com/pt/insights/publications/2025/08/end-of-grace-period-implementation-of-brazils-standard-contractual-clauses-in-international-transfers-of-personal-data)
- Failure to incorporate the clauses can trigger ANPD enforcement. Alternatives are specific clauses (requiring ANPD prior approval) and binding corporate rules — [Migalhas Quentes](https://www.migalhas.com.br/quentes/449475/envio-de-dados-ao-exterior-entra-no-radar-fiscalizatorio-da-anpd)
- Official clause text: Anexo II of the regulation. Sources differ on whether there are 24 or 25+ clauses — [ANPD RTID annex](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/documentos/rtid_anexo_1_d.pdf); [ANPD International Data Transfer](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/international-affairs)
- Maritaca offers 100% in-Brazil inference and an optional br-sp residency tier at +30%, which avoids an international transfer for LLM inference — [Maritaca pricing](https://www.maritaca.ai/en/pricing)

### Inferences
- A founder in Chile accessing Brazilian personal data is itself an international transfer (Brazil to Chile). Chile has no ANPD adequacy decision as far as found (unverified), so the standard clauses are needed between the Brazilian client (controller) and the foreign vendor. They are also needed down the chain to US LLM providers (sub-processors).
- Conversational AI on customer data, especially health or financial data, or automated decisions, may count as "high-risk", which removes the small-agent exemption. Appointing an encarregado (an outsourced DPO-as-a-service) is a cheap mitigation and a sales asset.
- A Brazil-hosted model (Maritaca) or US providers' regional or data-residency options can be marketed as an LGPD differentiator.

### Gaps
- Whether the ANPD has issued adequacy decisions (EU, Chile or others) as of Dec-2026 was not checked.
- Enforcement actions after Aug-2025 regarding the standard clauses were not found.
- The ANPD's 2024 encarregado regulation (Res. 18/2024) details were not reviewed.
