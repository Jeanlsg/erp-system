/**
 * O que foi vendido numa conta que nasceu de uma venda (07/11/2026): a conta
 * a receber dizia só "Venda 11", e no aviso de contas vencidas não dava para
 * saber de que produto era. Vem do embed `venda → itens → produto` (EMBED_PRODUTOS_DA_VENDA).
 */
export const EMBED_PRODUTOS_DA_VENDA =
  "venda:erp_vendas!erp_contas_venda_id_fkey(itens:erp_venda_itens!erp_venda_itens_venda_id_fkey(quantidade, produto:erp_produtos!erp_venda_itens_produto_id_fkey(nome)))";

interface ContaComVenda {
  venda?: { itens?: { quantidade?: number | string | null; produto?: { nome?: string | null } | null }[] | null } | null;
}

/** "1× Whey 900g, 2× Creatina e mais 3" — vazio quando a conta não é de venda. */
export function produtosDaConta(conta: ContaComVenda, max = 2): string {
  const itens = (conta.venda?.itens ?? []).filter((i) => i.produto?.nome);
  if (!itens.length) return "";
  const qtd = (q: number | string | null | undefined) =>
    Number(q ?? 1).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  const nomes = itens.slice(0, max).map((i) => `${qtd(i.quantidade)}× ${i.produto!.nome}`);
  const resto = itens.length - max;
  return resto > 0 ? `${nomes.join(", ")} e mais ${resto}` : nomes.join(", ");
}
