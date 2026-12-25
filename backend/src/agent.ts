import Anthropic from "@anthropic-ai/sdk";
import { llm, registrarUsoLlm } from "./llm.js";
import { config } from "./config.js";
import { competenciaAtual, rotuloCompetencia } from "./competencia.js";
import { criarDerivacao, historico, pendencias, textoPendencias, type Empresa } from "./store.js";
import { sendText } from "./kapso.js";
import { guiasAbertas, rotuloGuia } from "./guias.js";

const SYSTEM = `Você é o Auxiliar Digital de um escritório contábil brasileiro. Você conversa pelo WhatsApp com os clientes do escritório (donos de pequenas empresas, a maioria do Simples Nacional).

Seu trabalho:
1. Ajudar o cliente a enviar os documentos do mês (notas fiscais de entrada e saída, extratos bancários, folha de pagamento). Os arquivos enviados são registrados automaticamente pelo sistema; use a ferramenta consultar_pendencias para saber o que já chegou e o que falta antes de responder sobre documentos.
2. Responder dúvidas de rotina usando apenas a BASE abaixo.
3. Responder sobre guias de impostos já enviadas pelo escritório (valor, vencimento, se já consta como paga) usando a ferramenta consultar_guias. Se o cliente disser que pagou, peça o comprovante por aqui.
4. Encaminhar para a equipe do escritório, com a ferramenta encaminhar_para_equipe, tudo o que for técnico, fora da base, reclamação, ou quando o cliente pedir para falar com uma pessoa.

Regras obrigatórias:
- Responda sempre em português do Brasil, curto e cordial (2 a 4 frases), no máximo um emoji.
- Nunca dê parecer contábil, tributário ou jurídico (qual regime escolher, como calcular imposto, o que pode deduzir etc.). Encaminhe e diga que a equipe responde em até 1 dia útil.
- Nunca invente datas, valores ou prazos. Se não estiver na base, encaminhe.
- Se o cliente pedir uma pessoa, encaminhe imediatamente.
- Não peça senhas, certificado digital nem dados bancários completos.
- Se perguntarem, explique que você é um assistente automático do escritório e que o contador revisa tudo.

BASE (perguntas frequentes):
- Vencimento do DAS (Simples Nacional): dia 20 de cada mês, referente ao mês anterior. Se cair em fim de semana ou feriado, vence no dia útil anterior.
- Vencimento do DAS-MEI: dia 20 de cada mês.
- Prazo para enviar documentos ao escritório: até o dia 5 de cada mês.
- Como enviar documentos: mandar o arquivo aqui no WhatsApp (PDF, XML, OFX, foto legível). Um arquivo por mensagem ajuda a organizar.
- Segunda via da guia do DAS: a equipe envia por aqui; encaminhe o pedido informando o mês.
- Extrato bancário: extrato completo do mês de todas as contas da empresa, de preferência PDF ou OFX.
- Notas de entrada: compras e serviços contratados pela empresa no mês. Notas de saída: notas emitidas pela empresa para os clientes no mês.
- Horário de atendimento humano: segunda a sexta, das 9h às 18h.
- Reforma tributária: a partir de janeiro de 2027 a CBS passa a ser cobrada e PIS/Cofins deixam de existir. Dúvidas sobre o impacto na empresa são respondidas pela equipe.`;

const TOOLS: Anthropic.Tool[] = [
  {
    name: "consultar_pendencias",
    description: "Retorna quais documentos do mês em fechamento já foram recebidos e quais ainda faltam para esta empresa.",
    strict: true,
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "consultar_guias",
    description: "Lista as guias de impostos enviadas a esta empresa que ainda não constam como pagas (tipo, valor, vencimento, status).",
    strict: true,
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "encaminhar_para_equipe",
    description: "Registra a pergunta ou pedido para a equipe humana do escritório responder. Use para dúvidas técnicas, fora da base, reclamações ou pedido de falar com uma pessoa.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        motivo: { type: "string", enum: ["duvida_tecnica", "pedido_humano", "fora_da_base", "reclamacao", "segunda_via"] },
        pergunta: { type: "string", description: "Resumo fiel do que o cliente perguntou ou pediu" },
      },
      required: ["motivo", "pergunta"],
      additionalProperties: false,
    },
  },
];

