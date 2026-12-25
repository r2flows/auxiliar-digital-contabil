/**
 * Validador preliminar de CBS/IBS en XML de NF-e (modelo 55/65), según la estructura
 * del grupo IBSCBS de la NT 2025.002-RTC. Reglas PRELIMINARES para el piloto:
 * deben ser revisadas por un contador antes de usarse en producción.
 */
import { XMLParser, XMLValidator } from "fast-xml-parser";

export type Nivel = "erro" | "alerta" | "info";
export interface Issue {
  nivel: Nivel;
  item?: number;
  campo: string;
  msg: string;
}
export interface ResultadoNFe {
  modelo: "nfe" | "nfse" | "desconhecido";
  chave?: string;
  numero?: string;
  emitente?: { cnpj?: string; nome?: string; crt?: string };
  destinatario?: { cnpj?: string; nome?: string };
  dataEmissao?: string;
  competencia?: string;
  valorTotal?: number;
  itens: number;
  status: "ok" | "alerta" | "erro";
  issues: Issue[];
}

/** Alíquotas de teste de 2026 (CBS 0,9%; IBS UF 0,1%; IBS Mun 0%). */
export const ALIQUOTAS_TESTE_2026 = { pCBS: 0.9, pIBSUF: 0.1, pIBSMun: 0 };
const TOL = 0.011;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  removeNSPrefix: true,
  parseTagValue: false,
  isArray: (name) => name === "det",
});

const num = (v: unknown): number | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};
const digits = (v: unknown) => (v ? String(v).replace(/\D/g, "") : undefined);
const near = (a: number, b: number) => Math.abs(a - b) <= TOL;

export function isXml(bytes: Buffer): boolean {
  const head = bytes.subarray(0, 400).toString("utf8").trimStart();
  return head.startsWith("<?xml") || head.startsWith("<nfeProc") || head.startsWith("<NFe") || head.startsWith("<NFSe") || head.startsWith("<CompNfse");
}

