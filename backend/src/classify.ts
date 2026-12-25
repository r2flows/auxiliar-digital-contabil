import Anthropic from "@anthropic-ai/sdk";
import { extractText, getDocumentProxy } from "unpdf";
import { llm, registrarUsoLlm } from "./llm.js";
import { config } from "./config.js";
import { isXml, validarXml, type ResultadoNFe } from "./validator.js";
import { competenciaAtual } from "./competencia.js";

export type TipoDoc = "nfe_saida" | "nfe_entrada" | "nfse" | "extrato" | "folha" | "guia" | "comprovante" | "outro";
const TIPOS: TipoDoc[] = ["nfe_saida", "nfe_entrada", "nfse", "extrato", "folha", "guia", "comprovante", "outro"];

export interface Classificacao {
  tipo: TipoDoc;
  competencia: string;
  resumo: string;
  metodo: "xml" | "ofx" | "nome" | "llm" | "padrao";
  validacao?: ResultadoNFe;
}

const TOOL: Anthropic.Tool = {
  name: "registrar_classificacao",
  description: "Registra a classificação do documento enviado pelo cliente.",
  input_schema: {
    type: "object",
    properties: {
      tipo: { type: "string", enum: TIPOS },
      competencia: { type: "string", description: "Mês de referência no formato YYYY-MM, ou vazio se não identificável" },
      resumo: { type: "string", description: "Descrição curta do documento em português, até 15 palavras" },
    },
    required: ["tipo", "competencia", "resumo"],
    additionalProperties: false,
  },
};

function porNome(filename: string): TipoDoc | null {
  const f = filename.toLowerCase();
  if (/\.ofx$|extrato|statement/.test(f)) return "extrato";
  if (/folha|holerite|pro-?labore|contracheque/.test(f)) return "folha";
  if (/comprovante|recibo|pix|pagamento/.test(f)) return "comprovante";
  if (/\bdas\b|darf|guia|gps|fgts/.test(f)) return "guia";
  return null;
}

