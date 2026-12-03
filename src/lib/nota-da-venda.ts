/** Nota de venda que pode ser devolvida (NF-e preferida, se houver as duas). Mesma regra da edge erp-emitir-nfe. */
export function notaDaVenda(venda: any): any | null {
  const notas = (venda?.notas ?? []).filter((n: any) =>
    ["autorizada", "pendente_arquivo"].includes(n.status) && (!n.finalidade || Number(n.finalidade) === 1));
  return notas.find((n: any) => n.tipo === "nfe") ?? notas[0] ?? null;
}