export function validarXml(xml: string, refDate = new Date()): ResultadoNFe {
  let doc: any;
  try {
    if (XMLValidator.validate(xml) !== true) throw new Error("xml malformado");
    doc = parser.parse(xml);
  } catch (e) {
    return { modelo: "desconhecido", itens: 0, status: "erro", issues: [{ nivel: "erro", campo: "xml", msg: "XML inválido ou corrompido" }] };
  }

  const inf = doc?.nfeProc?.NFe?.infNFe ?? doc?.NFe?.infNFe;
  if (!inf) {
    const nfse = doc?.NFSe ?? doc?.CompNfse ?? doc?.nfseProc;
    if (nfse) {
      const temIbsCbs = xml.includes("IBSCBS");
      return {
        modelo: "nfse",
        itens: 0,
        status: temIbsCbs ? "ok" : "alerta",
        issues: temIbsCbs
          ? [{ nivel: "info", campo: "IBSCBS", msg: "NFS-e com grupo IBS/CBS presente (validação detalhada de NFS-e ainda não implementada)." }]
          : [{ nivel: "alerta", campo: "IBSCBS", msg: "NFS-e sem grupo IBS/CBS. Conferir se o leiaute nacional com IBS/CBS é exigível para este emissor." }],
      };
    }
    return { modelo: "desconhecido", itens: 0, status: "alerta", issues: [{ nivel: "alerta", campo: "xml", msg: "XML não reconhecido como NF-e ou NFS-e" }] };
  }

  const issues: Issue[] = [];
  const ide = inf.ide ?? {};
  const emit = inf.emit ?? {};
  const dest = inf.dest ?? {};
  const crt = emit.CRT ? String(emit.CRT) : undefined;
  const simples = crt === "1" || crt === "2" || crt === "4";
  const dhEmi: string | undefined = ide.dhEmi ?? ide.dEmi;
  const ano = dhEmi ? Number(dhEmi.slice(0, 4)) : refDate.getFullYear();
  const dets: any[] = inf.det ?? [];

  let somaCBS = 0;
  let somaIBS = 0;
  let algumGrupo = false;

  dets.forEach((det, idx) => {
    const item = Number(det?.["@nItem"] ?? idx + 1);
    const g = det?.imposto?.IBSCBS;
    if (!g) {
      if (simples) return; // ver nota geral abaixo
      issues.push({ nivel: "erro", item, campo: "IBSCBS", msg: "Item sem grupo IBSCBS (CST/cClassTrib e valores de IBS/CBS)." });
      return;
    }
    algumGrupo = true;
    const cst = g.CST ? String(g.CST) : "";
    const cClass = g.cClassTrib ? String(g.cClassTrib) : "";
    if (!/^\d{3}$/.test(cst)) issues.push({ nivel: "erro", item, campo: "CST", msg: `CST do IBS/CBS ausente ou inválido ("${cst}"). Deve ter 3 dígitos.` });
    if (!/^\d{6}$/.test(cClass)) issues.push({ nivel: "erro", item, campo: "cClassTrib", msg: `cClassTrib ausente ou inválido ("${cClass}"). Deve ter 6 dígitos.` });

    const v = g.gIBSCBS;
    if (!v) {
      if (cst === "000") issues.push({ nivel: "erro", item, campo: "gIBSCBS", msg: "CST 000 (tributação integral) sem grupo de valores gIBSCBS." });
      return;
    }
    const vBC = num(v.vBC);
    const pCBS = num(v.gCBS?.pCBS);
    const vCBS = num(v.gCBS?.vCBS);
    const pIBSUF = num(v.gIBSUF?.pIBSUF);
    const vIBSUF = num(v.gIBSUF?.vIBSUF);
    const pIBSMun = num(v.gIBSMun?.pIBSMun);
    const vIBSMun = num(v.gIBSMun?.vIBSMun);

    if (vBC === undefined) issues.push({ nivel: "erro", item, campo: "vBC", msg: "Base de cálculo do IBS/CBS (vBC) ausente." });
    if (pCBS === undefined || vCBS === undefined) issues.push({ nivel: "erro", item, campo: "gCBS", msg: "Alíquota ou valor da CBS ausente." });
    if (pIBSUF === undefined || vIBSUF === undefined) issues.push({ nivel: "erro", item, campo: "gIBSUF", msg: "Alíquota ou valor do IBS estadual ausente." });

    if (ano === 2026 && cst === "000") {
      if (pCBS !== undefined && !near(pCBS, ALIQUOTAS_TESTE_2026.pCBS))
        issues.push({ nivel: "alerta", item, campo: "pCBS", msg: `Alíquota CBS ${pCBS}% diferente da alíquota de teste de 2026 (0,9%).` });
      if (pIBSUF !== undefined && !near(pIBSUF, ALIQUOTAS_TESTE_2026.pIBSUF))
        issues.push({ nivel: "alerta", item, campo: "pIBSUF", msg: `Alíquota IBS UF ${pIBSUF}% diferente da alíquota de teste de 2026 (0,1%).` });
      if (pIBSMun !== undefined && !near(pIBSMun, ALIQUOTAS_TESTE_2026.pIBSMun))
        issues.push({ nivel: "alerta", item, campo: "pIBSMun", msg: `Alíquota IBS municipal ${pIBSMun}% diferente da alíquota de teste de 2026 (0%).` });
    }
    if (vBC !== undefined && pCBS !== undefined && vCBS !== undefined && !near((vBC * pCBS) / 100, vCBS))
      issues.push({ nivel: "erro", item, campo: "vCBS", msg: `vCBS ${vCBS.toFixed(2)} não confere com vBC × pCBS (${((vBC * pCBS) / 100).toFixed(2)}).` });
    if (vBC !== undefined && pIBSUF !== undefined && vIBSUF !== undefined && !near((vBC * pIBSUF) / 100, vIBSUF))
      issues.push({ nivel: "erro", item, campo: "vIBSUF", msg: `vIBSUF ${vIBSUF.toFixed(2)} não confere com vBC × pIBSUF (${((vBC * pIBSUF) / 100).toFixed(2)}).` });

    somaCBS += vCBS ?? 0;
    somaIBS += (vIBSUF ?? 0) + (vIBSMun ?? 0);
  });

  const tot = inf.total?.IBSCBSTot;
  if (algumGrupo) {
    if (!tot) {
      issues.push({ nivel: "erro", campo: "IBSCBSTot", msg: "Nota com IBS/CBS nos itens mas sem o grupo de totais IBSCBSTot." });
    } else {
      const tCBS = num(tot.gCBS?.vCBS);
      const tIBS = num(tot.gIBS?.vIBS);
      if (tCBS !== undefined && !near(tCBS, somaCBS))
        issues.push({ nivel: "erro", campo: "IBSCBSTot/vCBS", msg: `Total de CBS ${tCBS.toFixed(2)} difere da soma dos itens (${somaCBS.toFixed(2)}).` });
      if (tIBS !== undefined && !near(tIBS, somaIBS))
        issues.push({ nivel: "erro", campo: "IBSCBSTot/vIBS", msg: `Total de IBS ${tIBS.toFixed(2)} difere da soma dos itens (${somaIBS.toFixed(2)}).` });
    }
  }
  if (simples && !algumGrupo) {
    issues.push({ nivel: "info", campo: "CRT", msg: "Emitente do Simples Nacional sem campos IBS/CBS. Conferir a regra aplicável ao emissor no período." });
  }

  const status = issues.some((i) => i.nivel === "erro") ? "erro" : issues.some((i) => i.nivel === "alerta") ? "alerta" : "ok";
  return {
    modelo: "nfe",
    chave: inf["@Id"] ? String(inf["@Id"]).replace(/^NFe/, "") : undefined,
    numero: ide.nNF ? String(ide.nNF) : undefined,
    emitente: { cnpj: digits(emit.CNPJ ?? emit.CPF), nome: emit.xNome, crt },
    destinatario: { cnpj: digits(dest.CNPJ ?? dest.CPF), nome: dest.xNome },
    dataEmissao: dhEmi,
    competencia: dhEmi ? dhEmi.slice(0, 7) : undefined,
    valorTotal: num(inf.total?.ICMSTot?.vNF),
    itens: dets.length,
    status,
    issues,
  };
}
