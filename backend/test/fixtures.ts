/** Generador de NF-e sintéticas (no reales) para pruebas del validador. */
interface Item {
  vProd: number;
  cst?: string;
  cClassTrib?: string;
  pCBS?: number;
  vCBS?: number;
  pIBSUF?: number;
  vIBSUF?: number;
  semGrupo?: boolean;
}

export function nfe(opts: { crt?: string; emitCnpj?: string; destCnpj?: string; dhEmi?: string; itens: Item[]; totCBS?: number; totIBS?: number; semTotal?: boolean }): string {
  const dets = opts.itens
    .map((it, i) => {
      const vBC = it.vProd;
      const pCBS = it.pCBS ?? 0.9;
      const pIBSUF = it.pIBSUF ?? 0.1;
      const vCBS = it.vCBS ?? +(vBC * pCBS / 100).toFixed(2);
      const vIBSUF = it.vIBSUF ?? +(vBC * pIBSUF / 100).toFixed(2);
      const grupo = it.semGrupo
        ? ""
        : `<IBSCBS><CST>${it.cst ?? "000"}</CST><cClassTrib>${it.cClassTrib ?? "000001"}</cClassTrib>
           <gIBSCBS><vBC>${vBC.toFixed(2)}</vBC>
             <gIBSUF><pIBSUF>${pIBSUF.toFixed(4)}</pIBSUF><vIBSUF>${vIBSUF.toFixed(2)}</vIBSUF></gIBSUF>
             <gIBSMun><pIBSMun>0.0000</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun>
             <vIBS>${vIBSUF.toFixed(2)}</vIBS>
             <gCBS><pCBS>${pCBS.toFixed(4)}</pCBS><vCBS>${vCBS.toFixed(2)}</vCBS></gCBS>
           </gIBSCBS></IBSCBS>`;
      return `<det nItem="${i + 1}"><prod><cProd>${i + 1}</cProd><xProd>Produto ${i + 1}</xProd><vProd>${it.vProd.toFixed(2)}</vProd></prod><imposto>${grupo}</imposto></det>`;
    })
    .join("");
  const somaCBS = opts.itens.reduce((s, it) => s + (it.semGrupo ? 0 : it.vCBS ?? +(it.vProd * (it.pCBS ?? 0.9) / 100).toFixed(2)), 0);
  const somaIBS = opts.itens.reduce((s, it) => s + (it.semGrupo ? 0 : it.vIBSUF ?? +(it.vProd * (it.pIBSUF ?? 0.1) / 100).toFixed(2)), 0);
  const total = opts.semTotal
    ? ""
    : `<IBSCBSTot><vBCIBSCBS>0</vBCIBSCBS><gIBS><vIBS>${(opts.totIBS ?? somaIBS).toFixed(2)}</vIBS></gIBS><gCBS><vCBS>${(opts.totCBS ?? somaCBS).toFixed(2)}</vCBS></gCBS></IBSCBSTot>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe Id="NFe35261112345678000199550010000001231000001234" versao="4.00">
<ide><nNF>123</nNF><dhEmi>${opts.dhEmi ?? "2026-11-10T10:00:00-03:00"}</dhEmi><tpNF>1</tpNF></ide>
<emit><CNPJ>${opts.emitCnpj ?? "12345678000199"}</CNPJ><xNome>Padaria Pão Bom LTDA</xNome><CRT>${opts.crt ?? "3"}</CRT></emit>
<dest><CNPJ>${opts.destCnpj ?? "98765432000155"}</CNPJ><xNome>Cliente Exemplo</xNome></dest>
${dets}
<total><ICMSTot><vNF>${opts.itens.reduce((s, i) => s + i.vProd, 0).toFixed(2)}</vNF></ICMSTot>${total}</total>
</infNFe></NFe></nfeProc>`;
}

/** PDF mínimo con texto de un extracto bancario. */
export const PDF_EXTRATO = Buffer.from(
  "%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 100]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj 4 0 obj<</Length 75>>stream\nBT /F1 12 Tf 10 50 Td (Extrato Bancario Itau Agencia 1234 periodo 11/2026) Tj ET\nendstream endobj 5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
);

/** PDF mínimo de una página con varias líneas de texto (Helvetica). */
export function pdfComTexto(linhas: string[]): Buffer {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const stream = "BT /F1 10 Tf 20 780 Td 14 TL " + linhas.map((l) => `(${esc(l)}) Tj T*`).join(" ") + " ET";
  return Buffer.from(
    `%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj 4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj 5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`,
    "latin1",
  );
}

export const TEXTO_DAS = [
  "Documento de Arrecadacao do Simples Nacional",
  "CNPJ Razao Social",
  "12.345.678/0001-99 PADARIA PAO BOM LTDA",
  "Periodo de Apuracao Vencimento Numero do Documento",
  "Novembro/2026 22/12/2026 07.20.26345.1234567-8",
  "Pagar este documento ate 22/12/2026",
  "Valor Total do Documento 1.234,56",
];

export const TEXTO_DARF = [
  "Documento de Arrecadacao de Receitas Federais DARF",
  "CNPJ 98.765.432/0001-55",
  "Periodo de Apuracao 30/11/2026",
  "Data de Vencimento 19/12/2026",
  "Valor Total 87,40",
];