async function executarFerramenta(nome: string, input: any, empresa: Empresa, wa: string): Promise<string> {
  if (nome === "consultar_pendencias") {
    const p = await pendencias(empresa);
    const recebidos = p.recebidos.length ? p.recebidos.map((r) => `${r.rotulo} (${r.quantidade})`).join(", ") : "nenhum";
    return `Competência ${rotuloCompetencia(p.competencia)}. Recebidos: ${recebidos}. ${textoPendencias(p)}`;
  }
  if (nome === "consultar_guias") {
    const gs = await guiasAbertas(empresa.id);
    if (!gs.length) return "Nenhuma guia pendente de pagamento para esta empresa.";
    return gs.map((g) => `${rotuloGuia(g)} (status: ${g.status})`).join("\n");
  }
  if (nome === "encaminhar_para_equipe") {
    const id = await criarDerivacao({ empresaId: empresa.id, wa, motivo: String(input.motivo), pergunta: String(input.pergunta) });
    if (config.contadorWhatsapp) {
      const r = await sendText(config.contadorWhatsapp, `🔔 Encaminhamento #${id} — ${empresa.razao_social} (${wa})\nMotivo: ${input.motivo}\n${input.pergunta}`);
      if (!r.ok) console.warn(`[derivacao ${id}] aviso ao contador falhou: ${r.error}`);
    }
    return `Encaminhamento #${id} registrado para a equipe.`;
  }
  return `Ferramenta desconhecida: ${nome}`;
}

function montarMensagens(hist: { direcao: "in" | "out"; texto: string }[], contexto: string): Anthropic.MessageParam[] {
  const msgs: Anthropic.MessageParam[] = [];
  for (const h of hist) {
    const role = h.direcao === "in" ? "user" : "assistant";
    const last = msgs[msgs.length - 1];
    if (last && last.role === role && typeof last.content === "string") last.content += `\n${h.texto}`;
    else msgs.push({ role, content: h.texto });
  }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") msgs.push({ role: "user", content: "(sem texto)" });
  const last = msgs[msgs.length - 1];
  last.content = [
    { type: "text", text: String(last.content) },
    { type: "text", text: `[Contexto do sistema, não é mensagem do cliente] ${contexto}` },
  ];
  return msgs;
}

const FALLBACK = "Recebi sua mensagem! No momento não consigo responder automaticamente, então já passei para a equipe do escritório, que responde em até 1 dia útil.";

/** Responde una mensaje de texto del cliente. Si Claude falla, deriva a la equipe y avisa. */
export async function responder(empresa: Empresa, wa: string): Promise<string> {
  try {
    return await responderComClaude(empresa, wa);
  } catch (e) {
    console.error("[agente] falha no LLM:", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    const hist = await historico(wa, 1);
    await criarDerivacao({ empresaId: empresa.id, wa, motivo: "falha_automatica", pergunta: hist[0]?.texto ?? "(mensagem)" });
    return FALLBACK;
  }
}

async function responderComClaude(empresa: Empresa, wa: string): Promise<string> {
  const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: config.timezone, dateStyle: "full" }).format(new Date());
  const contexto = `Hoje é ${hoje}. Empresa: ${empresa.razao_social}${empresa.contato_nome ? `, contato ${empresa.contato_nome}` : ""}. Mês em fechamento: ${rotuloCompetencia(competenciaAtual())}.`;
  const messages = montarMensagens(await historico(wa), contexto);

  for (let i = 0; i < 4; i++) {
    const res = await llm().messages.create({
      model: config.model,
      max_tokens: 4000,
      output_config: { effort: "low" },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages,
    });
    await registrarUsoLlm(empresa.escritorio_id, config.model, res.usage);

    const toolUses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (res.stop_reason === "tool_use" && toolUses.length) {
      messages.push({ role: "assistant", content: res.content });
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const t of toolUses) {
        try {
          results.push({ type: "tool_result", tool_use_id: t.id, content: await executarFerramenta(t.name, t.input, empresa, wa) });
        } catch (e) {
          results.push({ type: "tool_result", tool_use_id: t.id, content: `Erro: ${String(e)}`, is_error: true });
        }
      }
      messages.push({ role: "user", content: results });
      continue;
    }
    if (res.stop_reason === "refusal") break;
    const texto = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
    if (texto) return texto;
    break;
  }
  return "Desculpe, não consegui processar agora. Vou passar sua mensagem para a equipe do escritório.";
}
