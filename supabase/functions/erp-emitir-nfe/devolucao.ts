// ============================================================
// NF-e de devolução de cliente — a parte que é só conta.
//
// A devolução sai da tela Devoluções (erp_devolucoes): itens e quantidades
// que o cliente trouxe de volta, de uma venda com NF-e OU NFC-e autorizada.
// Cada item da nota de devolução repete o que estava na nota original, na
// proporção devolvida (vUnCom igual, vDesc e vOutro proporcionais), e aponta
// o item de lá em DFeReferenciado (chave + nItem, NT 2025.002 regra VC02-14:
// sem isso a SEFAZ rejeita com 321; o leiaute aceita sem nItem, mas a SEFAZ
// recusa — 1048, visto em 11/10/2026 na devolução a fornecedor).
//
// De onde vem o item original, nesta ordem:
//   1. itens_nota da nota (gravado na emissão, a partir do XML autorizado);
//   2. o XML autorizado (bucket `fiscal` ou coluna xml_assinado);
//   3. sem XML: valores refeitos do rateio da venda e o nº do item digitado
//      pela pessoa olhando o DANFE (está na 1ª coluna).
// A taxa de entrega fica fora: o serviço de entrega não volta.
// ============================================================

/** Item da nota original, como foi autorizado. */
export interface ItemNotaOriginal {
  n_item: number;
  codigo: string;
  quantidade: number;
  v_prod: number;
  v_desc: number;
  v_outro: number;
}

/** O que o cliente devolveu (um item de erp_devolucao_itens). */
export interface ItemDevolvido {
  id: string;
  codigo: string;
  nome: string;
  quantidade: number;
  /** nº do item na nota original, quando a pessoa informou */
  n_item?: number | null;
  /** sem XML: o item da venda com os valores do rateio (quantidade inteira) */
  base?: Omit<ItemNotaOriginal, "n_item" | "codigo"> | null;
}

export interface LinhaDevolucao {
  id: string;
  n_item: number;
  quantidade: number;
  valor_unitario: number;
  valor_desconto?: number;
  valor_outro?: number;
}

const cent = (v: number) => Math.round(v * 100) / 100;