/** Acepta "YYYY-MM" o "MM/YYYY". */
export function normalizarCompetencia(c: string | undefined): string | null {
  if (!c) return null;
  const s = c.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})/);
  if (m) return Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${m[2].padStart(2, "0")}` : null;
  m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= 12 ? `${m[2]}-${m[1].padStart(2, "0")}` : null;
  return null;
}

export async function textoDoPdf(bytes: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: true });
  return (Array.isArray(text) ? text.join("\n") : text).replace(/\s+\n/g, "\n").trim();
}

async function classificarComLlm(conteudo: Anthropic.ContentBlockParam[], escritorioId: number) {
  const base = {
    model: config.model,
    max_tokens: 2000,
    output_config: { effort: "low" as const },
    tools: [TOOL],
    messages: [{ role: "user" as const, content: conteudo }],
  };
  let res: Anthropic.Message;
  try {
    // Herramienta forzada (DeepSeek la acepta con esfuerzo bajo); si el proveedor la rechaza, modo auto.
    res = await llm().messages.create({ ...base, tool_choice: { type: "tool", name: TOOL.name } });
  } catch (e) {
    if (!(e instanceof Anthropic.BadRequestError)) throw e;
    res = await llm().messages.create(base);
  }
  await registrarUsoLlm(escritorioId, config.model, res.usage);
  const tu = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
  const inp = (tu?.input ?? {}) as { tipo?: string; competencia?: string; resumo?: string };
  if (!inp.tipo || !TIPOS.includes(inp.tipo as TipoDoc)) return null;
  return { tipo: inp.tipo as TipoDoc, competencia: inp.competencia ?? "", resumo: inp.resumo ?? "" };
}

export async function classificar(opts: {
  bytes: Buffer;
  filename: string;
  mime: string;
  cnpjEmpresa?: string | null;
  escritorioId: number;
  legenda?: string;
}): Promise<Classificacao> {
  const { bytes, filename, mime } = opts;
  const padraoComp = competenciaAtual();

  // 1) XML fiscal: determinístico
  if (isXml(bytes) || mime.includes("xml") || filename.toLowerCase().endsWith(".xml")) {
    const r = validarXml(bytes.toString("utf8"));
    if (r.modelo === "nfe") {
      const cnpj = opts.cnpjEmpresa?.replace(/\D/g, "");
      // Si la empresa es la emitente es venta (saída); si no, compra (entrada). Sin CNPJ registrado se asume saída.
      const tipo: TipoDoc = cnpj && r.emitente?.cnpj !== cnpj ? "nfe_entrada" : "nfe_saida";
      return {
        tipo,
        competencia: normalizarCompetencia(r.competencia) ?? padraoComp,
        resumo: `NF-e ${r.numero ?? ""} de ${r.emitente?.nome ?? "emitente"}${r.valorTotal ? `, R$ ${r.valorTotal.toFixed(2)}` : ""}`.trim(),
        metodo: "xml",
        validacao: r,
      };
    }
    if (r.modelo === "nfse") {
      return { tipo: "nfse", competencia: padraoComp, resumo: "NFS-e (XML)", metodo: "xml", validacao: r };
    }
  }

  // 2) OFX: extrato
  const head = bytes.subarray(0, 2000).toString("latin1");
  if (/OFXHEADER|<OFX>/i.test(head)) {
    const m = bytes.toString("latin1").match(/<DTEND>(\d{6})/i);
    const comp = m ? `${m[1].slice(0, 4)}-${m[1].slice(4, 6)}` : padraoComp;
    return { tipo: "extrato", competencia: normalizarCompetencia(comp) ?? padraoComp, resumo: "Extrato bancário (OFX)", metodo: "ofx" };
  }

  // 3) PDF (texto extraído) o imagen: el LLM clasifica
  const instrucao =
    `Classifique este documento enviado por uma pequena empresa ao seu escritório contábil no Brasil e chame a ferramenta registrar_classificacao.\n` +
    `Nome do arquivo: ${filename || "(sem nome)"}. Legenda: ${opts.legenda || "(nenhuma)"}.\n` +
    `CNPJ da empresa cliente: ${opts.cnpjEmpresa || "desconhecido"} (se ela for a emitente, é nota de saída; se for a destinatária, é de entrada).\n` +
    `Tipos: nfe_saida, nfe_entrada, nfse, extrato (extrato bancário), folha (folha de pagamento/holerite/pró-labore), guia (DAS, DARF ou outra guia de imposto ainda a pagar), comprovante (comprovante de pagamento: recibo bancário, Pix, autenticação de pagamento de guia), outro.`;
  const isPdf = mime === "application/pdf" || head.startsWith("%PDF");
  const imgMime = (["image/jpeg", "image/png", "image/webp", "image/gif"] as const).find((m) => mime.startsWith(m));
  try {
    let conteudo: Anthropic.ContentBlockParam[] | null = null;
    if (isPdf) {
      const texto = await textoDoPdf(bytes).catch(() => "");
      // PDF escaneado (sin texto): queda para la heurística por nombre
      if (texto.length >= 30) conteudo = [{ type: "text", text: `${instrucao}\n\nTexto extraído do PDF (primeiros 6000 caracteres):\n${texto.slice(0, 6000)}` }];
    } else if (imgMime && bytes.length <= 5 * 1024 * 1024) {
      conteudo = [{ type: "image", source: { type: "base64", media_type: imgMime, data: bytes.toString("base64") } }, { type: "text", text: instrucao }];
    }
    if (conteudo) {
      const out = await classificarComLlm(conteudo, opts.escritorioId);
      if (out) return { tipo: out.tipo, competencia: normalizarCompetencia(out.competencia) ?? padraoComp, resumo: out.resumo, metodo: "llm" };
    }
  } catch (e) {
    console.error("[classificar] falha no LLM:", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
  }

  // 4) Heurística por nombre
  const t = porNome(filename);
  if (t) return { tipo: t, competencia: padraoComp, resumo: filename, metodo: "nome" };
  return { tipo: "outro", competencia: padraoComp, resumo: filename || mime, metodo: "padrao" };
}