function desescapar(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

/** Itens (det) de um XML de NF-e/NFC-e autorizado. */
export function itensDoXml(xml: string): ItemNotaOriginal[] {
  const itens: ItemNotaOriginal[] = [];
  for (const m of xml.matchAll(/<det\s+nItem="(\d+)"[^>]*>([\s\S]*?)<\/det>/g)) {
    const prod = /<prod>([\s\S]*?)<\/prod>/.exec(m[2])?.[1] ?? "";
    const tag = (n: string) => new RegExp(`<${n}>([^<]*)</${n}>`).exec(prod)?.[1] ?? "";
    itens.push({
      n_item: Number(m[1]),
      codigo: desescapar(tag("cProd")),
      quantidade: Number(tag("qCom")) || 0,
      v_prod: Number(tag("vProd")) || 0,
      v_desc: Number(tag("vDesc")) || 0,
      v_outro: Number(tag("vOutro")) || 0,
    });
  }
  return itens;
}

/**
 * Monta as linhas da nota de devolução. `originais` null = nota sem XML:
 * usa `base` e o nº do item informado em cada devolvido.
 */
export function montarItensDevolucao(
  devolvidos: ItemDevolvido[],
  originais: ItemNotaOriginal[] | null,
): { linhas: LinhaDevolucao[]; faltaNItem: { id: string; nome: string }[]; erros: string[] } {
  const linhas: LinhaDevolucao[] = [];
  const faltaNItem: { id: string; nome: string }[] = [];
  const erros: string[] = [];
  // quanto de cada item da nota original já foi usado NESTA devolução
  const usado = new Map<number, number>();

  for (const d of devolvidos) {
    let orig: ItemNotaOriginal | undefined;
    if (originais) {
      if (d.n_item) {
        orig = originais.find((o) => o.n_item === d.n_item);
        if (!orig) { erros.push(`a nota original não tem o item nº ${d.n_item} (informado para "${d.nome}")`); continue; }
        if (orig.codigo !== d.codigo) { erros.push(`o item nº ${d.n_item} da nota original é outro produto, não "${d.nome}"`); continue; }
      } else {
        const candidatos = originais.filter((o) => o.codigo === d.codigo);
        orig = candidatos.find((o) => o.quantidade - (usado.get(o.n_item) ?? 0) >= d.quantidade) ?? candidatos[0];
        if (!orig) { erros.push(`"${d.nome}" não está na nota original`); continue; }
      }
    } else {
      if (!d.base) { erros.push(`"${d.nome}" sem os valores da venda`); continue; }
      if (!d.n_item) { faltaNItem.push({ id: d.id, nome: d.nome }); continue; }
      orig = { ...d.base, n_item: d.n_item, codigo: d.codigo };
    }

    const restante = orig.quantidade - (usado.get(orig.n_item) ?? 0);
    if (d.quantidade > restante + 1e-9) {
      erros.push(`"${d.nome}": devolvendo ${d.quantidade}, mas a nota original tem ${orig.quantidade} no item ${orig.n_item}`);
      continue;
    }
    usado.set(orig.n_item, (usado.get(orig.n_item) ?? 0) + d.quantidade);

    const prop = d.quantidade / orig.quantidade;
    const valorUnitario = orig.v_prod / orig.quantidade;
    const vProd = cent(d.quantidade * valorUnitario);
    const desc = Math.min(cent(orig.v_desc * prop), vProd);
    const outro = cent(orig.v_outro * prop);
    linhas.push({
      id: d.id,
      n_item: orig.n_item,
      quantidade: d.quantidade,
      valor_unitario: valorUnitario,
      ...(desc > 0 ? { valor_desconto: desc } : {}),
      ...(outro > 0 ? { valor_outro: outro } : {}),
    });
  }
  return { linhas, faltaNItem, erros };
}

/** Endereço do destinatário no formato do nfe-service, venha de onde vier. */
export function enderecoDoDestinatario(e: Record<string, any> | null | undefined, ibgeDoCadastro?: string | number | null) {
  const x = e ?? {};
  return {
    logradouro: String(x.logradouro ?? "").trim(),
    numero: String(x.numero ?? "").trim() || "S/N",
    complemento: String(x.complemento ?? "").trim() || undefined,
    bairro: String(x.bairro ?? "").trim(),
    municipio: String(x.cidade ?? x.municipio ?? "").trim(),
    uf: String(x.uf ?? "").trim().toUpperCase(),
    cep: String(x.cep ?? "").replace(/\D/g, ""),
    codigo_municipio: String(x.codigo_municipio ?? x.codigo_municipio_ibge ?? x.codigo_ibge ?? ibgeDoCadastro ?? "").replace(/\D/g, ""),
  };
}

/** O que falta no destinatário para a NF-e (modelo 55 exige CPF/CNPJ, nome e endereço com IBGE). */
export function faltasDoDestinatario(d: { cpf_cnpj?: string | null; nome?: string | null; endereco: ReturnType<typeof enderecoDoDestinatario> }): string[] {
  const f: string[] = [];
  const doc = String(d.cpf_cnpj ?? "").replace(/\D/g, "");
  if (doc.length !== 11 && doc.length !== 14) f.push("CPF ou CNPJ");
  if (!String(d.nome ?? "").trim()) f.push("nome");
  if (!d.endereco.logradouro) f.push("rua");
  if (!d.endereco.bairro) f.push("bairro");
  if (!d.endereco.municipio) f.push("cidade");
  if (d.endereco.uf.length !== 2) f.push("UF");
  if (d.endereco.cep.length !== 8) f.push("CEP");
  if (d.endereco.codigo_municipio.length !== 7) f.push("código IBGE da cidade (preenchido pelo CEP)");
  return f;
}
