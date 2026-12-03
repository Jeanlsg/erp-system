import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { cancelarVendaEmOrdem, type NotaDaVenda, type ResultadoCancelamento } from "@/lib/cancelar-venda";
import { supabase } from "@/lib/supabase";
import { isSupabaseConfigured } from "@/lib/supabase";
import type {
  Loja,
  Usuario,
  Produto,
  Estoque,
  Venda,
  VendaCompleta,
  Categoria,
  Pessoa,
  Conta,
  ProdutoComEstoque,
  RegiaoEntrega,
  Transportadora,
  Contato,
  FeatureFlag,
  Caixa,
  PapelPermissoes,
} from "@/types/database";
import { useAuthStore, mapaPapelPermissoes } from "@/lib/store/auth-store";
import { invalidarDominios, DOMINIOS_DA_VENDA } from "@/lib/dominios-cache";
import { lerTudo } from "@/lib/ler-tudo";
import { valorDoFiltro } from "@/lib/filtro-postgrest";
import { EMBED_PRODUTOS_DA_VENDA } from "@/lib/produtos-da-conta";

export { isSupabaseConfigured, supabase };

// ========================================
// USURIOS
// ========================================

export function useUsuarios() {
  return useQuery<Usuario[]>({
    queryKey: ["erp_usuarios"],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from("erp_usuarios")
        .select("*")
        .order("nome");
      if (error) throw error;
      return (data ?? []) as Usuario[];
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function useUpdateUsuario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Usuario> & { id: string }) => {
      const { data, error } = await supabase
        .from("erp_usuarios")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_usuarios"] });
    },
  });
}

export function useToggleUsuarioAtivo() {
  const updateUsuario = useUpdateUsuario();
  return {
    mutate: ({ id, ativo }: { id: string; ativo: boolean }) =>
      updateUsuario.mutateAsync({ id, ativo }),
    mutateAsync: ({ id, ativo }: { id: string; ativo: boolean }) =>
      updateUsuario.mutateAsync({ id, ativo }),
    isPending: updateUsuario.isPending,
  };
}

export function useDesbloquearUsuario() {
  const updateUsuario = useUpdateUsuario();
  return {
    mutate: (id: string) =>
      updateUsuario.mutateAsync({
        id,
        bloqueado: false,
        tentativas_login: 0,
      }),
    mutateAsync: (id: string) =>
      updateUsuario.mutateAsync({
        id,
        bloqueado: false,
        tentativas_login: 0,
      }),
  };
}

/**
 * Atualiza as permisses granulares de um usurio.
 * O campo `permissoes`  um JSONB no formato:
 *   { "pdv.usar": true, "caixa.abrir": false, ... }
 * Se uma permisso no estiver listada, usa a permisso padro do role.
 */
export function useUpdatePermissoesUsuario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, permissoes }: { id: string; permissoes: Record<string, boolean> }) => {
      const { data, error } = await supabase
        .from("erp_usuarios")
        .update({ permissoes })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_usuarios"] });
    },
  });
}

/**
 * Reseta a senha de um usurio (apenas admin).
 * Nota: A senha em si  gerenciada pelo Supabase Auth.
 * Aqui apenas resetamos tentativas e desbloqueamos.
 */
export function useResetarAcessoUsuario() {
  const updateUsuario = useUpdateUsuario();
  return {
    mutate: (id: string) =>
      updateUsuario.mutateAsync({
        id,
        bloqueado: false,
        tentativas_login: 0,
      }),
  };
}

// ========================================
// LOJAS
// ========================================
export function useLojas() {
  return useQuery<Loja[]>({
    queryKey: ["erp_lojas"],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from("erp_lojas")
        .select("*")
        .eq("ativo", true)
        .order("matriz", { ascending: false })
        .order("apelido");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60 * 30,
  });
}

// ========================================
// CATEGORIAS
// ========================================
export function useCategorias() {
  return useQuery<Categoria[]>({
    queryKey: ["erp_categorias"],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from("erp_categorias")
        .select("*")
        .order("nome");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60 * 30,
  });
}

export function useCreateCategoria() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (categoria: Partial<Categoria>) => {
      const { data, error } = await supabase.from("erp_categorias").insert(categoria).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_categorias"] });
      invalidarDominios(qc, "estoque");
    },
  });
}

export function useUpdateCategoria() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Categoria> & { id: string }) => {
      const { data, error } = await supabase.from("erp_categorias").update(updates).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_categorias"] });
      invalidarDominios(qc, "estoque");
    },
  });
}

export function useDeleteCategoria() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("erp_categorias").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_categorias"] });
      invalidarDominios(qc, "estoque");
    },
  });
}

// ========================================
// PRODUTOS
// ========================================
export function useProdutos(filters?: { lojaId?: string; search?: string }) {
  return useQuery<Produto[]>({
    queryKey: ["erp_produtos", filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // em páginas: o PostgREST corta em 1000 linhas sem avisar (ver ler-tudo.ts)
      return lerTudo<Produto>(() => {
        let query = supabase
          .from("erp_produtos")
          .select("*")
          .eq("ativo", true)
          .order("nome")
          .order("id");
        if (filters?.search) {
          const termo = valorDoFiltro(`%${filters.search}%`);
          query = query.or(`nome.ilike.${termo},sku.ilike.${termo}`);
        }
        return query;
      });
    },
  });
}

export function useProdutosComEstoque(lojaId?: string) {
  return useQuery<ProdutoComEstoque[]>({
    queryKey: ["erp_produtos-com-estoque", lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // em páginas: catálogo e estoque passam fácil de 1000 linhas (ver ler-tudo.ts)
      const [produtosData, estoqueData] = await Promise.all([
        lerTudo<any>(() => supabase.from("erp_produtos").select("*, categoria:erp_categorias(*)").eq("ativo", true).order("nome").order("id")),
        lerTudo<any>(() => lojaId
          ? supabase.from("erp_estoque").select("*").eq("loja_id", lojaId).order("id")
          : supabase.from("erp_estoque").select("*").order("id")),
      ]);
      const produtosRes = { data: produtosData };
      const estoqueRes = { data: estoqueData };

      // dois índices do mesmo dado: por loja (quando há loja escolhida) e por
      // produto (quando não há, e o consumidor quer o saldo somado das lojas)
      const estoqueMap: Record<string, Record<string, number>> = {};
      const porProduto: Record<string, Record<string, number>> = {};
      for (const e of estoqueRes.data ?? []) {
        if (!estoqueMap[e.loja_id]) estoqueMap[e.loja_id] = {};
        estoqueMap[e.loja_id][e.produto_id] = e.quantidade;
        if (!porProduto[e.produto_id]) porProduto[e.produto_id] = {};
        porProduto[e.produto_id][e.loja_id] = e.quantidade;
      }

      return (produtosRes.data ?? []).map((p: any) => ({
        ...p,
        // Sem loja escolhida, isto era `estoqueMap[p.id] ? estoqueMap : {}` —
        // procurava um id de PRODUTO num mapa indexado por LOJA, então dava
        // sempre {}. Consequência na Visão Geral: "0" produtos com estoque
        // baixo, todo o catálogo contado como esgotado e R$ 0,00 de estoque,
        // exibidos como se fossem a verdade.
        estoque_por_loja: lojaId
          ? { [lojaId]: estoqueMap[lojaId]?.[p.id] ?? 0 }
          : porProduto[p.id] ?? {},
      }));
    },
  });
}

// ===== VIEW CONSOLIDADA: Produtos + Estoque + Lotes =====
export interface ProdutoCompleto {
  produto_id: string;
  sku: string;
  nome: string;
  descricao: string | null;
  categoria_id: string | null;
  categoria_nome: string | null;
  marca: string | null;
  modelo: string | null;
  unidade: string;
  codigo_barras: string | null;
  imagem_url: string | null;
  preco_custo: number;
  preco_venda: number;
  estoque_minimo: number;
  estoque_maximo: number | null;
  peso: number | null;
  volume: number | null;
  ncm: string | null;
  cfop: string | null;
  icms: number | null;
  ipi: number | null;
  pis: number | null;
  cofins: number | null;
  cest: string | null;
  orig: string | null;
  comissao_percentual: number;
  tipo_produto: string;
  controla_lote: boolean;
  controla_serie: boolean;
  ativo: boolean;
  produto_created_at: string;
  produto_updated_at: string;
  loja_id: string;
  loja_apelido: string;
  loja_nome: string;
  estoque_atual: number;
  localizacao: string | null;
  estoque_updated_at: string | null;
  status_estoque: "sem_estoque" | "baixo" | "ok" | "excesso";
  valor_estoque: number;
  qtd_lotes: number;
  qtd_total_lotes: number;
  lote_mais_proximo_validade: string | null;
  lote_mais_proximo_dias: number | null;
  lote_mais_proximo_severidade: "vencido" | "critico" | "alerta" | "ok" | null;
}

/**
 * Hook que consome a view consolidada v_erp_produto_completo.
 * Combina dados de produtos + estoque por loja + resumo de lotes.
 *
 * @param filters.lojaId - filtra por loja especfica (undefined = todas)
 * @param filters.search - busca por nome, SKU ou cdigo de barras
 * @param filters.statusEstoque - filtra por status (sem_estoque, baixo, ok, excesso)
 * @param filters.severidadeLote - filtra por severidade do lote mais prximo
 */
export function useProdutosCompleto(filters?: {
  lojaId?: string;
  search?: string;
  statusEstoque?: string;
  severidadeLote?: string;
}) {
  return useQuery<ProdutoCompleto[]>({
    queryKey: ["erp_produto_completo", filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // ⚠️ Uma linha por produto POR LOJA: com as duas filiais, o corte de 1000
      // linhas do PostgREST parava a lista em 500 produtos. Em páginas (ler-tudo.ts).
      const data = await lerTudo<ProdutoCompleto>(() => {
        let query = supabase.from("v_erp_produto_completo").select("*");
        if (filters?.lojaId) query = query.eq("loja_id", filters.lojaId);
        if (filters?.statusEstoque) query = query.eq("status_estoque", filters.statusEstoque);
        if (filters?.severidadeLote) query = query.eq("lote_mais_proximo_severidade", filters.severidadeLote);
        return query.order("nome").order("produto_id").order("loja_id");
      });

      // Filtro de busca no client (no pode usar ilike em views sem permisses)
      let result = (data ?? []) as ProdutoCompleto[];
      if (filters?.search) {
        const s = filters.search.toLowerCase();
        result = result.filter(
          (p) =>
            p.nome.toLowerCase().includes(s) ||
            p.sku.toLowerCase().includes(s) ||
            (p.codigo_barras ?? "").toLowerCase().includes(s) ||
            (p.marca ?? "").toLowerCase().includes(s)
        );
      }
      return result;
    },
  });
}

/**
 * Verso agregada (sem filtro de loja): uma linha por produto
 * com estoque total somado de todas as lojas.
 */
export function useProdutosTotal(filters?: {
  search?: string;
  statusEstoque?: string;
}) {
  return useQuery<any[]>({
    queryKey: ["erp_produto_total", filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from("v_erp_produto_total").select("*");
      if (filters?.statusEstoque) query = query.eq("status_estoque", filters.statusEstoque);

      const { data, error } = await query.order("nome");
      if (error) throw error;

      let result = (data ?? []) as any[];
      if (filters?.search) {
        const s = filters.search.toLowerCase();
        result = result.filter(
          (p) =>
            p.nome.toLowerCase().includes(s) ||
            p.sku.toLowerCase().includes(s) ||
            (p.codigo_barras ?? "").toLowerCase().includes(s) ||
            (p.marca ?? "").toLowerCase().includes(s)
        );
      }
      return result;
    },
  });
}

export function useEstoqueLoja(lojaId: string | undefined) {
  return useQuery<Estoque[]>({
    queryKey: ["erp_estoque", lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !lojaId) return [];
      // uma linha por produto: em páginas (ver ler-tudo.ts)
      return lerTudo<Estoque>(() => supabase
        .from("erp_estoque")
        .select("*")
        .eq("loja_id", lojaId)
        .order("id"));
    },
    enabled: !!lojaId,
  });
}

// ========================================
// VENDAS
// ========================================
export function useVendas(filters?: { lojaId?: string; status?: string; dataInicio?: string; dataFim?: string }) {
  return useQuery<VendaCompleta[]>({
    queryKey: ["erp_vendas", filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from("erp_vendas")
        .select(`
          *,
          itens:erp_venda_itens(*),
          cliente:erp_pessoas(*),
          loja:erp_lojas(*),
          usuario:erp_usuarios!erp_vendas_usuario_id_fkey(*)
        `)
        .order("data_venda", { ascending: false })
        .limit(200);

      if (filters?.lojaId) query = query.eq("loja_id", filters.lojaId);
      if (filters?.status) query = query.eq("status", filters.status);
      if (filters?.dataInicio) query = query.gte("data_venda", filters.dataInicio);
      if (filters?.dataFim) query = query.lte("data_venda", filters.dataFim);

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map(comTotaisReais) as any;
    },
  });
}

export function useVendasPorDia(lojaId: string, dias: number = 7) {
  return useQuery<{ dia: string; total: number; tickets: number }[]>({
    queryKey: ["erp_vendas-por-dia", lojaId, dias],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !lojaId) return [];

      const desde = new Date();
      desde.setDate(desde.getDate() - dias);

      const { data, error } = await supabase
        .from("erp_vendas")
        .select("data_venda, total, status")
        .eq("loja_id", lojaId)
        .eq("status", "finalizada")
        .gte("data_venda", desde.toISOString());

      if (error) throw error;

      const mapa: Record<string, { total: number; tickets: number }> = {};
      for (const v of data ?? []) {
        const dia = v.data_venda.slice(0, 10);
        if (!mapa[dia]) mapa[dia] = { total: 0, tickets: 0 };
        mapa[dia].total += Number(v.total);
        mapa[dia].tickets += 1;
      }

      return Object.entries(mapa).map(([dia, vals]) => ({
        dia,
        total: vals.total,
        tickets: vals.tickets,
      }));
    },
    enabled: !!lojaId,
  });
}

export function useVendasHoje(lojaId: string | undefined) {
  return useQuery({
    queryKey: ["erp_vendas-hoje", lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !lojaId) {
        return { total: 0, tickets: 0, ticketMedio: 0 };
      }
      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);

      const { data, error } = await supabase
        .from("erp_vendas")
        .select("total")
        .eq("loja_id", lojaId)
        .eq("status", "finalizada")
        .gte("data_venda", hoje.toISOString());

      if (error) throw error;
      const total = (data ?? []).reduce((s, v) => s + Number(v.total), 0);
      const tickets = data?.length ?? 0;
      return { total, tickets, ticketMedio: tickets > 0 ? total / tickets : 0 };
    },
    enabled: !!lojaId,
  });
}

export function useTopProdutos(lojaId: string, limite: number = 5, dias: number = 7) {
  return useQuery({
    queryKey: ["erp_top-produtos", lojaId, limite, dias],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !lojaId) return [];
      const desde = new Date();
      desde.setDate(desde.getDate() - dias);

      const { data, error } = await supabase
        .from("erp_venda_itens")
        .select(`
          nome,
          quantidade,
          subtotal,
          venda:erp_vendas!inner(loja_id, status, data_venda)
        `)
        .eq("venda.loja_id", lojaId)
        .eq("venda.status", "finalizada")
        .gte("venda.data_venda", desde.toISOString())
        .limit(limite * 10);

      if (error) throw error;

      const mapa: Record<string, { nome: string; quantidade: number; total: number }> = {};
      for (const item of data ?? []) {
        if (!mapa[item.nome]) mapa[item.nome] = { nome: item.nome, quantidade: 0, total: 0 };
        mapa[item.nome].quantidade += Number(item.quantidade);
        mapa[item.nome].total += Number(item.subtotal);
      }

      return Object.values(mapa)
        .sort((a, b) => b.total - a.total)
        .slice(0, limite);
    },
    enabled: !!lojaId,
  });
}

// ========================================
// PESSOAS
// ========================================
/**
 * Clientes com o histórico de compras junto — contado por TELEFONE, para
 * que cadastro repetido da mesma pessoa não vire "primeira compra".
 */
export interface ClienteCompras extends Pessoa {
  chave_telefone: string | null;
  compras: number;
  total_gasto: number;
  primeira_compra: string | null;
  ultima_compra: string | null;
}

/**
 * Clientes DESTA filial, com as compras feitas nela (migration 096).
 *
 * O cadastro de pessoa é um só na empresa — o CPF é único —, e a filial vem
 * do vínculo erp_pessoa_lojas: nasce no cadastro e em cada venda, pedido ou
 * conta. lojaId null = filial ainda carregando: a consulta espera, em vez de
 * mostrar a empresa inteira por um instante.
 */
export function useClientesCompras(lojaId: string | null) {
  return useQuery<ClienteCompras[]>({
    queryKey: ["erp_clientes_compras", lojaId],
    enabled: !!lojaId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !lojaId) return [];
      const { data, error } = await supabase
        .from("vw_clientes_compras_loja")
        .select("*")
        .eq("loja_id", lojaId)
        .eq("ativo", true)
        .eq("eh_cliente", true)
        .order("nome_razao");
      if (error) throw error;
      return (data ?? []) as ClienteCompras[];
    },
  });
}

/** DDD + 8 últimos dígitos — mesma regra da função no banco. */
export function chaveTelefone(v: string | null | undefined): string | null {
  const d = String(v ?? "").replace(/\D/g, "");
  if (d.length < 10) return null;
  return d.replace(/^55/, "").slice(0, 2) + d.slice(-8);
}

/**
 * Clientes ativos. Sem argumento, os da empresa inteira — é o que a LGPD e a
 * importação de nota precisam. Com { lojaId }, só os ligados àquela filial;
 * lojaId null faz a consulta esperar a filial carregar. Telas de filial usam
 * useClientesDaFilial, que já passa a filial do topo.
 */
export function useClientes(escopo?: { lojaId: string | null }) {
  const lojaId = escopo?.lojaId ?? null;
  return useQuery<Pessoa[]>({
    queryKey: ["erp_clientes", escopo ? lojaId : "empresa"],
    enabled: !escopo || !!lojaId,
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // a base de clientes cresce a cada venda pelo celular: em páginas, senão o
      // PDV deixa de achar quem passou do milésimo cadastro (ver ler-tudo.ts)
      const data = await lerTudo<any>(() => {
        let q = supabase
          .from("erp_pessoas")
          .select(escopo ? "*, filiais:erp_pessoa_lojas!inner(loja_id)" : "*")
          .eq("ativo", true)
          .eq("eh_cliente", true)
          .order("nome_razao")
          .order("id");
        if (escopo && lojaId) q = q.eq("filiais.loja_id", lojaId);
        return q;
      });
      // o select dinâmico confunde o tipo gerado; o formato é o de erp_pessoas
      return (data ?? []) as unknown as Pessoa[];
    },
  });
}

/** Em quais filiais a pessoa está (erp_pessoa_lojas). */
export function usePessoaLojas(pessoaId?: string | null) {
  return useQuery<string[]>({
    queryKey: ["erp_pessoa_lojas", pessoaId],
    enabled: !!pessoaId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !pessoaId) return [];
      const { data, error } = await supabase.from("erp_pessoa_lojas")
        .select("loja_id").eq("pessoa_id", pessoaId);
      if (error) throw error;
      return (data ?? []).map((r: any) => r.loja_id);
    },
  });
}

/**
 * Acerta as filiais de um cliente: liga as marcadas, desliga as desmarcadas.
 * O banco só deixa mexer nas filiais em que o usuário trabalha; as outras
 * ficam como estão.
 */
export function useDefinirLojasDaPessoa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ pessoaId, marcadas, podeMexer }: {
      pessoaId: string; marcadas: string[]; podeMexer: string[];
    }) => {
      const { data: atuais, error: e0 } = await supabase.from("erp_pessoa_lojas")
        .select("loja_id").eq("pessoa_id", pessoaId);
      if (e0) throw e0;
      const tem = new Set((atuais ?? []).map((r: any) => r.loja_id));
      const ligar = marcadas.filter((l) => !tem.has(l) && podeMexer.includes(l));
      const desligar = [...tem].filter((l) => !marcadas.includes(l) && podeMexer.includes(l));
      if (ligar.length) {
        const { error } = await supabase.from("erp_pessoa_lojas")
          .insert(ligar.map((loja_id) => ({ pessoa_id: pessoaId, loja_id })));
        if (error) throw error;
      }
      if (desligar.length) {
        const { error } = await supabase.from("erp_pessoa_lojas")
          .delete().eq("pessoa_id", pessoaId).in("loja_id", desligar);
        if (error) throw error;
      }
      return { ligar, desligar };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_pessoa_lojas"] });
      qc.invalidateQueries({ queryKey: ["erp_clientes"] });
      qc.invalidateQueries({ queryKey: ["erp_clientes_compras"] });
    },
  });
}

// ========================================
// CONTAS
// ========================================
export function useContas(filters?: {
  tipo?: "pagar" | "receber";
  status?: string;
  /** vários status de uma vez — "em aberto" é `pendente` E `vencido` */
  statusIn?: string[];
  lojaId?: string;
  /** recorta por período. Sem isto os títulos "no Período" eram só enfeite. */
  dataInicio?: string;
  dataFim?: string;
  /** qual data o período recorta: quando a conta venceu ou quando foi paga */
  campoData?: "vencimento" | "pagamento";
}) {
  return useQuery<Conta[]>({
    queryKey: ["erp_contas", filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from("erp_contas")
        // o produto vendido: a conta de venda dizia só "Venda 11"
        .select(`*, pessoa:erp_pessoas(id, nome_razao), plano:erp_plano_contas(codigo, nome), ${EMBED_PRODUTOS_DA_VENDA}`)
        .order("data_vencimento", { ascending: true })
        .limit(500);

      if (filters?.tipo) query = query.eq("tipo", filters.tipo);
      // `status: "pendente"` sozinho esconde as vencidas, que são um status
      // próprio no enum — e justamente as que mais importam numa tela de
      // contas a pagar/receber. Daí o statusIn.
      if (filters?.statusIn?.length) query = query.in("status", filters.statusIn);
      else if (filters?.status) query = query.eq("status", filters.status);
      if (filters?.lojaId) query = query.eq("loja_id", filters.lojaId);
      const campo = filters?.campoData === "pagamento" ? "data_pagamento" : "data_vencimento";
      if (filters?.dataInicio) query = query.gte(campo, filters.dataInicio);
      if (filters?.dataFim) query = query.lte(campo, filters.dataFim);

      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useContasVencidas(lojaId?: string) {
  return useQuery({
    queryKey: ["erp_contas-vencidas", lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const hoje = new Date().toLocaleDateString("sv-SE");
      let query = supabase
        .from("erp_contas")
        .select("*")
        .lt("data_vencimento", hoje)
        .neq("status", "pago")
        .neq("status", "cancelado");

      if (lojaId) query = query.eq("loja_id", lojaId);

      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// DASHBOARD AGREGADO
// ========================================
export function useDashboardStats(lojaId: string | undefined) {
  return useQuery({
    queryKey: ["erp_dashboard-stats", lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !lojaId) {
        return {
          vendasHoje: 0,
          ticketsHoje: 0,
          ticketMedio: 0,
          produtosEstoqueBaixo: 0,
          contasVencidas: 0,
          valorContasVencidas: 0,
        };
      }

      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      const hojeStr = hoje.toLocaleDateString("sv-SE");

      const { data: vendasHoje } = await supabase
        .from("erp_vendas")
        .select("total")
        .eq("loja_id", lojaId)
        .eq("status", "finalizada")
        .gte("data_venda", hoje.toISOString());

      const totalVendas = (vendasHoje ?? []).reduce((s, v) => s + Number(v.total), 0);
      const tickets = vendasHoje?.length ?? 0;

      // em páginas e com erro à vista: antes, acima de 1000 produtos o
      // "estoque baixo" contava só os primeiros, e um erro virava zero calado
      const produtos = await lerTudo<{ id: string; estoque_minimo: number }>(() => supabase
        .from("erp_produtos")
        .select("id, estoque_minimo")
        .order("id"));

      const estoque = await lerTudo<{ produto_id: string; quantidade: number }>(() => supabase
        .from("erp_estoque")
        .select("produto_id, quantidade")
        .eq("loja_id", lojaId)
        .order("id"));

      const estoqueMap: Record<string, number> = {};
      for (const e of estoque ?? []) {
        estoqueMap[e.produto_id] = Number(e.quantidade);
      }

      const baixoEstoque = (produtos ?? []).filter((p) => {
        const q = estoqueMap[p.id] ?? 0;
        return q <= p.estoque_minimo;
      }).length;

      const { data: contasVenc } = await supabase
        .from("erp_contas")
        .select("valor")
        .eq("loja_id", lojaId)
        .neq("status", "pago")
        .neq("status", "cancelado")
        .lt("data_vencimento", hojeStr);

      const valorVencido = (contasVenc ?? []).reduce((s, c) => s + Number(c.valor), 0);

      return {
        vendasHoje: totalVendas,
        ticketsHoje: tickets,
        ticketMedio: tickets > 0 ? totalVendas / tickets : 0,
        produtosEstoqueBaixo: baixoEstoque,
        contasVencidas: contasVenc?.length ?? 0,
        valorContasVencidas: valorVencido,
      };
    },
    enabled: !!lojaId,
  });
}

// ========================================
// MUTATIONS
// ========================================

/**
 * Invalida TODAS as leituras de produto de uma vez.
 *
 * A tabela de Produtos lê de "erp_produto_completo" (singular), os formulários
 * de "erp_produtos" e o PDV de "erp_produtos-com-estoque". Sete pontos de
 * escrita invalidavam cada um a sua chave, e cinco deles usavam
 * "erp_produtos_completo" — com "s" — que nunca existiu. Resultado: importar,
 * criar ou reajustar produto não mudava a lista até um F5. Uma função só,
 * usada em todo lugar, para a grafia não voltar a divergir.
 */
export function invalidarProdutos(qc: ReturnType<typeof useQueryClient>) {
  // o domínio do estoque contém as três chaves de produto e o que depende
  // delas (estoque baixo, lotes vencendo, sugestão de compra, total por produto)
  invalidarDominios(qc, "estoque");
}

export function useCreateProduto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (produto: Partial<Produto>) => {
      const { data, error } = await supabase.from('erp_produtos').insert(produto).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidarProdutos(qc),
  });
}

export function useUpdateProduto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Produto> & { id: string }) => {
      const { data, error } = await supabase.from('erp_produtos').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    // o histórico de preço e custo (ficha do produto) vem da auditoria: recarrega junto
    onSuccess: () => { invalidarProdutos(qc); qc.invalidateQueries({ queryKey: ['erp_auditoria'] }); },
  });
}

export function useUpdateEstoque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ produtoId, lojaId, quantidade }: { produtoId: string; lojaId: string; quantidade: number }) => {
      const { data, error } = await supabase
        .from("erp_estoque")
        .upsert({ produto_id: produtoId, loja_id: lojaId, quantidade, updated_at: new Date().toISOString() })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, "estoque");
      qc.invalidateQueries({ queryKey: ["erp_estoque"] });
      qc.invalidateQueries({ queryKey: ["erp_produtos-com-estoque"] });
      qc.invalidateQueries({ queryKey: ["erp_dashboard-stats"] });
    },
  });
}

// ========================================
// FORNECEDORES
// ========================================
export function useFornecedores() {
  return useQuery<Pessoa[]>({
    queryKey: ['erp_fornecedores'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('erp_pessoas')
        .select('*')
        .eq('ativo', true)
        .eq('eh_fornecedor', true)
        .order('nome_razao');
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// CONTAS (MUTATIONS)
// ========================================
export function useCreateConta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (conta: Partial<Conta>) => {
      const { data, error } = await supabase
        .from('erp_contas')
        .insert(conta)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, "contas");
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
      qc.invalidateQueries({ queryKey: ['erp_contas-vencidas'] });
      qc.invalidateQueries({ queryKey: ['erp_dashboard-stats'] });
    },
  });
}

export function useUpdateConta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Conta> & { id: string }) => {
      const { data, error } = await supabase
        .from('erp_contas')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, "contas");
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
      qc.invalidateQueries({ queryKey: ['erp_contas-vencidas'] });
    },
  });
}

export function useDeleteConta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_contas').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidarDominios(qc, "contas");
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
      qc.invalidateQueries({ queryKey: ['erp_contas-vencidas'] });
    },
  });
}

// ========================================
// AGENDA COMPROMISSOS
// ========================================
export function useAgendaCompromissos(usuarioId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_agenda', usuarioId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !usuarioId) return [];
      const { data, error } = await supabase
        .from('erp_agenda_compromissos')
        .select('*')
        .eq('usuario_id', usuarioId)
        .order('data_inicio', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!usuarioId,
  });
}

export function useCreateAgendaItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase
        .from('erp_agenda_compromissos')
        .insert(item)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_agenda'] }),
  });
}

export function useToggleAgendaItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { data, error } = await supabase
        .from('erp_agenda_compromissos')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_agenda'] }),
  });
}

export function useDeleteAgendaItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_agenda_compromissos').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_agenda'] }),
  });
}

// ========================================
// LOTES
// ========================================
export function useLotes(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_lotes', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // Faz 3 queries em paralelo: lotes, produtos e estoque
      // em páginas: lotes, catálogo e estoque passam de 1000 linhas (ver ler-tudo.ts)
      const [lotesData, produtosData, estoqueData] = await Promise.all([
        lerTudo<any>(() => supabase
          .from('erp_lotes')
          .select('*')
          .order('data_validade', { ascending: true })
          .order('id')),
        lerTudo<any>(() => supabase
          .from('erp_produtos')
          .select('id, sku, nome, marca, unidade, estoque_minimo, preco_custo, preco_venda, controla_lote, ativo')
          .order('id')),
        lerTudo<any>(() => lojaId
          ? supabase.from('erp_estoque').select('*').eq('loja_id', lojaId).order('id')
          : supabase.from('erp_estoque').select('*').order('id')),
      ]);
      const lotesRes = { data: lotesData };
      const produtosRes = { data: produtosData };
      const estoqueRes = { data: estoqueData };

      // Mapas para lookup rpido
      const produtoMap: Record<string, any> = {};
      for (const p of produtosRes.data ?? []) produtoMap[p.id] = p;

      const estoqueMap: Record<string, Record<string, number>> = {};
      for (const e of estoqueRes.data ?? []) {
        if (!estoqueMap[e.produto_id]) estoqueMap[e.produto_id] = {};
        estoqueMap[e.produto_id][e.loja_id] = Number(e.quantidade);
      }

      // Enriquece cada lote com dados do produto + estoque
      let result = (lotesRes.data ?? []).map((l: any) => {
        const produto = produtoMap[l.produto_id] || {};
        const estoquePorLoja = estoqueMap[l.produto_id] || {};
        const estoqueTotal = Object.values(estoquePorLoja).reduce((s: number, v: any) => s + Number(v), 0);
        const estoqueLoja = Number(estoquePorLoja[l.loja_id] ?? 0);
        const estoqueMinimo = Number(produto.estoque_minimo ?? 0);

        return {
          ...l,
          // Produto
          produto_sku: produto.sku,
          produto_nome: produto.nome,
          produto_marca: produto.marca,
          produto_unidade: produto.unidade ?? "UN",
          produto_estoque_minimo: estoqueMinimo,
          produto_preco_custo: Number(produto.preco_custo ?? 0),
          produto_preco_venda: Number(produto.preco_venda ?? 0),
          produto_ativo: produto.ativo !== false,
          produto_controla_lote: produto.controla_lote === true,
          // Estoque
          estoque_total: estoqueTotal,
          estoque_loja: estoqueLoja,
          // Status calculado
          status_estoque: estoqueLoja === 0
            ? "sem_estoque"
            : estoqueLoja <= estoqueMinimo
              ? "baixo"
              : "ok",
        };
      });

      // Filtra por loja se especificado (filtro client-side pois j temos o join)
      if (lojaId) {
        result = result.filter((l) => l.loja_id === lojaId);
      }

      return result;
    },
  });
}

export function useCreateLote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (lote: any) => {
      const { data, error } = await supabase.from('erp_lotes').insert(lote).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_lotes'] });
      qc.invalidateQueries({ queryKey: ['erp_lotes-vencendo'] });
      qc.invalidateQueries({ queryKey: ['erp_produto_completo'] });
      qc.invalidateQueries({ queryKey: ['erp_produto_total'] });
    },
  });
}

export function useUpdateLote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: any) => {
      const { data, error } = await supabase
        .from('erp_lotes')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_lotes'] });
      qc.invalidateQueries({ queryKey: ['erp_lotes-vencendo'] });
      qc.invalidateQueries({ queryKey: ['erp_produto_completo'] });
      qc.invalidateQueries({ queryKey: ['erp_produto_total'] });
    },
  });
}

export function useDeleteLote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_lotes').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_lotes'] });
      qc.invalidateQueries({ queryKey: ['erp_lotes-vencendo'] });
      qc.invalidateQueries({ queryKey: ['erp_produto_completo'] });
      qc.invalidateQueries({ queryKey: ['erp_produto_total'] });
    },
  });
}

// ========================================
// NOTIFICAES
// ========================================
export function useNotificacoes(usuarioId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_notificacoes', usuarioId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !usuarioId) return [];
      const { data, error } = await supabase
        .from('erp_notificacoes')
        .select('*')
        .eq('usuario_id', usuarioId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!usuarioId,
  });
}

export function useCreateNotificacao() {
  return useMutation({
    mutationFn: async (notif: any) => {
      const { data, error } = await supabase.from('erp_notificacoes').insert(notif).select().single();
      if (error) throw error;
      return data;
    },
  });
}

export function useMarcarNotificacaoLida() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('erp_notificacoes')
        .update({ lida: true, data_leitura: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    // era 'erp_feature_flags' — a notificação continuava aparecendo como
    // não lida até a próxima recarga da página
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_notificacoes'] }),
  });
}

// ---- permissões padrão por papel (Usuários e Permissões › Papéis) ----

export function usePapelPermissoes() {
  return useQuery<PapelPermissoes[]>({
    queryKey: ["erp_papel_permissoes"],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from("erp_papel_permissoes")
        .select("*")
        .order("papel");
      if (error) throw error;
      // o can() do store lê deste mapa; manter os dois em dia na mesma leitura
      useAuthStore.getState().setPapelPermissoes(mapaPapelPermissoes(data ?? []));
      return (data ?? []) as PapelPermissoes[];
    },
  });
}

export function useSalvarPapelPermissoes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ papel, permissoes, userId }: { papel: string; permissoes: string[]; userId?: string }) => {
      const { error } = await supabase
        .from("erp_papel_permissoes")
        .upsert({ papel, permissoes, updated_at: new Date().toISOString(), updated_by: userId ?? null });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_papel_permissoes"] }),
  });
}

// ========================================
// CAIXA / FRENTE DE CAIXA PDV
// ========================================

export function useCaixas(lojaId?: string) {
  return useQuery<Caixa[]>({
    queryKey: ['erp_caixa', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('vw_caixa_resumo')
        .select(`
          *,
          loja:erp_lojas(id, nome, apelido),
          usuario:erp_usuarios!erp_caixa_usuario_id_fkey(id, nome)
        `)
        .order('data_abertura', { ascending: false })
        .limit(100);
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      // As colunas total_vendas/total_sangrias/total_entradas_extras da tabela
      // nunca são preenchidas — ficam em 0 até o fechamento. Quem tem o número
      // certo são os campos *_real da view. useCaixaAberto e useCaixaPorId já
      // faziam esta tradução; esta lista ficou de fora, então o card "Caixa
      // Atual" e o "Histórico de Caixas" mostravam R$ 0,00 de vendas ao lado
      // de um cartão dizendo "Vendas hoje R$ 209,80" — a mesma tela se
      // contradizendo. É o resto do BUG-01-05 da auditoria.
      return (data ?? []).map(comTotaisReais) as any;
    },
  });
}

/**
 * A view vw_caixa_resumo soma o movimento real do caixa (vendas, sangrias,
 * entradas) — as colunas total_* da tabela nunca foram alimentadas e ficavam
 * em zero, o que fazia o fechamento pedir só o saldo inicial de volta.
 * Aqui os totais reais entram no lugar dos nomes que as telas já usam.
 */
function comTotaisReais(c: any) {
  if (!c) return c;
  return {
    ...c,
    total_vendas: Number(c.total_vendas_real ?? c.total_vendas ?? 0),
    total_sangrias: Number(c.total_sangrias_real ?? c.total_sangrias ?? 0),
    total_entradas_extras: Number(c.total_entradas_extras_real ?? c.total_entradas_extras ?? 0),
    valor_troco: Number(c.valor_troco_real ?? c.valor_troco ?? 0),
    valor_esperado_gaveta: Number(c.valor_esperado_gaveta ?? 0),
  };
}

/**
 * Todos os caixas abertos no nome do usuário, do mais recente para o mais
 * antigo.
 *
 * Era um só, com `.maybeSingle()`. Desde que o admin pode manter mais de um
 * caixa aberto (migration 092), `maybeSingle` daria erro ao encontrar dois —
 * e a frente de caixa abriria em branco sem dizer por quê.
 */
export function useCaixasAbertosDoUsuario(usuarioId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_caixa-aberto', usuarioId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !usuarioId) return [];
      const { data, error } = await supabase
        .from('vw_caixa_resumo')
        .select('*')
        .eq('usuario_id', usuarioId)
        .eq('status', 'aberto')
        .is('data_fechamento', null)
        .order('data_abertura', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((c) => comTotaisReais(c)) as any[];
    },
    enabled: !!usuarioId,
  });
}

/**
 * Turnos abertos nesta filial que o VENDEDOR pode operar além dos dele: os
 * abertos por alguém de função acima, nos caixas que o master liberou para
 * ele (erp.caixas_operaveis, migration 113). A regra é do banco porque a RLS
 * de erp_usuarios não deixa o vendedor ler o papel de quem abriu — e é o
 * mesmo banco que confere de novo em registrar_venda_pdv.
 *
 * Cada caixa vem com as colunas de vw_caixa_resumo (esperado na gaveta,
 * vendas por forma…), o nome de quem abriu (`operador_nome`) e o do caixa
 * (`ponto_nome`). A chave está no domínio "caixa" (dominios-cache): a venda
 * relê esta lista — sem isso o resumo do caixa alheio ficaria o da abertura,
 * o mesmo defeito do esperado na gaveta.
 */
export function useCaixasOperaveis(usuarioId?: string, lojaId?: string | null, ativo = true) {
  return useQuery<any[]>({
    queryKey: ['erp_caixa-operaveis', usuarioId, lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !usuarioId || !lojaId) return [];
      const { data, error } = await supabase.schema('erp').rpc('caixas_operaveis', { p_loja: lojaId });
      if (error) throw error;
      return ((data as any[] | null) ?? []).map((c) => comTotaisReais(c));
    },
    enabled: ativo && !!usuarioId && !!lojaId,
    // Quem abriu fecha o turno quando quiser; sem reler, a frente do vendedor
    // ficaria num caixa que o banco já recusa.
    refetchInterval: 60_000,
  });
}

/** O caixa aberto mais recente. Mesma queryKey: uma requisição só. */
export function useCaixaAberto(usuarioId?: string) {
  const q = useCaixasAbertosDoUsuario(usuarioId);
  return { ...q, data: (q.data?.[0] ?? null) as Caixa | null };
}

/**
 * Caixas que a conta pode abrir (migration 092).
 * Lista vazia = sem restrição; é o que mantém as contas antigas funcionando.
 */
export function useCaixasPermitidos(usuarioId?: string) {
  return useQuery<string[]>({
    queryKey: ['erp_usuario_pontos_venda', usuarioId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !usuarioId) return [];
      const { data, error } = await supabase
        .from('erp_usuario_pontos_venda')
        .select('ponto_venda_id')
        .eq('usuario_id', usuarioId);
      if (error) throw error;
      return (data ?? []).map((r: any) => r.ponto_venda_id);
    },
    enabled: !!usuarioId,
  });
}

/** Grava a lista inteira de uma conta: apaga o que saiu, insere o que entrou. */
export function useDefinirCaixasPermitidos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ usuarioId, pontos }: { usuarioId: string; pontos: string[] }) => {
      const { error: errDel } = await supabase
        .from('erp_usuario_pontos_venda')
        .delete()
        .eq('usuario_id', usuarioId);
      if (errDel) throw errDel;
      if (pontos.length > 0) {
        const { error } = await supabase
          .from('erp_usuario_pontos_venda')
          .insert(pontos.map((ponto_venda_id) => ({ usuario_id: usuarioId, ponto_venda_id })));
        if (error) throw error;
      }
      return { usuarioId, pontos };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_usuario_pontos_venda'] }),
  });
}

/** Todos os caixas cadastrados, de todas as lojas — para a tela de usuários. */
export function useTodosPontosVenda() {
  return useQuery<any[]>({
    queryKey: ['erp_pontos_venda_todos'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('erp_pontos_venda')
        .select('*, loja:erp_lojas(apelido, nome)')
        .eq('ativo', true)
        .order('numero');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCaixaPorId(caixaId?: string) {
  return useQuery<Caixa | null>({
    queryKey: ['erp_caixa', caixaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !caixaId) return null;
      const { data, error } = await supabase
        .from('vw_caixa_resumo')
        .select(`
          *,
          loja:erp_lojas(*),
          usuario:erp_usuarios!erp_caixa_usuario_id_fkey(id, nome)
        `)
        .eq('id', caixaId)
        .single();
      if (error) throw error;
      return comTotaisReais(data) as any;
    },
    enabled: !!caixaId,
  });
}

export function useCreateCaixa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (caixa: Partial<Caixa>) => {
      const { data, error } = await supabase
        .from('erp_caixa')
        .insert({ ...caixa, status: 'aberto' })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, "caixa");
      qc.invalidateQueries({ queryKey: ['erp_caixa'] });
      qc.invalidateQueries({ queryKey: ['erp_caixa-aberto'] });
    },
  });
}

export function useFecharCaixa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      caixaId,
      valorFinal,
      valorDinheiro,
      valorPix,
      valorCartaoCredito,
      valorCartaoDebito,
      valorCrediario,
      valorBoleto,
      valorOutros,
      observacoes,
      encerradoPor,
    }: {
      caixaId: string;
      valorFinal: number;
      valorDinheiro?: number;
      valorPix?: number;
      valorCartaoCredito?: number;
      valorCartaoDebito?: number;
      valorCrediario?: number;
      valorBoleto?: number;
      valorOutros?: number;
      observacoes?: string;
      encerradoPor?: string;
    }) => {
      const { error: errorCaixa } = await supabase
        .from('erp_caixa')
        .update({
          status: 'fechado',
          data_fechamento: new Date().toISOString(),
          valor_final: valorFinal,
          encerrado_por: encerradoPor,
          observacoes,
        })
        .eq('id', caixaId);
      if (errorCaixa) throw errorCaixa;

      // Da VIEW, não da tabela: erp_caixa.total_vendas, total_sangrias e
      // total_entradas_extras nunca são preenchidas — ficam 0.00 sempre. Lendo
      // dali, o fechamento gravava "vendas: R$ 0,00" mesmo com venda no caixa,
      // e a diferença saía igual ao valor vendido: um caixa de 19/09 com venda
      // de R$ 89 em dinheiro registrou R$ 89 de diferença que não existia.
      const { data: caixa } = await supabase
        .from('vw_caixa_resumo')
        .select('*')
        .eq('id', caixaId)
        .single();

      if (caixa) {
        // esperado na gaveta é só dinheiro vivo; a view já faz essa conta
        const diferenca = valorFinal - Number(caixa.valor_esperado_gaveta ?? 0);
        // Upsert por caixa_id: evita duplicidade caso um trigger do banco
        // também registre o fechamento (UNIQUE em caixa_id no banco)
        const { error: errorFechamento } = await supabase
          .from('erp_fechamentos_caixa')
          .upsert({
            caixa_id: caixaId,
            usuario_id: caixa.usuario_id,
            data_fechamento: new Date().toISOString(),
            valor_inicial: caixa.valor_inicial,
            valor_final: valorFinal,
            valor_vendas: Number(caixa.total_vendas_real ?? 0),
            valor_sangrias: Number(caixa.total_sangrias_real ?? 0),
            valor_entradas: Number(caixa.total_entradas_extras_real ?? 0),
            valor_troco: Number(caixa.valor_troco_real ?? 0),
            valor_dinheiro: valorDinheiro ?? 0,
            valor_pix: valorPix ?? 0,
            valor_cartao_credito: valorCartaoCredito ?? 0,
            valor_cartao_debito: valorCartaoDebito ?? 0,
            valor_crediario: valorCrediario ?? 0,
            valor_boleto: valorBoleto ?? 0,
            valor_outros: valorOutros ?? 0,
            diferenca,
            observacoes,
          }, { onConflict: 'caixa_id' });
        if (errorFechamento) throw errorFechamento;
      }

      return { success: true };
    },
    onSuccess: () => {
      invalidarDominios(qc, "caixa");
      qc.invalidateQueries({ queryKey: ['erp_caixa'] });
      qc.invalidateQueries({ queryKey: ['erp_caixa-aberto'] });
      qc.invalidateQueries({ queryKey: ['erp_fechamentos-caixa'] });
    },
  });
}

export function useFechamentosCaixa(caixaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_fechamentos-caixa', caixaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_fechamentos_caixa')
        .select('*')
        .order('data_fechamento', { ascending: false })
        .limit(100);
      if (caixaId) query = query.eq('caixa_id', caixaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// RELATÓRIOS
//
// Hooks próprios, separados dos da operação: o relatório precisa do
// período inteiro, e os hooks de tela têm limit baixo (useVendas para em
// 200 linhas) porque alimentam listas, não fechamento de mês. Um relatório
// truncado em silêncio é pior que nenhum — some faturamento sem avisar.
// ========================================

export function useRelatorioVendas(f: { lojaId?: string; de: string; ate: string }) {
  return useQuery<any[]>({
    queryKey: ["erp_rel_vendas", f],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .from("erp_vendas")
        .select("*, itens:erp_venda_itens(id, nome, quantidade, preco_unitario, subtotal, produto_id), cliente:erp_pessoas(id, nome_razao, cpf_cnpj), loja:erp_lojas(id, apelido, nome)")
        .gte("data_venda", f.de)
        .lte("data_venda", f.ate + "T23:59:59")
        .order("data_venda", { ascending: false })
        .limit(5000);
      if (f.lojaId) q = q.eq("loja_id", f.lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!f.de && !!f.ate,
  });
}

/** Fechamentos de caixa do período, com o caixa e quem operou. */
export function useRelatorioFechamentos(f: { lojaId?: string; de: string; ate: string }) {
  return useQuery<any[]>({
    queryKey: ["erp_rel_fechamentos", f],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const q = supabase
        .from("erp_fechamentos_caixa")
        .select("*, caixa:erp_caixa(id, numero_caixa, loja_id, data_abertura, usuario_id, ponto:erp_pontos_venda(nome, numero))")
        .gte("data_fechamento", f.de)
        .lte("data_fechamento", f.ate + "T23:59:59")
        .order("data_fechamento", { ascending: false })
        .limit(2000);
      const { data, error } = await q;
      if (error) throw error;
      const linhas = (data ?? []) as any[];
      // o filtro de loja vive no caixa, não no fechamento
      return f.lojaId ? linhas.filter((l) => l.caixa?.loja_id === f.lojaId) : linhas;
    },
    enabled: !!f.de && !!f.ate,
  });
}

// ---- pontos de venda: os caixas fisicos de cada loja ----

export function usePontosVenda(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ["erp_pontos_venda", lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase.from("erp_pontos_venda").select("*").eq("ativo", true).order("numero");
      if (lojaId) q = q.eq("loja_id", lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!lojaId,
  });
}

/**
 * Cria N caixas na loja, já com nome "Caixa <número>" na sequência dela.
 * A numeração é feita no banco com a loja travada — calculada aqui, dois
 * cliques ao mesmo tempo criariam o mesmo número (migration 094).
 */
export function useCriarPontosVenda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ lojaId, quantidade }: { lojaId: string; quantidade: number }) => {
      const { data, error } = await supabase.schema("erp").rpc("criar_pontos_venda", {
        p_loja_id: lojaId, p_quantidade: quantidade,
      });
      if (error) throw error;
      return (data ?? []) as any[];
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_pontos_venda"] });
      qc.invalidateQueries({ queryKey: ["erp_pontos_venda_todos"] });
    },
  });
}

/** Renomeia um caixa. O número não muda: é ele que está nos turnos já fechados. */
export function useRenomearPontoVenda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, nome }: { id: string; nome: string }) => {
      const limpo = nome.trim();
      if (!limpo) throw new Error("O nome do caixa não pode ficar vazio.");
      const { data, error } = await supabase.from("erp_pontos_venda")
        .update({ nome: limpo }).eq("id", id).select().single();
      if (error) {
        // índice único de nome por loja (migration 094)
        if ((error as any).code === "23505") throw new Error(`Já existe um caixa chamado "${limpo}" nesta loja.`);
        throw error;
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_pontos_venda"] });
      qc.invalidateQueries({ queryKey: ["erp_pontos_venda_todos"] });
    },
  });
}

/**
 * Apaga um caixa. Com turnos no histórico ele é ARQUIVADO — some das listas,
 * mas os turnos continuam dizendo de qual caixa foram. Devolve o que o banco
 * fez: "apagado" ou "arquivado".
 */
export function useRemoverPontoVenda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.schema("erp").rpc("remover_ponto_venda", { p_id: id });
      if (error) throw error;
      return data as "apagado" | "arquivado";
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_pontos_venda"] });
      qc.invalidateQueries({ queryKey: ["erp_pontos_venda_todos"] });
    },
  });
}

export function useCaixaConfig() {
  return useQuery<{ quantidade_caixas: number }>({
    queryKey: ['erp_caixa-config'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return { quantidade_caixas: 2 };
      const { data, error } = await supabase
        .from('erp_configuracoes_sistema')
        .select('valor')
        .eq('chave', 'quantidade_caixas')
        .maybeSingle();
      if (error || !data) return { quantidade_caixas: 2 };
      const num = parseInt(data.valor || '2', 10);
      return { quantidade_caixas: isNaN(num) ? 2 : num };
    },
  });
}

export function useUpdateCaixaConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (quantidadeCaixas: number) => {
      const { data, error } = await supabase
        .from('erp_configuracoes_sistema')
        .upsert(
          { chave: 'quantidade_caixas', valor: String(quantidadeCaixas), categoria: 'caixa' },
          { onConflict: 'chave' }
        )
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_caixa-config'] });
      qc.invalidateQueries({ queryKey: ['erp_configuracoes_gerais'] });
    },
  });
}

// Nova verso de useCreateVenda com integrao de caixa
export function useCreateVenda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (venda: Partial<Venda> & { itens: any[]; caixa_id?: string }) => {
      const { itens, ...vendaData } = venda;
      const { data: vendaCriada, error } = await supabase
        .from('erp_vendas')
        .insert(vendaData)
        .select()
        .single();
      if (error) throw error;

      if (itens && itens.length > 0) {
        const { error: errItens } = await supabase
          .from('erp_venda_itens')
          .insert(itens.map((i) => ({ ...i, venda_id: vendaCriada.id })));
        if (errItens) throw errItens;
      }

      if (venda.caixa_id) {
        const { data: caixa } = await supabase
          .from('erp_caixa')
          .select('total_vendas, valor_troco')
          .eq('id', venda.caixa_id)
          .single();
        if (caixa) {
          await supabase
            .from('erp_caixa')
            .update({
              total_vendas: (caixa.total_vendas ?? 0) + Number(venda.total),
              valor_troco: (caixa.valor_troco ?? 0) + Number(venda.troco ?? 0),
            })
            .eq('id', venda.caixa_id);
        }
      }

      return vendaCriada;
    },
    onSuccess: () => {
      invalidarDominios(qc, ...DOMINIOS_DA_VENDA);
      qc.invalidateQueries({ queryKey: ['erp_vendas'] });
      qc.invalidateQueries({ queryKey: ['erp_dashboard-stats'] });
      qc.invalidateQueries({ queryKey: ['erp_vendas-por-dia'] });
      qc.invalidateQueries({ queryKey: ['erp_vendas-hoje'] });
      qc.invalidateQueries({ queryKey: ['erp_top-produtos'] });
      qc.invalidateQueries({ queryKey: ['erp_caixa'] });
      qc.invalidateQueries({ queryKey: ['erp_caixa'] });
    },
  });
}

// Atualizar estoque aps venda (baixa atmica via RPC no banco)
export function useBaixarEstoqueVenda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      lojaId,
      itens,
      origem = 'venda',
      documentoId,
    }: { lojaId: string; itens: any[]; origem?: string; documentoId?: string }) => {
      const pItens = itens
        .filter((item) => item.produto_id && Number(item.quantidade) > 0)
        .map((item) => ({
          produto_id: item.produto_id,
          quantidade: Number(item.quantidade),
        }));
      if (pItens.length === 0) return { success: true };

      const { error } = await supabase
        .schema('erp')
        .rpc('baixar_estoque_atomico', {
          p_loja_id: lojaId,
          p_itens: pItens,
          p_origem: origem,
          p_documento_id: documentoId ?? null,
        });
      if (error) throw new Error(`Falha na baixa de estoque: ${error.message}`);
      return { success: true };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_estoque'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque_movimentacoes'] });
    },
  });
}

// ========================================
// VIEWS
// ========================================
export function useEstoqueBaixo(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_estoque-baixo', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('v_erp_estoque_baixo')
        .select('*')
        .order('deficit', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useLotesVencendo(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_lotes-vencendo', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('v_erp_lotes_vencendo')
        .select('*')
        .order('dias_para_vencer', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useAniversariantes() {
  return useQuery<any[]>({
    queryKey: ['erp_aniversariantes'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('v_erp_aniversariantes_mes')
        .select('*')
        .order('dia');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useFluxoCaixa(lojaId?: string, dataInicio?: string, dataFim?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_fluxo-caixa', lojaId, dataInicio, dataFim],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('v_erp_fluxo_caixa')
        .select('*')
        .order('data', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      if (dataInicio) query = query.gte('data', dataInicio);
      if (dataFim) query = query.lte('data', dataFim);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useTopProdutosView(lojaId?: string, limite: number = 10) {
  return useQuery<any[]>({
    queryKey: ['erp_top-produtos-view', lojaId, limite],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('v_erp_top_produtos')
        .select('*')
        .order('receita_total', { ascending: false })
        .limit(limite);
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// BOLETOS / CHEQUES / PROMISSRIAS
// ========================================
export function useBoletos(filters?: { lojaId?: string; status?: string }) {
  return useQuery<any[]>({
    queryKey: ['erp_boletos', filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_boletos')
        .select('*')
        .order('data_vencimento', { ascending: true });
      if (filters?.lojaId) query = query.eq('loja_id', filters.lojaId);
      if (filters?.status) query = query.eq('status', filters.status);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCheques(filters?: { lojaId?: string; status?: string }) {
  return useQuery<any[]>({
    queryKey: ['erp_cheques', filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_cheques')
        .select('*')
        .order('data_vencimento', { ascending: true });
      if (filters?.lojaId) query = query.eq('loja_id', filters.lojaId);
      if (filters?.status) query = query.eq('status', filters.status);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function usePromissorias(filters?: { lojaId?: string; status?: string }) {
  return useQuery<any[]>({
    queryKey: ['erp_promissorias', filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_promissorias')
        .select('*')
        .order('data_vencimento', { ascending: true });
      if (filters?.lojaId) query = query.eq('loja_id', filters.lojaId);
      if (filters?.status) query = query.eq('status', filters.status);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// SANGRIAS / ENTRADAS EXTRAS
// ========================================
export function useSangrias(caixaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_sangrias', caixaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_sangrias')
        .select('*')
        .order('data_hora', { ascending: false });
      if (caixaId) query = query.eq('caixa_id', caixaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateSangria() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sangria: any) => {
      const { data, error } = await supabase.from('erp_sangrias').insert(sangria).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, "caixa");
      qc.invalidateQueries({ queryKey: ['erp_sangrias'] });
      qc.invalidateQueries({ queryKey: ['erp_caixa'] });
      qc.invalidateQueries({ queryKey: ['erp_caixa-aberto'] });
    },
  });
}

// =====================================
// NFE ENTRADA (Importao de XML)
// =====================================
export function useNFeEntrada(filters?: { lojaId?: string; status?: string }) {
  return useQuery<any[]>({
    queryKey: ['erp_nfe_entrada', filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_nfe_entrada')
        .select('*')
        .order('data_emissao', { ascending: false })
        .limit(200);
      if (filters?.lojaId) query = query.eq('loja_id', filters.lojaId);
      if (filters?.status) query = query.eq('status', filters.status);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateNFeEntrada() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase
        .from('erp_nfe_entrada')
        .insert(item)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_nfe_entrada'] }),
  });
}

export function useUpdateNFeEntrada() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: any) => {
      const { data, error } = await supabase
        .from('erp_nfe_entrada')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_nfe_entrada'] }),
  });
}

export function useDeleteNFeEntrada() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_nfe_entrada').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_nfe_entrada'] }),
  });
}

/**
 * Importa uma NFe completa: cria produtos novos (se necessrio), atualiza estoque,
 * cria compra e registra os itens. Tudo em uma transao lgica.
 */
export function useImportarNFe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      loja_id: string;
      usuario_id: string;
      nfe: any;
      itens: any[]; // itens com produto_id mapeado
      fornecedor_id?: string;
    }) => {
      const { loja_id, usuario_id, nfe, itens, fornecedor_id } = params;

      // 0. Bloquear reimportação da mesma NFe (por chave de acesso)
      if (nfe.chave_acesso) {
        const { data: jaImportada, error: dupErr } = await supabase
          .from('erp_nfe_entrada')
          .select('id, numero, serie')
          .eq('chave_acesso', nfe.chave_acesso)
          .maybeSingle();
        if (dupErr) throw dupErr;
        if (jaImportada) {
          throw new Error(
            `Esta NFe (chave ${nfe.chave_acesso}) já foi importada anteriormente (NFe ${jaImportada.numero}/${jaImportada.serie}).`
          );
        }
      }

      // 1. Criar/buscar fornecedor
      let fId = fornecedor_id;
      if (!fId && nfe.emitente.cnpj) {
        const { data: existente } = await supabase
          .from('erp_pessoas')
          .select('id')
          .eq('cpf_cnpj', nfe.emitente.cnpj)
          .maybeSingle();

        if (existente) {
          fId = existente.id;
          // completa o que faltar no cadastro (IE, endereço, IBGE): a NF-e de
          // devolução a este fornecedor precisa deles
          const { data: atual } = await supabase.from('erp_pessoas')
            .select('inscricao_estadual, endereco, codigo_municipio_ibge, uf').eq('id', existente.id).maybeSingle();
          const completar: Record<string, unknown> = {};
          if (!atual?.inscricao_estadual && nfe.emitente.ie) completar.inscricao_estadual = nfe.emitente.ie;
          if (!atual?.endereco && nfe.emitente.endereco) completar.endereco = nfe.emitente.endereco;
          if (!atual?.codigo_municipio_ibge && (nfe.emitente.endereco as any)?.codigo_municipio) completar.codigo_municipio_ibge = (nfe.emitente.endereco as any).codigo_municipio;
          if (!atual?.uf && nfe.emitente.endereco?.uf) completar.uf = nfe.emitente.endereco.uf;
          if (Object.keys(completar).length) await supabase.from('erp_pessoas').update(completar).eq('id', existente.id);
        } else {
          const { data: novo, error: novoErr } = await supabase
            .from('erp_pessoas')
            .insert({
              tipo: nfe.emitente.cnpj.length === 11 ? 'fisica' : 'juridica',
              cpf_cnpj: nfe.emitente.cnpj,
              nome_razao: nfe.emitente.nome,
              nome_fantasia: nfe.emitente.fantasia || null,
              email: null,
              telefone: null,
              endereco: nfe.emitente.endereco || null,
              inscricao_estadual: nfe.emitente.ie || null,
              uf: nfe.emitente.endereco?.uf || null,
              codigo_municipio_ibge: (nfe.emitente.endereco as any)?.codigo_municipio || null,
              eh_fornecedor: true,
              ativo: true,
            })
            .select()
            .single();
          if (novoErr) throw new Error(`Erro ao cadastrar fornecedor: ${novoErr.message}`);
          fId = novo.id;
        }
      }

      // 2. Criar compra
      const { data: compra, error: compraErr } = await supabase
        .from('erp_compras')
        .insert({
          loja_id,
          fornecedor_id: fId,
          usuario_id,
          data_compra: nfe.data_emissao,
          total: nfe.valor_total,
          status: 'processada',
          observacoes: `Importado da NFe ${nfe.numero}/${nfe.serie}`,
        })
        .select()
        .single();
      if (compraErr) throw compraErr;

      // 3. Criar NFe de entrada
      const { data: nfeEntrada, error: nfeErr } = await supabase
        .from('erp_nfe_entrada')
        .insert({
          loja_id,
          fornecedor_id: fId,
          compra_id: compra.id,
          chave_acesso: nfe.chave_acesso,
          numero: nfe.numero,
          serie: nfe.serie,
          tipo: 'nfe',
          data_emissao: nfe.data_emissao,
          valor_produtos: nfe.valor_produtos,
          valor_frete: nfe.valor_frete,
          valor_seguro: nfe.valor_seguro,
          valor_desconto: nfe.valor_desconto,
          valor_icms: nfe.valor_icms,
          valor_ipi: nfe.valor_ipi,
          valor_pis: nfe.valor_pis,
          valor_cofins: nfe.valor_cofins,
          valor_total: nfe.valor_total,
          emitente_cnpj: nfe.emitente.cnpj,
          emitente_nome: nfe.emitente.nome,
          emitente_fantasia: nfe.emitente.fantasia,
          emitente_endereco: nfe.emitente.endereco || null,
          xml_original: nfe.xml_original,
          status: 'processada',
          usuario_id,
        })
        .select()
        .single();
      if (nfeErr) throw nfeErr;

      // 4. Processar cada item
      for (const item of itens) {
        if (!item.quantidade || Number(item.quantidade) <= 0) {
          throw new Error(
            `Item ${item.numero_item} (${item.nome}) tem quantidade inválida (${item.quantidade}).`
          );
        }
        let produtoId = item.produto_id;

        // Criar produto se no existir
        if (!produtoId || item.acao === 'criar_novo') {
          const sku = item.codigo_produto || `NFe-${nfe.numero}-${item.numero_item}`;
          const precoCusto = item.valor_unitario;
          const precoVenda = precoCusto * (1 + (item.margem_desejada || 0.5));

          const { data: novoProduto, error: prodErr } = await supabase
            .from('erp_produtos')
            .insert({
              sku,
              nome: item.nome,
              codigo_barras: item.codigo_ean || null,
              preco_custo: precoCusto,
              preco_venda: precoVenda,
              unidade: item.unidade || 'UN',
              ncm: item.ncm || null,
              ativo: true,
              tipo_produto: 'revenda',
            })
            .select()
            .single();
          if (prodErr) throw prodErr;
          produtoId = novoProduto.id;
        } else {
          // Atualizar preo de custo se necessrio
          const { error: precoErr } = await supabase
            .from('erp_produtos')
            .update({
              preco_custo: item.valor_unitario,
              updated_at: new Date().toISOString(),
            })
            .eq('id', produtoId);
          if (precoErr) {
            throw new Error(`Erro ao atualizar custo do produto "${item.nome}": ${precoErr.message}`);
          }
        }

        // Criar item da compra
        const { error: compraItemErr } = await supabase.from('erp_compra_itens').insert({
          compra_id: compra.id,
          produto_id: produtoId,
          preco_custo: item.valor_unitario,
          quantidade: item.quantidade,
          subtotal: item.valor_total,
        });
        if (compraItemErr) {
          throw new Error(`Erro ao registrar item da compra "${item.nome}": ${compraItemErr.message}`);
        }

        // Entrada de estoque pela RPC: escritura o kardex e recalcula o
        // custo médio móvel com o custo real da nota (nunca no cliente).
        const { error: creditoErr } = await supabase
          .schema('erp')
          .rpc('creditar_estoque_atomico', {
            p_loja_id: loja_id,
            p_itens: [{
              produto_id: produtoId,
              quantidade: item.quantidade,
              custo_unitario: item.custo_unitario_final ?? item.valor_unitario ?? null,
            }],
            p_origem: 'nfe_entrada',
            p_documento_id: compra.id,
          });
        if (creditoErr) {
          throw new Error(`Erro ao dar entrada no estoque de "${item.nome}": ${creditoErr.message}`);
        }

        // Registrar item da NFe de entrada
        const { error: nfeItemErr } = await supabase.from('erp_nfe_entrada_itens').insert({
          nfe_entrada_id: nfeEntrada.id,
          produto_id: produtoId,
          numero_item: item.numero_item,
          codigo_produto: item.codigo_produto,
          codigo_ean: item.codigo_ean,
          nome: item.nome,
          ncm: item.ncm,
          cfop: item.cfop,
          unidade: item.unidade,
          quantidade: item.quantidade,
          valor_unitario: item.valor_unitario,
          valor_total: item.valor_total,
          valor_desconto: item.valor_desconto || 0,
          icms_origem: item.icms_origem,
          icms_csosn: item.icms_csosn,
          icms_aliquota: item.icms_aliquota || 0,
          icms_valor: item.icms_valor || 0,
          ipi_valor: item.ipi_valor || 0,
          produto_criado: item.acao === 'criar_novo',
          estoque_atualizado: true,
          custo_unitario_final: item.valor_unitario + (item.ipi_valor || 0) / item.quantidade,
        });
        if (nfeItemErr) {
          throw new Error(`Erro ao registrar item da NFe "${item.nome}": ${nfeItemErr.message}`);
        }
      }

      // Contas a pagar: as duplicatas da NF-e trazem o parcelamento real.
      // Sem elas a RPC cai numa parcela única no prazo padrão da loja.
      const { data: parcelas, error: contasErr } = await supabase
        .schema('erp')
        .rpc('gerar_contas_pagar_compra', {
          p_compra_id: compra.id,
          p_duplicatas: nfe.duplicatas ?? [],
        });
      if (contasErr) {
        throw new Error(
          `Estoque e compra registrados, mas falhou ao gerar contas a pagar: ${contasErr.message}`
        );
      }

      return { nfeEntrada, compra, contas_geradas: parcelas ?? 0 };
    },
    onSuccess: () => {
      invalidarDominios(qc, "estoque", "contas", "pessoas");
      qc.invalidateQueries({ queryKey: ['erp_nfe_entrada'] });
      qc.invalidateQueries({ queryKey: ['erp_produtos'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque_movimentacoes'] });
      qc.invalidateQueries({ queryKey: ['erp_compras'] });
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
      qc.invalidateQueries({ queryKey: ['erp_pessoas'] });
    },
  });
}

// =====================================
// REMESSAS ENTRE FILIAIS
// =====================================
export function useRemessas(filters?: { lojaId?: string; status?: string; tipo?: string }) {
  return useQuery<any[]>({
    queryKey: ['erp_remessas', filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_remessas')
        .select(`
          *,
          origem:erp_lojas!loja_origem_id(id, nome, apelido, cnpj, uf),
          destino:erp_lojas!loja_destino_id(id, nome, apelido, cnpj, uf),
          itens:erp_remessa_itens(
            *,
            produto:erp_produtos(id, nome, sku, preco_custo, preco_venda)
          ),
          usuario:erp_usuarios!erp_remessas_usuario_id_fkey(id, nome)
        `)
        .order('data_remessa', { ascending: false })
        .limit(200);
      if (filters?.lojaId) {
        query = query.or(`loja_origem_id.eq.${filters.lojaId},loja_destino_id.eq.${filters.lojaId}`);
      }
      if (filters?.status) query = query.eq('status', filters.status);
      if (filters?.tipo) query = query.eq('tipo', filters.tipo);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateRemessa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: any) => {
      const { itens, ...remessa } = params;

      // Criar remessa
      const { data: novaRemessa, error } = await supabase
        .from('erp_remessas')
        .insert({ ...remessa, status: 'rascunho' })
        .select()
        .single();
      if (error) throw error;

      // Criar itens
      if (itens && itens.length > 0) {
        const itensParaInserir = itens.map((i: any) => ({
          ...i,
          remessa_id: novaRemessa.id,
        }));
        const { error: itensErr } = await supabase
          .from('erp_remessa_itens')
          .insert(itensParaInserir);
        if (itensErr) throw itensErr;

        // Atualizar valor total (produtos + frete + seguro)
        const total = itens.reduce((s: number, i: any) => s + Number(i.subtotal || 0), 0);
        const { error: totalErr } = await supabase
          .from('erp_remessas')
          .update({
            valor_produtos: total,
            valor_total: total + Number(remessa.valor_frete || 0) + Number(remessa.valor_seguro || 0),
          })
          .eq('id', novaRemessa.id);
        if (totalErr) throw totalErr;
      }

      return novaRemessa;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_remessas'] });
      invalidarDominios(qc, "estoque", "contas");
    },
  });
}

export function useUpdateRemessa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: any) => {
      const { data, error } = await supabase
        .from('erp_remessas')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_remessas'] });
      invalidarDominios(qc, "estoque", "contas");
    },
  });
}

export function useDeleteRemessa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_remessas').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_remessas'] });
      invalidarDominios(qc, "estoque", "contas");
    },
  });
}

/**
 * Emite a NF-e da remessa via Edge Function `emitir-nfe` (emissão REAL na SEFAZ
 * pelo microserviço nfe-service — sped-nfe). Substitui a antiga emissão simulada.
 */
export function useEmitirNFeRemessa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ remessa_id, loja_id }: { remessa_id: string; loja_id: string }) => {
      const { data, error } = await supabase.functions.invoke('erp-emitir-nfe', {
        body: { remessa_id, loja_id },
      });
      if (error) {
        // FunctionsHttpError: o corpo tem o motivo real (pré-requisito, rejeição, etc.)
        let detalhe = error.message;
        try {
          const ctx = await (error as any).context?.json?.();
          if (ctx?.erro) detalhe = ctx.faltas ? `${ctx.erro}: ${ctx.faltas.join(', ')}` : ctx.erro;
        } catch { /* mantém a mensagem padrão */ }
        throw new Error(detalhe);
      }
      if (data && data.autorizada === false) {
        throw new Error(`SEFAZ rejeitou (cStat ${data.cstat}): ${data.motivo}`);
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_remessas'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque'] });
      qc.invalidateQueries({ queryKey: ['erp_notas_fiscais'] });
    },
  });
}

/**
 * Emite a NF-e de uma VENDA finalizada via Edge Function `emitir-nfe`.
 */
export function useEmitirNFeVenda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      venda_id, loja_id, tipo = 'nfe',
    }: { venda_id: string; loja_id: string; tipo?: 'nfe' | 'nfce' }) => {
      const { data, error } = await supabase.functions.invoke('erp-emitir-nfe', {
        body: { venda_id, loja_id, tipo },
      });
      if (error) {
        let detalhe = error.message;
        try {
          const ctx = await (error as any).context?.json?.();
          if (ctx?.erro) detalhe = ctx.faltas ? `${ctx.erro}: ${ctx.faltas.join(', ')}` : (ctx.produtos ? `${ctx.erro} (${ctx.produtos.join(', ')})` : ctx.erro);
        } catch { /* mantém a mensagem padrão */ }
        throw new Error(detalhe);
      }
      if (data && data.autorizada === false) {
        throw new Error(`SEFAZ rejeitou (cStat ${data.cstat}): ${data.motivo}`);
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_notas_fiscais'] });
      qc.invalidateQueries({ queryKey: ['erp_notas_fiscais-venda-ids'] });
      qc.invalidateQueries({ queryKey: ['erp_vendas'] });
    },
  });
}

export function useReceberRemessa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ remessa_id, usuario_id }: { remessa_id: string; usuario_id: string }) => {
      // Update condicional: só transiciona se ainda estiver em status recebível.
      // Evita recebimento duplicado por dois usuários simultâneos.
      const { data: atualizadas, error: statusErr } = await supabase
        .from('erp_remessas')
        .update({
          status: 'recebida',
          data_recebimento: new Date().toISOString(),
          recebido_por: usuario_id,
        })
        .eq('id', remessa_id)
        .in('status', ['nf_emitida', 'em_transito'])
        .select();
      if (statusErr) throw statusErr;
      if (!atualizadas || atualizadas.length === 0) {
        throw new Error('Remessa não está em status recebível (já foi recebida ou cancelada).');
      }
      const remessaAtual = atualizadas[0];

      const { data: itensRemessa, error: itensErr } = await supabase
        .from('erp_remessa_itens')
        .select('*')
        .eq('remessa_id', remessa_id);
      if (itensErr) throw itensErr;

      // Crédito de estoque atômico via RPC no banco
      const pItens = (itensRemessa ?? [])
        .filter((i: any) => i.produto_id && Number(i.quantidade) > 0)
        .map((i: any) => ({ produto_id: i.produto_id, quantidade: Number(i.quantidade) }));
      if (pItens.length > 0) {
        const { error: creditoErr } = await supabase
          .schema('erp')
          .rpc('creditar_estoque_atomico', {
            p_loja_id: remessaAtual.loja_destino_id,
            p_itens: pItens,
            p_origem: 'remessa',
            p_documento_id: remessa_id,
          });
        if (creditoErr) throw new Error(`Falha ao creditar estoque no destino: ${creditoErr.message}`);
      }

      // Marcar itens como recebidos
      const { error: marcaErr } = await supabase
        .from('erp_remessa_itens')
        .update({
          estoque_destino_adicionado: true,
          data_entrada_destino: new Date().toISOString(),
        })
        .eq('remessa_id', remessa_id);
      if (marcaErr) throw marcaErr;
    },
    onSuccess: () => {
      invalidarDominios(qc, "estoque", "contas");
      qc.invalidateQueries({ queryKey: ['erp_remessas'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque'] });
    },
  });
}

export function useEntradasExtras(caixaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_entradas-extras', caixaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_entradas_extras')
        .select('*')
        .order('data_hora', { ascending: false });
      if (caixaId) query = query.eq('caixa_id', caixaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateEntradaExtra() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (entrada: any) => {
      const { data, error } = await supabase.from('erp_entradas_extras').insert(entrada).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, "caixa");
      qc.invalidateQueries({ queryKey: ['erp_entradas-extras'] });
      // O caixa também muda: sem isto o "Valor Esperado em Gaveta" ficava
      // sem a entrada até recarregar a página (useCreateSangria já fazia).
      qc.invalidateQueries({ queryKey: ['erp_caixa'] });
      qc.invalidateQueries({ queryKey: ['erp_caixa-aberto'] });
    },
  });
}

// ========================================
// CHAVES PIX / CONTAS BANCRIAS
// ========================================
export function useChavesPix(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_chaves-pix', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_chaves_pix')
        .select('*')
        .eq('ativo', true);
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useContasBancarias(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_contas-bancarias', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_contas_bancarias')
        .select('*')
        .eq('ativo', true);
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useVendasPorDiaView(lojaId?: string, dias: number = 7) {
  return useQuery<any[]>({
    queryKey: ['erp_vendas-por-dia-view', lojaId, dias],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const desde = new Date();
      desde.setDate(desde.getDate() - dias);
      let query = supabase
        .from('v_erp_vendas_por_dia')
        .select('*')
        .gte('dia', desde.toLocaleDateString("sv-SE"))
        .order('dia', { ascending: true });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// REGIES DE ENTREGA
// ========================================
export function useRegioesEntrega(lojaId?: string) {
  return useQuery<RegiaoEntrega[]>({
    queryKey: ['erp_regioes_entrega', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // Região de entrega é cadastro global: a tabela não tem loja_id, e
      // filtrar por ele fazia o PostgREST rejeitar a consulta inteira (400)
      // — a tela mostrava "sem registros" como se não houvesse cadastro.
      const query = supabase.from('erp_regioes_entrega').select('*').eq('ativo', true).order('nome');
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateRegiao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (regiao: Partial<RegiaoEntrega>) => {
      const { data, error } = await supabase.from('erp_regioes_entrega').insert(regiao).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_regioes_entrega'] }),
  });
}

export function useDeleteRegiao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_regioes_entrega').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_regioes_entrega'] }),
  });
}

// ========================================
// TRANSPORTADORAS
// ========================================
export function useTransportadoras(lojaId?: string) {
  return useQuery<Transportadora[]>({
    queryKey: ['erp_transportadoras', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // Mesma história das regiões: cadastro global, sem loja_id.
      const query = supabase.from('erp_transportadoras').select('*').eq('ativo', true).order('nome');
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateTransportadora() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (t: Partial<Transportadora>) => {
      const { data, error } = await supabase.from('erp_transportadoras').insert(t).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_transportadoras'] }),
  });
}

export function useDeleteTransportadora() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_transportadoras').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_transportadoras'] }),
  });
}

// ========================================
// AGENDA TELEFNICA / CONTATOS
// ========================================
export function useContatos(lojaId?: string) {
  return useQuery<Contato[]>({
    queryKey: ['erp_agenda_telefonica', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_agenda_telefonica').select('*').order('nome');
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateContato() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (c: Partial<Contato>) => {
      const { data, error } = await supabase.from('erp_agenda_telefonica').insert(c).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_agenda_telefonica'] }),
  });
}

export function useDeleteContato() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_agenda_telefonica').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_agenda_telefonica'] }),
  });
}

// ========================================
// FUNCIONRIOS
// ========================================
export function useFuncionarios(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_funcionarios', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('erp_funcionarios')
        .select('*, pessoa:erp_pessoas(*)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Quem pode ser escolhido como vendedor. Vem de v_erp_vendedores — sem
 * salário, comissão, PIS, CTPS ou RG.
 *
 * O PDV usava useFuncionarios, que é `select *` de erp_funcionarios: com o
 * caixa logado o balcão recebia a folha de pagamento inteira. A leitura
 * daquela tabela agora exige admin/gerente (migration 078), então o PDV
 * pararia de listar vendedor se continuasse por lá.
 */
export function useVendedores() {
  return useQuery<any[]>({
    queryKey: ['erp_vendedores'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('v_erp_vendedores')
        .select('*')
        .is('data_demissao', null)
        .order('nome');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateFuncionario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (func: any) => {
      const { data, error } = await supabase.from('erp_funcionarios').insert(func).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_funcionarios'] }),
  });
}

export function useUpdateFuncionario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: any) => {
      const { data, error } = await supabase.from('erp_funcionarios').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_funcionarios'] }),
  });
}

export function useDeleteFuncionario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_funcionarios').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_funcionarios'] }),
  });
}

// ========================================
// DOCUMENTOS
// ========================================
export function useDocumentos(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_documentos', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_documentos').select('*').order('data_upload', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateDocumento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (doc: any) => {
      const { data, error } = await supabase.from('erp_documentos').insert(doc).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_documentos'] }),
  });
}

export function useDeleteDocumento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_documentos').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_documentos'] }),
  });
}

// ========================================
// DOWNLOADS
// ========================================
export function useDownloads() {
  return useQuery<any[]>({
    queryKey: ['erp_downloads'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('erp_downloads')
        .select('*')
        .eq('ativo', true)
        .order('categoria', { ascending: true })
        .order('nome');
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// EMAIL MARKETING
// ========================================
export function useEmailMarketing(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_email_marketing', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_email_marketing').select('*').order('created_at', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateEmailMarketing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_email_marketing').insert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_email_marketing'] }),
  });
}

// ========================================
// CLIENTES / FORNECEDORES (CRUD)
// ========================================
export function useCreatePessoa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (pessoa: Partial<Pessoa>) => {
      const { data, error } = await supabase.from('erp_pessoas').insert(pessoa).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, "pessoas");
      qc.invalidateQueries({ queryKey: ['erp_clientes'] });
      qc.invalidateQueries({ queryKey: ['erp_clientes_compras'] });
      qc.invalidateQueries({ queryKey: ['erp_fornecedores'] });
    },
  });
}

export function useUpdatePessoa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Pessoa> & { id: string }) => {
      const { data, error } = await supabase.from('erp_pessoas').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, "pessoas");
      qc.invalidateQueries({ queryKey: ['erp_clientes'] });
      qc.invalidateQueries({ queryKey: ['erp_fornecedores'] });
    },
  });
}

/**
 * Inativa a pessoa. NÃO apaga.
 *
 * O DELETE físico era impossível justamente para quem importa: erp_vendas e
 * erp_contas referenciam erp_pessoas com ON DELETE RESTRICT, então o banco
 * recusava apagar qualquer cliente que já tivesse comprado — e o botão, que
 * se chamava "Inativar", não tinha tratamento de erro: o usuário confirmava e
 * nada acontecia, sem mensagem. Verificado no banco: o DELETE volta com
 * foreign_key_violation.
 *
 * Para apagar de fato o dado pessoal existe o caminho certo, com rastro legal:
 * a fila de Exclusão LGPD, que anonimiza e preserva a nota fiscal.
 */
export function useInativarPessoa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('erp_pessoas').update({ ativo: false }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidarDominios(qc, "pessoas");
      qc.invalidateQueries({ queryKey: ['erp_clientes'] });
      qc.invalidateQueries({ queryKey: ['erp_clientes_compras'] });
      qc.invalidateQueries({ queryKey: ['erp_fornecedores'] });
    },
  });
}

/**
 * Remove apenas o PAPEL, não a pessoa.
 *
 * Na tela de Fornecedores, "Excluir" apagava a pessoa inteira — inclusive
 * quando ela também era cliente com histórico de compras. Tirar o papel deixa
 * o cadastro intacto e só o remove daquela lista.
 */
export function useRemoverPapelPessoa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, papel }: { id: string; papel: 'cliente' | 'fornecedor' }) => {
      const { error } = await supabase
        .from('erp_pessoas')
        .update(papel === 'cliente' ? { eh_cliente: false } : { eh_fornecedor: false })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidarDominios(qc, "pessoas");
      qc.invalidateQueries({ queryKey: ['erp_clientes'] });
      qc.invalidateQueries({ queryKey: ['erp_clientes_compras'] });
      qc.invalidateQueries({ queryKey: ['erp_fornecedores'] });
    },
  });
}

// ========================================
// PEDIDOS / DELIVERY
// ========================================
export function usePedidos(filters?: { lojaId?: string; status?: string }) {
  return useQuery<any[]>({
    queryKey: ['erp_pedidos', filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_pedidos')
        .select('*, cliente:erp_pessoas(nome_razao, telefone, celular), venda:erp_vendas(numero_pedido, total), itens:erp_pedido_itens(id, nome, quantidade, preco_unitario, subtotal)')
        .order('created_at', { ascending: false })
        .limit(200);
      if (filters?.lojaId) query = query.eq('loja_id', filters.lojaId);
      if (filters?.status) query = query.eq('status', filters.status);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Total, recebido e saldo de cada pedido (view vw_pedido_saldo).
 *
 * O saldo vem do banco, não de uma conta no front: o total é itens + taxa de
 * entrega, e quem soma isso na tela erra quando o pedido é editado em outro
 * terminal. Sem filtro de saldo porque o ciclo de pedidos também quer mostrar
 * o pedido já quitado.
 */
export function useSaldosPedidos(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ["erp_pedidos_saldo", lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .from("vw_pedido_saldo")
        .select("*")
        .neq("status", "cancelado")
        .limit(300);
      if (lojaId) q = q.eq("loja_id", lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Recebe a entrada/adiantamento de um pedido (Ctrl+A).
 *
 * Uma RPC só porque são duas gravações que não podem se separar: a entrada no
 * caixa (o dinheiro está na gaveta agora) e o abatimento no pedido. O banco
 * também recusa valor acima do saldo, caixa fechado e pedido cancelado.
 */
export function useAplicarEntradaPedido() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: {
      pedidoId: string; caixaId: string;
      forma: string; valor: number; observacoes?: string;
    }) => {
      const { data, error } = await supabase.schema("erp").rpc("aplicar_entrada_pedido", {
        p_pedido_id: p.pedidoId,
        p_caixa_id: p.caixaId,
        p_forma: p.forma,
        p_valor: p.valor,
        p_observacoes: p.observacoes ?? null,
      });
      if (error) throw error;
      return data as any;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_pedidos_saldo"] });
      qc.invalidateQueries({ queryKey: ["erp_pedidos"] });
      // o dinheiro entrou na gaveta: o esperado do fechamento mudou
      qc.invalidateQueries({ queryKey: ["erp_caixa"] });
      qc.invalidateQueries({ queryKey: ["erp_caixa-aberto"] });
    },
  });
}

export function useUpdatePedidoStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { data, error } = await supabase.from('erp_pedidos').update({ status }).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_pedidos'] });
      invalidarDominios(qc, "pedidos", "pessoas");
    },
  });
}

// ========================================
// NOTAS FISCAIS
// ========================================
export function useNotasFiscais(filters?: { lojaId?: string; tipo?: string; status?: string; finalidade?: number }) {
  return useQuery<any[]>({
    queryKey: ['erp_notas_fiscais', filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // erp_notas_fiscais não tem created_at — ordenar por ele devolvia 400 e a lista nunca carregava
      let query = supabase.from('erp_notas_fiscais').select('*').order('data_emissao', { ascending: false }).limit(200);
      if (filters?.lojaId) query = query.eq('loja_id', filters.lojaId);
      if (filters?.tipo) query = query.eq('tipo', filters.tipo);
      if (filters?.status) query = query.eq('status', filters.status);
      if (filters?.finalidade) query = query.eq('finalidade', filters.finalidade);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Busca apenas os venda_id de TODAS as notas da loja (sem filtro de
 * status/tipo e sem limit) — usado para saber quais vendas já têm NF-e.
 */
export function useNotasFiscaisVendaIds(lojaId?: string) {
  return useQuery<string[]>({
    queryKey: ['erp_notas_fiscais-venda-ids', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_notas_fiscais')
        .select('venda_id')
        .not('venda_id', 'is', null);
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map((n: any) => n.venda_id).filter(Boolean);
    },
  });
}

// ========================================
// AVALIAES / RECOMENDAES (CRM)
// ========================================
export function useAvaliacoes(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_avaliacoes', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_avaliacoes').select('*, cliente:erp_pessoas(nome_razao)').order('data_avaliacao', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// BANDEIRAS CARTO
// ========================================
export function useBandeirasCartao() {
  return useQuery<any[]>({
    queryKey: ['erp_bandeiras_cartao'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase.from('erp_bandeiras_cartao').select('*').eq('ativo', true).order('nome');
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// SERVIOS
// ========================================
export function useServicos(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_servicos', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // erp_servicos nao tem loja_id — servicos sao globais
      const { data, error } = await supabase.from('erp_servicos').select('*').order('nome');
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// KITS
// ========================================
export function useKits(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_kits', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // erp_kits nao tem loja_id — kits sao globais
      const { data, error } = await supabase.from('erp_kits').select('*, itens:erp_kit_itens(*, produto:erp_produtos(nome, preco_venda))').eq('ativo', true).order('nome');
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// CAIXA
// ========================================
export function useCaixaMovimentacoes(caixaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_caixa_movimentacoes', caixaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_caixa_movimentacoes').select('*').order('data_movimento', { ascending: false });
      if (caixaId) query = query.eq('caixa_id', caixaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// COMPRAS
// ========================================
export function useCompras(filters?: { lojaId?: string }) {
  return useQuery<any[]>({
    queryKey: ['erp_compras', filters],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_compras').select('*, fornecedor:erp_pessoas!erp_compras_fornecedor_id_fkey(nome_razao), itens:erp_compra_itens(*)').order('data_compra', { ascending: false }).limit(200);
      if (filters?.lojaId) query = query.eq('loja_id', filters.lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// CERTIFICADOS DIGITAIS / SEFAZ / DADOS EMPRESARIAIS
// ========================================
export function useDadosEmpresariais(lojaId?: string) {
  return useQuery<any | null>({
    queryKey: ['erp_dados_empresariais', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !lojaId) return null;
      const { data, error } = await supabase.from('erp_dados_empresariais').select('*').eq('loja_id', lojaId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useUpsertDadosEmpresariais() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      // onConflict na loja: sem isto, um payload sem `id` virava INSERT e a
      // loja acumulava linhas (migration 072 criou o UNIQUE que sustenta isto)
      const { data, error } = await supabase
        .from('erp_dados_empresariais')
        .upsert(item, { onConflict: 'loja_id' })
        .select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_dados_empresariais'] }),
  });
}

export function useCertificados(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_certificados_digitais', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_certificados_digitais').select('*').order('data_validade', { ascending: true });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Ambiente fiscal da loja para quem NÃO é gestão.
 *
 * erp_configuracoes_sefaz guarda o csc_token — a credencial que assina o
 * QR Code da NFC-e — e o hook de gestão faz `select *`. O balcão precisa
 * saber só se está em homologação; lê daqui, sem a credencial ir parar no
 * navegador de quem opera o caixa.
 */
export function useAmbienteSefaz(lojaId?: string) {
  return useQuery<any | null>({
    queryKey: ['erp_sefaz_ambiente', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !lojaId) return null;
      const { data, error } = await supabase
        .from('v_erp_sefaz_ambiente').select('*').eq('loja_id', lojaId).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!lojaId,
  });
}

export function useConfiguracoesSefaz(lojaId?: string) {
  return useQuery<any | null>({
    queryKey: ['erp_configuracoes_sefaz', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !lojaId) return null;
      const { data, error } = await supabase.from('erp_configuracoes_sefaz').select('*').eq('loja_id', lojaId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

// ========================================
// PARCERIAS / NEGATIVAES / PROTESTOS
// ========================================
export function useParcerias(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_parcerias', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_parcerias').select('*').order('created_at', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useNegativacoes(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_negativacoes', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_negativacoes').select('*').order('data_negativacao', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateNegativacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_negativacoes').insert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_negativacoes'] }),
  });
}

export function useProtestos(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_protestos', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_protestos').select('*').order('data_protesto', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useParcelamentos(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_parcelamentos', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_parcelamentos').select('*').order('data_contrato', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateParcelamento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_parcelamentos').insert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_parcelamentos'] }),
  });
}

// ========================================
// CARTO FIDELIDADE
// ========================================
export function useCartoesFidelidade(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_cartao_fidelidade', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_cartao_fidelidade')
        .select('*, cliente:erp_pessoas(id, nome_razao, cpf_cnpj, telefone)')
        .order('total_pontos_acumulados', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateCartaoFidelidade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_cartao_fidelidade').insert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_cartao_fidelidade'] });
      invalidarDominios(qc, "pessoas", "fidelidade");
    },
  });
}

// ========================================
// MALA DIRETA / TORPEDOS
// ========================================
export function useMalaDireta(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_mala_direta', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_mala_direta').select('*').order('created_at', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useTorpedos(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_torpedos', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_torpedos').select('*').order('created_at', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// RELATRIOS FINANCEIROS  FLUXO DE CAIXA
// ========================================
export interface FluxoCaixaKpis {
  vendas_count: number;
  vendas_finalizadas: number;
  vendas_nao_finalizadas: number;
  vendas_canceladas: number;
  itens_vendidos: number;
  descontos: number;
  custo_total: number;
  lucro_total: number;
  total_geral: number;
}

export function useFluxoCaixaKpis(
  lojaId: string | undefined,
  dataInicio?: string,
  dataFim?: string
) {
  return useQuery<FluxoCaixaKpis>({
    queryKey: ['erp_fluxo-caixa-kpis', lojaId, dataInicio, dataFim],
    queryFn: async () => {
      const empty: FluxoCaixaKpis = {
        vendas_count: 0,
        vendas_finalizadas: 0,
        vendas_nao_finalizadas: 0,
        vendas_canceladas: 0,
        itens_vendidos: 0,
        descontos: 0,
        custo_total: 0,
        lucro_total: 0,
        total_geral: 0,
      };
      if (!isSupabaseConfigured()) return empty;

      let query = supabase
        .from('erp_vendas')
        .select('id, total, custo_total, lucro_total, desconto, status, data_venda')
        .order('data_venda', { ascending: false })
        .limit(2000);
      if (lojaId) query = query.eq('loja_id', lojaId);
      if (dataInicio) query = query.gte('data_venda', dataInicio);
      if (dataFim) query = query.lte('data_venda', dataFim + 'T23:59:59');

      const { data: vendas, error } = await query;
      if (error) throw error;
      if (!vendas || vendas.length === 0) return empty;

      // Buscar itens das vendas do perodo
      const vendaIds = vendas.map((v: any) => v.id);
      const { data: itens } = await supabase
        .from('erp_venda_itens')
        .select('venda_id, quantidade')
        .in('venda_id', vendaIds);

      const itensPorVenda: Record<string, number> = {};
      for (const it of itens ?? []) {
        itensPorVenda[it.venda_id] = (itensPorVenda[it.venda_id] ?? 0) + Number(it.quantidade);
      }

      let finalizadas = 0, naoFinalizadas = 0, canceladas = 0;
      let descontos = 0, custo = 0, lucro = 0, totalGeral = 0;
      let itensVendidos = 0;

      for (const v of vendas) {
        const t = Number(v.total ?? 0);
        const c = Number(v.custo_total ?? 0);
        const l = Number(v.lucro_total ?? 0);
        const d = Number(v.desconto ?? 0);
        const qtd = itensPorVenda[v.id] ?? 0;

        if (v.status === 'finalizada') finalizadas += t;
        else if (v.status === 'cancelada') canceladas += t;
        else naoFinalizadas += t;

        if (v.status !== 'cancelada') {
          descontos += d;
          custo += c;
          lucro += l;
          totalGeral += t;
          itensVendidos += qtd;
        }
      }

      return {
        vendas_count: vendas.length,
        vendas_finalizadas: finalizadas,
        vendas_nao_finalizadas: naoFinalizadas,
        vendas_canceladas: canceladas,
        itens_vendidos: itensVendidos,
        descontos,
        custo_total: custo,
        lucro_total: lucro,
        total_geral: totalGeral,
      };
    },
    enabled: !!lojaId,
  });
}

// Breakdown por forma de pagamento (vendas finalizadas no perodo)
export function useFormasRecebimento(
  lojaId: string | undefined,
  dataInicio?: string,
  dataFim?: string
) {
  return useQuery<{ forma: string; total: number; count: number }[]>({
    queryKey: ['erp_formas-recebimento', lojaId, dataInicio, dataFim],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_vendas')
        .select('forma_pagamento, total, status')
        .eq('status', 'finalizada')
        .limit(2000);
      if (lojaId) query = query.eq('loja_id', lojaId);
      if (dataInicio) query = query.gte('data_venda', dataInicio);
      if (dataFim) query = query.lte('data_venda', dataFim + 'T23:59:59');

      const { data, error } = await query;
      if (error) throw error;

      const mapa: Record<string, { total: number; count: number }> = {};
      for (const v of data ?? []) {
        const fp = v.forma_pagamento ?? 'outros';
        if (!mapa[fp]) mapa[fp] = { total: 0, count: 0 };
        mapa[fp].total += Number(v.total ?? 0);
        mapa[fp].count += 1;
      }
      return Object.entries(mapa).map(([forma, v]) => ({ forma, ...v }));
    },
    enabled: !!lojaId,
  });
}

// Top 10 produtos mais vendidos no perodo
export function useTopProdutosVendidos(
  lojaId: string | undefined,
  dataInicio?: string,
  dataFim?: string,
  limite: number = 10
) {
  return useQuery<{
    posicao: number;
    produto_id: string | null;
    nome: string;
    sku: string | null;
    quantidade: number;
    preco_unitario: number;
    receita_total: number;
    custo_total: number;
    imagem_url: string | null;
  }[]>({
    queryKey: ['erp-top-produtos-vendidos', lojaId, dataInicio, dataFim, limite],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];

      let query = supabase
        .from('erp_venda_itens')
        .select(`
          nome, quantidade, preco_unitario, preco_custo, subtotal, produto_id,
          venda:erp_vendas!inner(loja_id, status, data_venda)
        `)
        .eq('venda.status', 'finalizada')
        .limit(5000);
      if (lojaId) query = query.eq('venda.loja_id', lojaId);
      if (dataInicio) query = query.gte('venda.data_venda', dataInicio);
      if (dataFim) query = query.lte('venda.data_venda', dataFim + 'T23:59:59');

      const { data, error } = await query;
      if (error) throw error;

      const mapa: Record<string, { nome: string; sku: string | null; produto_id: string | null; quantidade: number; receita_total: number; custo_total: number; preco_unitario: number; }> = {};
      for (const it of data ?? []) {
        const key = it.nome;
        if (!mapa[key]) {
          mapa[key] = {
            nome: it.nome,
            sku: null,
            produto_id: it.produto_id ?? null,
            quantidade: 0,
            receita_total: 0,
            custo_total: 0,
            preco_unitario: Number(it.preco_unitario ?? 0),
          };
        }
        mapa[key].quantidade += Number(it.quantidade ?? 0);
        mapa[key].receita_total += Number(it.subtotal ?? 0);
        mapa[key].custo_total += Number(it.preco_custo ?? 0) * Number(it.quantidade ?? 0);
      }

      // Buscar SKU + imagem_url dos produtos relacionados
      const produtoIds = Array.from(new Set(Object.values(mapa).map((m) => m.produto_id).filter(Boolean)));
      const produtoMap: Record<string, { sku: string | null; imagem_url: string | null }> = {};
      if (produtoIds.length > 0) {
        const { data: produtos } = await supabase
          .from('erp_produtos')
          .select('id, sku, imagem_url')
          .in('id', produtoIds);
        for (const p of produtos ?? []) {
          produtoMap[p.id] = { sku: p.sku, imagem_url: p.imagem_url };
        }
      }
      for (const m of Object.values(mapa)) {
        if (m.produto_id && produtoMap[m.produto_id]) {
          m.sku = produtoMap[m.produto_id].sku;
        }
      }

      return Object.values(mapa)
        .sort((a, b) => b.receita_total - a.receita_total)
        .slice(0, limite)
        .map((m, idx) => ({
          posicao: idx + 1,
          ...m,
          imagem_url: m.produto_id ? produtoMap[m.produto_id]?.imagem_url ?? null : null,
        }));
    },
    enabled: !!lojaId,
  });
}

// Taxas de cartes (bandeiras cadastradas + total vendido em carto no perodo)
export function useTaxasCartao(
  lojaId: string | undefined,
  dataInicio?: string,
  dataFim?: string
) {
  return useQuery<{ bandeira: string; tipo: string; taxa: number; total_vendido: number; custo_taxa: number }[]>({
    queryKey: ['erp-taxas-cartao', lojaId, dataInicio, dataFim],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];

      const { data: bandeiras } = await supabase
        .from('erp_bandeiras_cartao')
        .select('*')
        .eq('ativo', true);
      if (!bandeiras || bandeiras.length === 0) return [];

      let queryVendas = supabase
        .from('erp_vendas')
        .select('total, forma_pagamento, status')
        .eq('status', 'finalizada')
        .in('forma_pagamento', ['cartao_credito', 'cartao_debito']);
      if (lojaId) queryVendas = queryVendas.eq('loja_id', lojaId);
      if (dataInicio) queryVendas = queryVendas.gte('data_venda', dataInicio);
      if (dataFim) queryVendas = queryVendas.lte('data_venda', dataFim + 'T23:59:59');
      const { data: vendas } = await queryVendas;

      // Total vendido em cada tipo (credito/debito)
      const totaisPorTipo: Record<string, number> = { credito: 0, debito: 0 };
      for (const v of vendas ?? []) {
        const tipo = v.forma_pagamento === 'cartao_credito' ? 'credito' : 'debito';
        totaisPorTipo[tipo] = (totaisPorTipo[tipo] ?? 0) + Number(v.total ?? 0);
      }

      return bandeiras.map((b: any) => {
        const taxa = b.tipo === 'credito' ? Number(b.taxa_credito_vista ?? 0) : Number(b.taxa_debito ?? 0);
        const totalVendido = totaisPorTipo[b.tipo] ?? 0;
        const custoTaxa = totalVendido * (taxa / 100);
        return {
          bandeira: b.nome,
          tipo: b.tipo,
          taxa,
          total_vendido: totalVendido,
          custo_taxa: custoTaxa,
        };
      });
    },
    enabled: !!lojaId,
  });
}

// Sangrias por perodo
export function useSangriasPorPeriodo(
  lojaId: string | undefined,
  dataInicio?: string,
  dataFim?: string
) {
  return useQuery<any[]>({
    queryKey: ['erp-sangrias-periodo', lojaId, dataInicio, dataFim],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let qCaixa = supabase.from('erp_caixa').select('id');
      if (lojaId) qCaixa = qCaixa.eq('loja_id', lojaId);
      const { data: caixas } = await qCaixa;
      const caixaIds = (caixas ?? []).map((c: any) => c.id);
      if (caixaIds.length === 0) return [];

      let query = supabase
        .from('erp_sangrias')
        .select('*')
        .in('caixa_id', caixaIds)
        .order('data_hora', { ascending: false });
      if (dataInicio) query = query.gte('data_hora', dataInicio);
      if (dataFim) query = query.lte('data_hora', dataFim + 'T23:59:59');
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!lojaId,
  });
}

// Entradas extras por perodo
export function useEntradasExtrasPorPeriodo(
  lojaId: string | undefined,
  dataInicio?: string,
  dataFim?: string
) {
  return useQuery<any[]>({
    queryKey: ['erp-entradas-extras-periodo', lojaId, dataInicio, dataFim],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let qCaixa = supabase.from('erp_caixa').select('id');
      if (lojaId) qCaixa = qCaixa.eq('loja_id', lojaId);
      const { data: caixas } = await qCaixa;
      const caixaIds = (caixas ?? []).map((c: any) => c.id);
      if (caixaIds.length === 0) return [];

      let query = supabase
        .from('erp_entradas_extras')
        .select('*')
        .in('caixa_id', caixaIds)
        .order('data_hora', { ascending: false });
      if (dataInicio) query = query.gte('data_hora', dataInicio);
      if (dataFim) query = query.lte('data_hora', dataFim + 'T23:59:59');
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!lojaId,
  });
}

// Vendas por dia (para grfico)
export function useVendasPorPeriodo(
  lojaId: string | undefined,
  dataInicio?: string,
  dataFim?: string
) {
  return useQuery<{ dia: string; total: number; count: number }[]>({
    queryKey: ['erp-vendas-por-periodo', lojaId, dataInicio, dataFim],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase
        .from('erp_vendas')
        .select('data_venda, total, status')
        .eq('status', 'finalizada')
        .limit(5000);
      if (lojaId) query = query.eq('loja_id', lojaId);
      if (dataInicio) query = query.gte('data_venda', dataInicio);
      if (dataFim) query = query.lte('data_venda', dataFim + 'T23:59:59');

      const { data, error } = await query;
      if (error) throw error;

      const mapa: Record<string, { total: number; count: number }> = {};
      for (const v of data ?? []) {
        const dia = v.data_venda.slice(0, 10);
        if (!mapa[dia]) mapa[dia] = { total: 0, count: 0 };
        mapa[dia].total += Number(v.total ?? 0);
        mapa[dia].count += 1;
      }
      return Object.entries(mapa)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dia, v]) => ({ dia, ...v }));
    },
    enabled: !!lojaId,
  });
}

// ========================================
// CHEQUES
// ========================================
export function useChequesFull(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_cheques_full', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_cheques').select('*, pessoa:erp_pessoas(nome_razao, cpf_cnpj)').order('data_vencimento', { ascending: true });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateCheque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_cheques').insert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_cheques'] }),
  });
}

export function useUpdateCheque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: any) => {
      const { data, error } = await supabase.from('erp_cheques').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_cheques'] }),
  });
}

export function useDeleteCheque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_cheques').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_cheques'] }),
  });
}

// ========================================
// PROTESTOS
// ========================================
export function useProtestosFull(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_protestos_full', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_protestos').select('*, pessoa:erp_pessoas(nome_razao, cpf_cnpj)').order('data_protesto', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateProtesto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_protestos').insert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_protestos'] }),
  });
}

export function useDeleteProtesto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_protestos').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_protestos'] }),
  });
}

// ========================================
// NEGATIVAES
// ========================================
export function useNegativacoesFull(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_negativacoes_full', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_negativacoes').select('*, pessoa:erp_pessoas(nome_razao, cpf_cnpj)').order('data_negativacao', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useDeleteNegativacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_negativacoes').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_negativacoes'] }),
  });
}

export function useDesnegativar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, motivo }: { id: string; motivo: string }) => {
      const { data, error } = await supabase.from('erp_negativacoes').update({
        status: 'desnegativado',
        desnegativacao_data: new Date().toLocaleDateString("sv-SE"),
        desnegativacao_motivo: motivo,
      }).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_negativacoes'] }),
  });
}

// ========================================
// PARCELAMENTOS
// ========================================
export function useParcelamentosFull(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_parcelamentos_full', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_parcelamentos').select('*, pessoa:erp_pessoas(nome_razao, cpf_cnpj), parcelas:erp_parcelamento_parcelas(*)').order('data_contrato', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// RECOMENDAES
// ========================================
export function useRecomendacoes(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_recomendacoes', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('erp_recomendacoes')
        .select('*, cliente:erp_pessoas!cliente_id(nome_razao), recomendado:erp_pessoas!pessoa_recomendada_id(nome_razao)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// PARCERIAS (CRUD)
// ========================================
export function useCreateParceria() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_parcerias').insert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_parcerias'] }),
  });
}

// ========================================
// CONFIGURAES GERAIS DO SISTEMA
// ========================================
export function useConfiguracoesGerais() {
  return useQuery<any[]>({
    queryKey: ['erp_configuracoes_gerais'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase.from('erp_configuracoes_sistema').select('*').order('categoria').order('chave');
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * As duas regras de conferência do caixa (migration 090), lidas pelo PDV.
 *
 * Reaproveita a MESMA queryKey de useConfiguracoesGerais: quando o
 * administrador muda a chave na tela de configurações, o PDV de quem já
 * está logado recebe o valor novo na próxima invalidação, sem relogar.
 *
 * Qualquer usuário do ERP tem SELECT nesta tabela; só admin escreve.
 */
export function useConfigsCaixa() {
  const { data = [] } = useConfiguracoesGerais();
  const ligada = (chave: string) => {
    const v = (data as any[]).find((c) => c.chave === chave)?.valor;
    return String(v ?? "").trim().toLowerCase() === "true";
  };
  return {
    exigirValoresPorForma: ligada("caixa_exigir_valores_por_forma"),
    ocultarEsperado: ligada("caixa_ocultar_esperado"),
  };
}

export function useUpsertConfiguracao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_configuracoes_sistema').upsert(item, { onConflict: 'chave' }).select().single();
      if (error) throw error;
      return data;
    },
    // Três leituras da mesma tabela: a tela de Configurações, a lista geral e a
    // config do caixa (ocultar valores, valores por forma). Só a segunda era
    // relida — mudar a conferência às cegas não chegava ao PDV aberto.
    onSuccess: () => {
      for (const chave of ['erp_configuracoes_gerais', 'erp_configuracoes_sistema', 'erp_caixa-config']) {
        void qc.invalidateQueries({ queryKey: [chave] });
      }
    },
  });
}

// ========================================
// FILIAIS DE CADA USUÁRIO (migration 095)
// ========================================

/** Todos os vínculos usuário × filial — a tela de usuários (só admin lê todos). */
export function useUsuarioLojas() {
  return useQuery<{ usuario_id: string; loja_id: string }[]>({
    queryKey: ["erp_usuario_lojas"],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase.from("erp_usuario_lojas").select("usuario_id, loja_id");
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Grava a lista inteira de filiais de um usuário. Invalida também as filiais
 * do usuário logado: se o admin editou a si mesmo, o seletor muda na hora.
 */
export function useDefinirLojasDoUsuario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ usuarioId, lojas }: { usuarioId: string; lojas: string[] }) => {
      const { error: errDel } = await supabase.from("erp_usuario_lojas").delete().eq("usuario_id", usuarioId);
      if (errDel) throw errDel;
      if (lojas.length > 0) {
        const { error } = await supabase.from("erp_usuario_lojas")
          .insert(lojas.map((loja_id) => ({ usuario_id: usuarioId, loja_id })));
        if (error) throw error;
      }
      return { usuarioId, lojas };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_usuario_lojas"] });
      qc.invalidateQueries({ queryKey: ["erp_lojas_do_usuario"] });
    },
  });
}

// ========================================
// FAIXAS DE COMISSÃO DE SERVIÇO (migration 097)
// ========================================

// Faixas de comissão por funcionário: "servico" (097) e "venda" — produtos
// vendidos (107). Mesmo formato e mesma regra: o total do mês define a faixa,
// e o banco refaz as comissões pendentes do mês quando a tabela muda.
type TipoFaixa = "servico" | "venda";
const TABELA_FAIXAS: Record<TipoFaixa, string> = {
  servico: "erp_comissao_servico_faixas",
  venda: "erp_comissao_venda_faixas",
};

export function useFaixasComissao(tipo: TipoFaixa, funcionarioId?: string | null) {
  return useQuery<{ venda_minima: number; percentual: number }[]>({
    queryKey: [TABELA_FAIXAS[tipo], funcionarioId],
    enabled: !!funcionarioId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !funcionarioId) return [];
      const { data, error } = await supabase.from(TABELA_FAIXAS[tipo])
        .select("venda_minima, percentual").eq("funcionario_id", funcionarioId)
        .order("venda_minima");
      if (error) throw error;
      return (data ?? []).map((f: any) => ({ venda_minima: Number(f.venda_minima), percentual: Number(f.percentual) }));
    },
  });
}

/** Grava as faixas de um funcionário (troca a lista inteira). */
export function useDefinirFaixasComissao(tipo: TipoFaixa) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ funcionarioId, faixas }: {
      funcionarioId: string; faixas: { venda_minima: number; percentual: number }[];
    }) => {
      const { error: e1 } = await supabase.from(TABELA_FAIXAS[tipo]).delete().eq("funcionario_id", funcionarioId);
      if (e1) throw e1;
      if (faixas.length) {
        const { error } = await supabase.from(TABELA_FAIXAS[tipo])
          .insert(faixas.map((f) => ({ funcionario_id: funcionarioId, ...f })));
        if (error) throw error;
      }
      return faixas;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [TABELA_FAIXAS[tipo]] });
      qc.invalidateQueries({ queryKey: [`erp_faixa_${tipo}_situacao`] });
      qc.invalidateQueries({ queryKey: ["erp_comissoes"] });
      qc.invalidateQueries({ queryKey: ["erp_comissao_dinamica"] });
    },
  });
}

/** Faixas de todos os funcionários, por funcionário — para a lista mostrar quem tem comissão dinâmica. */
export function useTodasFaixasComissao(tipo: TipoFaixa) {
  return useQuery<Map<string, { venda_minima: number; percentual: number }[]>>({
    queryKey: [TABELA_FAIXAS[tipo], "todas"],
    queryFn: async () => {
      const m = new Map<string, { venda_minima: number; percentual: number }[]>();
      if (!isSupabaseConfigured()) return m;
      const { data, error } = await supabase.from(TABELA_FAIXAS[tipo])
        .select("funcionario_id, venda_minima, percentual").order("venda_minima");
      if (error) throw error;
      for (const f of data ?? []) {
        const l = m.get(f.funcionario_id) ?? [];
        l.push({ venda_minima: Number(f.venda_minima), percentual: Number(f.percentual) });
        m.set(f.funcionario_id, l);
      }
      return m;
    },
  });
}

export type LinhaComissaoDinamica = {
  funcionario_id: string;
  nome: string;
  cargo: string | null;
  demitido_em: string | null;
  /** tem faixas sobre vendas */
  dinamica: boolean;
  percentual_fixo: number;
  faixas: { venda_minima: number; percentual: number }[];
  vendas: number;
  itens: number;
  /** produtos vendidos no mês — o total que define a faixa */
  faturamento: number;
  servicos: number;
  /** % da faixa atingida; null para quem não tem comissão dinâmica */
  percentual: number | null;
  proxima_venda_minima: number | null;
  proximo_percentual: number | null;
  falta: number | null;
  comissao: number;
  comissao_pendente: number;
  comissao_paga: number;
};

/**
 * Comissão dinâmica do mês, todos os vendedores (migration 120). Os totais
 * vêm das mesmas funções que decidem a faixa no banco — somar vendas aqui no
 * front daria outro número (e cortaria em 1000 linhas).
 *
 * @param mes "aaaa-mm"
 */
export function useRelatorioComissaoDinamica(mes: string) {
  return useQuery<LinhaComissaoDinamica[]>({
    queryKey: ["erp_comissao_dinamica", mes],
    enabled: /^\d{4}-\d{2}$/.test(mes),
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase.schema("erp").rpc("relatorio_comissao_dinamica", { p_mes: `${mes}-01` });
      if (error) throw error;
      const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
      return ((data as any[]) ?? []).map((r) => ({
        ...r,
        percentual_fixo: Number(r.percentual_fixo),
        faixas: (r.faixas ?? []).map((f: any) => ({ venda_minima: Number(f.venda_minima), percentual: Number(f.percentual) })),
        vendas: Number(r.vendas),
        itens: Number(r.itens),
        faturamento: Number(r.faturamento),
        servicos: Number(r.servicos),
        percentual: n(r.percentual),
        proxima_venda_minima: n(r.proxima_venda_minima),
        proximo_percentual: n(r.proximo_percentual),
        falta: n(r.falta),
        comissao: Number(r.comissao),
        comissao_pendente: Number(r.comissao_pendente),
        comissao_paga: Number(r.comissao_paga),
      }));
    },
  });
}

/** Quanto o funcionário vendeu no mês (serviços ou produtos), a faixa atual e a próxima. */
export function useSituacaoFaixa(tipo: TipoFaixa, funcionarioId?: string | null, referencia?: string) {
  return useQuery<any | null>({
    queryKey: [`erp_faixa_${tipo}_situacao`, funcionarioId, referencia],
    enabled: !!funcionarioId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !funcionarioId) return null;
      const { data, error } = await supabase.schema("erp").rpc(`situacao_faixa_${tipo}`, {
        p_funcionario: funcionarioId,
        p_ref: referencia ?? new Date().toLocaleDateString("sv-SE"),
      });
      if (error) throw error;
      return (data as any[])?.[0] ?? null;
    },
  });
}

export const useFaixasServico = (funcionarioId?: string | null) => useFaixasComissao("servico", funcionarioId);
export const useDefinirFaixasServico = () => useDefinirFaixasComissao("servico");
export const useSituacaoFaixaServico = (funcionarioId?: string | null, referencia?: string) =>
  useSituacaoFaixa("servico", funcionarioId, referencia);

// ========================================
// METAS E COMISSÕES (frente 5 do plano)
// ========================================

/**
 * Metas do período, com o realizado já calculado pelo banco
 * (vw_meta_funcionario). O realizado vem das vendas finalizadas com
 * vendedor, não das comissões — comissão cancelada não desfaz a venda.
 */
export function useMetas(f: { lojaId?: string; de?: string; ate?: string }) {
  return useQuery<any[]>({
    queryKey: ["erp_metas", f],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !f.lojaId) return [];
      let q = supabase
        .from("vw_meta_funcionario")
        .select("*")
        .eq("loja_id", f.lojaId)
        .order("periodo_inicio", { ascending: false })
        .limit(200);
      // meta que cruza o período filtrado conta: campanha de quinzena não
      // começa nem termina no dia em que alguém abre o relatório
      if (f.ate) q = q.lte("periodo_inicio", f.ate);
      if (f.de) q = q.gte("periodo_fim", f.de);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!f.lojaId,
  });
}

export function useCriarMeta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (m: {
      lojaId: string; funcionarioId: string;
      periodoInicio: string; periodoFim: string;
      tipo: string; valor: number;
    }) => {
      const { data, error } = await supabase.from("erp_metas").insert({
        loja_id: m.lojaId,
        funcionario_id: m.funcionarioId,
        periodo_inicio: m.periodoInicio,
        periodo_fim: m.periodoFim,
        tipo: m.tipo,
        valor: m.valor,
      }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_metas"] }),
  });
}

export function useExcluirMeta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("erp_metas").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_metas"] }),
  });
}

/**
 * Lança as comissões escolhidas em Contas a Pagar, uma conta por funcionário.
 *
 * RPC porque o controle que importa é do banco: comissão já ligada a uma
 * conta é recusada. Sem isso, o clique repetido — ou duas pessoas conferindo
 * o mesmo período — pagaria a comissão duas vezes.
 */
export function useLancarComissoesEmContas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { comissoes: string[]; vencimento: string; observacoes?: string }) => {
      const { data, error } = await supabase.schema("erp").rpc("lancar_comissoes_em_contas", {
        p_comissoes: p.comissoes,
        p_vencimento: p.vencimento,
        p_observacoes: p.observacoes ?? null,
      });
      if (error) throw error;
      return data as any;
    },
    onSuccess: () => {
      invalidarDominios(qc, "contas", "venda");
      qc.invalidateQueries({ queryKey: ["erp_comissoes"] });
      qc.invalidateQueries({ queryKey: ["erp_contas"] });
    },
  });
}

// ========================================
// LGPD — solicitações de exclusão (Art. 18)
// ========================================
export function useSolicitacoesLgpd() {
  return useQuery<any[]>({
    queryKey: ["erp_lgpd_solicitacoes"],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from("erp_lgpd_solicitacoes")
        .select("*, solicitante:erp_usuarios!erp_lgpd_solicitacoes_solicitado_por_fkey(nome), atendente:erp_usuarios!erp_lgpd_solicitacoes_atendido_por_fkey(nome)")
        .order("solicitado_em", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useRegistrarSolicitacaoLgpd() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (pessoaId: string) => {
      const { data, error } = await supabase.rpc("registrar_solicitacao_lgpd", { p_pessoa_id: pessoaId });
      if (error) throw error;
      return data as any;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_lgpd_solicitacoes"] }),
  });
}

export function useAtenderSolicitacaoLgpd() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (solicitacaoId: string) => {
      const { data, error } = await supabase.rpc("atender_solicitacao_lgpd", { p_solicitacao_id: solicitacaoId });
      if (error) throw error;
      return data as any;
    },
    onSuccess: () => {
      invalidarDominios(qc, "pessoas", "contas");
      // a anonimização mexe na pessoa: as listas de clientes precisam relê-la
      qc.invalidateQueries({ queryKey: ["erp_lgpd_solicitacoes"] });
      qc.invalidateQueries({ queryKey: ["erp_clientes"] });
      qc.invalidateQueries({ queryKey: ["erp_clientes_compras"] });
      qc.invalidateQueries({ queryKey: ["erp_fornecedores"] });
    },
  });
}

export function useRecusarSolicitacaoLgpd() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, motivo }: { id: string; motivo: string }) => {
      const { data, error } = await supabase.rpc("recusar_solicitacao_lgpd", {
        p_solicitacao_id: id, p_motivo: motivo,
      });
      if (error) throw error;
      return data as any;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_lgpd_solicitacoes"] }),
  });
}

// ========================================
// CERTIFICADOS (CRUD)
// ========================================
export function useCreateCertificado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_certificados_digitais').insert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_certificados_digitais'] }),
  });
}

export function useDeleteCertificado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_certificados_digitais').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_certificados_digitais'] }),
  });
}

// ========================================
// CONFIGURAES SEFAZ (CRUD)
// ========================================
export function useUpsertConfiguracaoSefaz() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_configuracoes_sefaz').upsert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_configuracoes_sefaz'] }),
  });
}

// ========================================
// OCORRNCIAS / PENDNCIAS
// ========================================
/**
 * Contadores da Página Inicial (como os do Excellent): clientes, produtos,
 * funcionários, ocorrências em aberto e quantos dias faltam para o
 * certificado da filial vencer. Só contagens (head), nada de linhas inteiras;
 * do certificado vem só a data — a tabela guarda a senha cifrada.
 */
export function useResumoInicio(lojaId?: string) {
  return useQuery<{ clientes: number; produtos: number; funcionarios: number; ocorrencias: number; certificadoDias: number | null }>({
    queryKey: ["resumo_inicio", lojaId],
    enabled: !!lojaId,
    queryFn: async () => {
      const vazio = { clientes: 0, produtos: 0, funcionarios: 0, ocorrencias: 0, certificadoDias: null };
      if (!isSupabaseConfigured() || !lojaId) return vazio;
      const contar = async (q: any) => { const { count } = await q; return count ?? 0; };
      const [clientes, produtos, funcionarios, ocorrencias, cert] = await Promise.all([
        contar(supabase.from("erp_pessoas").select("id, filiais:erp_pessoa_lojas!inner(loja_id)", { count: "exact", head: true })
          .eq("ativo", true).eq("eh_cliente", true).eq("filiais.loja_id", lojaId)),
        contar(supabase.from("erp_produtos").select("id", { count: "exact", head: true }).eq("ativo", true)),
        // RLS: só gestão lê erp_funcionarios; para os demais a conta dá 0
        contar(supabase.from("erp_funcionarios").select("id", { count: "exact", head: true }).is("data_demissao", null)),
        contar(supabase.from("erp_ocorrencias").select("id", { count: "exact", head: true })
          .eq("loja_id", lojaId).not("status", "in", "(resolvido,fechado)")),
        supabase.from("erp_certificados_digitais").select("data_validade")
          .eq("loja_id", lojaId).eq("ativo", true).order("data_validade", { ascending: false }).limit(1).maybeSingle(),
      ]);
      const validade = (cert as any)?.data?.data_validade as string | undefined;
      const certificadoDias = validade
        ? Math.floor((new Date(validade).getTime() - Date.now()) / 86_400_000)
        : null;
      return { clientes, produtos, funcionarios, ocorrencias, certificadoDias };
    },
  });
}

export function useOcorrencias(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_ocorrencias', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_ocorrencias').select('*').order('created_at', { ascending: false });
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateOcorrencia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: any) => {
      const { data, error } = await supabase.from('erp_ocorrencias').insert(item).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_ocorrencias'] }),
  });
}

export function useUpdateOcorrencia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: any) => {
      const { data, error } = await supabase.from('erp_ocorrencias').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_ocorrencias'] }),
  });
}

// ========================================
// FEATURE FLAGS (controle de pginas)
// ========================================

/** Busca todas as feature flags (cache global compartilhado por toda a UI). */
/**
 * Admin principal — o dono do sistema. Só ele enxerga página desativada e
 * altera o conjunto de telas. Vem do banco a cada sessão em vez do estado
 * persistido do login: quem foi promovido (ou rebaixado) não fica com o
 * poder antigo guardado no navegador.
 */
export function useAdminPrincipal() {
  // ⚠️ A resposta é de UMA pessoa: sem o id na chave, quem entrasse depois do
  // dono no mesmo navegador herdava o "sim" dele do cache.
  const usuarioId = useAuthStore((s) => s.user?.id ?? null);
  return useQuery<boolean>({
    queryKey: ["erp_admin_principal", usuarioId],
    enabled: !!usuarioId,
    staleTime: 60_000,
    queryFn: async () => {
      if (!isSupabaseConfigured()) return false;
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) return false;
      const { data, error } = await supabase
        .from("erp_usuarios").select("admin_principal").eq("id", auth.user.id).maybeSingle();
      if (error) return false;
      return !!data?.admin_principal;
    },
  });
}

export interface FlagPreset {
  id: string;
  nome: string;
  descricao: string | null;
  paths_desativados: string[];
  aplicado_em: string | null;
  updated_at: string;
}

export function useFlagPresets(habilitado = true) {
  return useQuery<FlagPreset[]>({
    queryKey: ["erp_flag_presets"],
    enabled: habilitado,
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from("erp_flag_presets").select("*").order("nome");
      if (error) throw error;
      return (data ?? []) as FlagPreset[];
    },
  });
}

export function useSalvarPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ nome, descricao }: { nome: string; descricao?: string }) => {
      const { data, error } = await supabase.rpc("salvar_preset_flags", {
        p_nome: nome, p_descricao: descricao ?? null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_flag_presets"] }),
  });
}

export function useAplicarPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("aplicar_preset_flags", { p_preset_id: id });
      if (error) throw error;
      return data as { preset: string; desativadas: number; reativadas: number; ativas_agora: number };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_feature_flags"] });
      qc.invalidateQueries({ queryKey: ["erp_flag_presets"] });
    },
  });
}

export function useExcluirPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("erp_flag_presets").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_flag_presets"] }),
  });
}

export function useFeatureFlags() {
  return useQuery<FeatureFlag[]>({
    queryKey: ['erp_feature_flags'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('erp_feature_flags')
        .select('*')
        .order('categoria')
        .order('ordem');
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000, // cache por 30s ? bom para no ter refetch constante
  });
}

/** Retorna um Map<path, ativo> para consulta rpida na sidebar. */
export function useFeatureFlagsMap() {
  const { data } = useFeatureFlags();
  const map: Record<string, boolean> = {};
  for (const f of data ?? []) {
    map[f.path] = f.ativo;
  }
  return map;
}

/** Verifica se uma rota/path est ativa. Retorna `true` se a flag no existir (fail-open). */
export function useIsFeatureEnabled(path: string) {
  const { data } = useFeatureFlags();
  if (!data) return true; // enquanto carrega, permite
  const flag = data.find((f) => f.path === path);
  if (!flag) return true; // fail-open para rotas sem flag
  return flag.ativo;
}

/** Atualiza o estado ativo/inativo de uma flag (somente admin). */
export function useToggleFeatureFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ativo, motivo, userId }: { id: string; ativo: boolean; motivo?: string; userId?: string }) => {
      // A proteo contra desativao de flags do sistema essenciais
      // (`is_protegida`)  feita **apenas na UI** do painel admin
      // (/config/sistema) ? o switch fica travado e o motivo  mostrado
      // como tooltip. A tabela aceita UPDATE de admin para qualquer flag,
      // inclusive protegidas, para permitir ajustes via SQL se necessrio.
      const payload: Record<string, unknown> = { ativo };
      if (!ativo) {
        payload.desativado_em = new Date().toISOString();
        payload.desativado_por = userId ?? null;
        if (motivo) payload.motivo_desativacao = motivo;
      } else {
        payload.desativado_em = null;
        payload.desativado_por = null;
        payload.motivo_desativacao = null;
      }
      const { data, error } = await supabase
        .from('erp_feature_flags')
        .update(payload)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_feature_flags'] }),
  });
}

/** Atualiza qualquer campo de uma flag. */
export function useUpdateFeatureFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<FeatureFlag> & { id: string }) => {
      const { data, error } = await supabase
        .from('erp_feature_flags')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_feature_flags'] }),
  });
}

/** Cria nova feature flag customizada. */
export function useCreateFeatureFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: Partial<FeatureFlag>) => {
      const { data, error } = await supabase
        .from('erp_feature_flags')
        .insert({ ...item, is_system: false })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_feature_flags'] }),
  });
}
// ========================================
// KITS — CRUD (kit + itens)
// ========================================

export function useCreateKit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itens, ...kit }: { nome: string; descricao?: string | null; preco_kit: number; itens: { produto_id: string; quantidade: number }[] }) => {
      const { data, error } = await supabase.from('erp_kits').insert({ ...kit, ativo: true }).select().single();
      if (error) throw error;
      if (itens.length > 0) {
        const { error: e2 } = await supabase.from('erp_kit_itens').insert(itens.map((i) => ({ ...i, kit_id: data.id })));
        if (e2) throw e2;
      }
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_kits'] }),
  });
}

export function useUpdateKit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, itens, ...updates }: { id: string; nome?: string; descricao?: string | null; preco_kit?: number; itens?: { produto_id: string; quantidade: number }[] }) => {
      const { data, error } = await supabase.from('erp_kits').update(updates).eq('id', id).select().single();
      if (error) throw error;
      if (itens) {
        await supabase.from('erp_kit_itens').delete().eq('kit_id', id);
        if (itens.length > 0) {
          const { error: e2 } = await supabase.from('erp_kit_itens').insert(itens.map((i) => ({ ...i, kit_id: id })));
          if (e2) throw e2;
        }
      }
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_kits'] }),
  });
}

export function useDeleteKit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_kits').update({ ativo: false }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_kits'] }),
  });
}

// ========================================
// LOJAS — CRUD
// ========================================

export function useCreateLoja() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (loja: Partial<Loja>) => {
      const { data, error } = await supabase.from('erp_lojas').insert(loja).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_lojas'] });
      invalidarDominios(qc, "estoque");
    },
  });
}

export function useUpdateLoja() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Loja> & { id: string }) => {
      const { data, error } = await supabase.from('erp_lojas').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_lojas'] });
      invalidarDominios(qc, "estoque");
    },
  });
}

// ========================================
// COMPRAS — criação manual
// ========================================

export function useCreateCompra() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itens, ...compra }: {
      loja_id: string; fornecedor_id: string; usuario_id: string;
      observacoes?: string | null; status?: string;
      itens: { produto_id: string; preco_custo: number; quantidade: number }[];
    }) => {
      const total = itens.reduce((s, i) => s + i.preco_custo * i.quantidade, 0);
      const { data, error } = await supabase.from('erp_compras')
        .insert({ ...compra, total, status: compra.status ?? 'pendente' })
        .select().single();
      if (error) throw error;
      if (itens.length > 0) {
        const { error: e2 } = await supabase.from('erp_compra_itens')
          .insert(itens.map((i) => ({ ...i, compra_id: data.id, subtotal: i.preco_custo * i.quantidade })));
        if (e2) throw e2;
      }
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_compras'] }),
  });
}

/**
 * Recebe a compra DE VERDADE: dá entrada no estoque e gera as contas a pagar.
 *
 * O botão "Receber" chamava useUpdateCompraStatus, que só fazia
 * `update({status:'recebida'})` — um UPDATE de uma coluna. O operador via a
 * linha virar "recebida" e concluía que a mercadoria tinha entrado; o estoque
 * não se movia e nenhuma conta a pagar nascia, sem aviso nenhum. As RPCs que
 * fazem isso existiam e eram usadas só pelo fluxo de importação de NF-e.
 *
 * Ordem importa: estoque e contas ANTES do status. Se algo falhar, a compra
 * continua "pendente" e pode ser recebida de novo — é melhor repetir a
 * tentativa do que ficar marcada como recebida sem ter entrado nada.
 */
export function useReceberCompra() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (compraId: string) => {
      const { data: compra, error: cErr } = await supabase
        .from('erp_compras')
        .select('id, loja_id, status, itens:erp_compra_itens(produto_id, quantidade, preco_custo)')
        .eq('id', compraId)
        .single();
      if (cErr) throw cErr;
      if (compra.status === 'recebida') {
        throw new Error('Esta compra já foi recebida.');
      }
      const itens = (compra.itens ?? []) as any[];
      if (itens.length === 0) {
        throw new Error('Compra sem itens — nada para dar entrada no estoque.');
      }

      // 1) estoque: a RPC escritura o kardex e recalcula o custo médio
      const { error: estErr } = await supabase
        .schema('erp')
        .rpc('creditar_estoque_atomico', {
          p_loja_id: compra.loja_id,
          p_itens: itens.map((i) => ({
            produto_id: i.produto_id,
            quantidade: i.quantidade,
            custo_unitario: i.preco_custo ?? null,
          })),
          p_origem: 'compra',
          p_documento_id: compra.id,
        });
      if (estErr) throw new Error(`Entrada no estoque falhou: ${estErr.message}`);

      // 2) contas a pagar. Sem duplicatas de NF-e, a RPC cai na parcela única
      //    no prazo padrão da loja — que é o certo para compra lançada à mão.
      const { data: parcelas, error: contasErr } = await supabase
        .schema('erp')
        .rpc('gerar_contas_pagar_compra', { p_compra_id: compra.id, p_duplicatas: null });
      if (contasErr) {
        throw new Error(
          `Estoque creditado, mas falhou ao gerar contas a pagar: ${contasErr.message}. ` +
          'A compra segue pendente — lance a conta à mão ou tente receber de novo.',
        );
      }

      // 3) só agora o status
      const { error: stErr } = await supabase
        .from('erp_compras').update({ status: 'recebida' }).eq('id', compra.id);
      if (stErr) throw stErr;

      return { itens: itens.length, contas_geradas: Number(parcelas ?? 0) };
    },
    onSuccess: () => {
      invalidarDominios(qc, "estoque", "contas", "pessoas");
      qc.invalidateQueries({ queryKey: ['erp_compras'] });
      invalidarProdutos(qc);
      qc.invalidateQueries({ queryKey: ['erp_estoque'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque_movimentacoes'] });
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
    },
  });
}

export function useUpdateCompraStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from('erp_compras').update({ status }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_compras'] }),
  });
}

// ========================================
// PEDIDOS — criação
// ========================================

// ---- endereços salvos do cliente ----

export function useEnderecosPessoa(pessoaId?: string) {
  return useQuery<any[]>({
    queryKey: ["erp_pessoa_enderecos", pessoaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !pessoaId) return [];
      const { data, error } = await supabase
        .from("erp_pessoa_enderecos").select("*").eq("pessoa_id", pessoaId)
        .order("padrao", { ascending: false }).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!pessoaId,
  });
}

export function useSalvarEnderecoPessoa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (e: any) => {
      const { id, ...campos } = e;
      const q = id
        ? supabase.from("erp_pessoa_enderecos").update({ ...campos, updated_at: new Date().toISOString() }).eq("id", id)
        : supabase.from("erp_pessoa_enderecos").insert(campos);
      const { data, error } = await q.select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_pessoa_enderecos"] }),
  });
}

export function useExcluirEnderecoPessoa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("erp_pessoa_enderecos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_pessoa_enderecos"] }),
  });
}

/** Itens de um pedido — a lista de separação. */
export function useItensPedido(pedidoId?: string) {
  return useQuery<any[]>({
    queryKey: ["erp_pedido_itens", pedidoId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !pedidoId) return [];
      const { data, error } = await supabase
        .from("erp_pedido_itens").select("*").eq("pedido_id", pedidoId).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!pedidoId,
  });
}

export function useCreatePedido() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (pedido: {
      loja_id: string; cliente_id: string; endereco_entrega: any;
      tipo_pedido?: string; taxa_entrega?: number; observacoes?: string | null;
      previsao_entrega?: string | null; status?: string;
    }) => {
      const { data, error } = await supabase.from('erp_pedidos')
        .insert({ status: 'pendente', ...pedido })
        .select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_pedidos'] });
      invalidarDominios(qc, "pedidos", "pessoas");
    },
  });
}

// ========================================
// DEVOLUÇÃO PARA FORNECEDOR
// ========================================

export function useDevolucoesFornecedor(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ["erp_devolucoes_fornecedor", lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase.from("erp_devolucoes_fornecedor")
        .select("*, fornecedor:erp_pessoas!erp_devolucoes_fornecedor_fornecedor_id_fkey(nome_razao, cpf_cnpj, uf, email), itens:erp_devolucao_fornecedor_itens(*), nota:erp_notas_fiscais!erp_devolucoes_fornecedor_nota_fiscal_id_fkey(id, numero, serie, status, ambiente, chave_acesso, danfe_path, pdf_url, data_emissao, cstat, mensagem_retorno)")
        .order("created_at", { ascending: false })
        .limit(200);
      if (lojaId) q = q.eq("loja_id", lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Notas de entrada de um fornecedor — a origem da devolução. */
export function useNotasEntradaFornecedor(fornecedorId?: string, lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ["erp_nfe_entrada_fornecedor", fornecedorId, lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured() || !fornecedorId) return [];
      let q = supabase.from("erp_nfe_entrada")
        .select("*, itens:erp_nfe_entrada_itens(*)")
        .eq("fornecedor_id", fornecedorId)
        .neq("status", "cancelada")
        .order("data_emissao", { ascending: false })
        .limit(50);
      if (lojaId) q = q.eq("loja_id", lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!fornecedorId,
  });
}

export function useCriarDevolucaoFornecedor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ devolucao, itens }: { devolucao: any; itens: any[] }) => {
      const { data: d, error } = await supabase
        .from("erp_devolucoes_fornecedor").insert(devolucao).select().single();
      if (error) throw error;
      if (itens.length) {
        const { error: e2 } = await supabase.from("erp_devolucao_fornecedor_itens")
          .insert(itens.map((i) => ({ ...i, devolucao_id: d.id })));
        // sem itens a devolução não serve para nada; desfaz para não deixar
        // rascunho órfão na lista
        if (e2) { await supabase.from("erp_devolucoes_fornecedor").delete().eq("id", d.id); throw e2; }
      }
      return d;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_devolucoes_fornecedor"] }),
  });
}

/** Regrava um rascunho: cabeçalho e itens (os itens são substituídos). */
export function useAtualizarDevolucaoFornecedor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, devolucao, itens }: { id: string; devolucao: any; itens: any[] }) => {
      const { data: atual, error: e0 } = await supabase.from("erp_devolucoes_fornecedor").select("status").eq("id", id).single();
      if (e0) throw e0;
      if (atual.status !== "rascunho") throw new Error("Só rascunho pode ser alterado — a mercadoria já saiu do estoque.");
      const { error } = await supabase.from("erp_devolucoes_fornecedor")
        .update({ ...devolucao, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
      const { error: e1 } = await supabase.from("erp_devolucao_fornecedor_itens").delete().eq("devolucao_id", id);
      if (e1) throw e1;
      if (itens.length) {
        const { error: e2 } = await supabase.from("erp_devolucao_fornecedor_itens")
          .insert(itens.map((i) => ({ ...i, devolucao_id: id })));
        if (e2) throw e2;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_devolucoes_fornecedor"] }),
  });
}

export function useExcluirDevolucaoFornecedor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("erp_devolucoes_fornecedor").delete().eq("id", id).eq("status", "rascunho");
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp_devolucoes_fornecedor"] }),
  });
}

/**
 * Espelho (prévia) ou emissão da NF-e de devolução a fornecedor pela edge
 * erp-emitir-nfe. O espelho valida a nota sem enviar, sem gastar número e
 * sem gravar, e devolve o DANFE de pré-visualização.
 */
export function useNotaDevolucaoFornecedor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ devolucaoId, lojaId, espelho }: { devolucaoId: string; lojaId: string; espelho: boolean }) => {
      const { data, error } = await supabase.functions.invoke("erp-emitir-nfe", {
        body: { devolucao_fornecedor_id: devolucaoId, loja_id: lojaId, tipo: "nfe", espelho },
      });
      if (error) throw new Error(await erroEdgeFunction(error, espelho ? "falha ao montar o espelho" : "falha ao emitir"));
      return data as any;
    },
    onSuccess: (_d, v) => {
      if (!v.espelho) {
        qc.invalidateQueries({ queryKey: ["erp_devolucoes_fornecedor"] });
        qc.invalidateQueries({ queryKey: ["erp_notas_fiscais"] });
      }
    },
  });
}

/**
 * Devolve ao estoque o que a confirmação tirou e volta a devolução para
 * rascunho — para corrigir e gerar de novo depois que a SEFAZ recusou.
 */
export function useReabrirDevolucaoFornecedor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.schema("erp")
        .rpc("reabrir_devolucao_fornecedor", { p_devolucao_id: id });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_devolucoes_fornecedor"] });
      qc.invalidateQueries({ queryKey: ["erp_estoque"] });
      invalidarProdutos(qc);
    },
  });
}

export function useConfirmarDevolucaoFornecedor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.schema("erp")
        .rpc("confirmar_devolucao_fornecedor", { p_devolucao_id: id });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp_devolucoes_fornecedor"] });
      qc.invalidateQueries({ queryKey: ["erp_estoque"] });
      invalidarProdutos(qc);
    },
  });
}

// ========================================
// SERVIÇOS — CRUD
// ========================================

export function useCreateServico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (servico: { nome: string; descricao?: string | null; valor: number; comissao_percentual?: number | null }) => {
      const { data, error } = await supabase.from('erp_servicos').insert({ ...servico, ativo: true }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_servicos'] }),
  });
}

export function useUpdateServico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; nome?: string; descricao?: string | null; valor?: number; comissao_percentual?: number | null; ativo?: boolean }) => {
      const { data, error } = await supabase.from('erp_servicos').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_servicos'] }),
  });
}

export function useDeleteServico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('erp_servicos').update({ ativo: false }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_servicos'] }),
  });
}

// ========================================
// DEVOLUÇÕES — registrar devolução de venda
// ========================================

// ── Devolução parcial/total (migration 061) ──
// A transação inteira (registro, estoque via kardex, financeiro, pontos)
// vive em erp.registrar_devolucao — a tela só monta os itens.
export function useItensDevolviveis(vendaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_itens_devolviveis', vendaId],
    enabled: !!vendaId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !vendaId) return [];
      const [{ data: itens, error: e1 }, { data: devolvidos, error: e2 }] = await Promise.all([
        supabase.from('erp_venda_itens')
          .select('id, produto_id, kit_id, nome, quantidade, preco_unitario, subtotal')
          .eq('venda_id', vendaId),
        supabase.from('erp_devolucao_itens')
          .select('venda_item_id, quantidade, devolucao:erp_devolucoes!inner(venda_id)')
          .eq('devolucao.venda_id', vendaId),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      const ja = new Map<string, number>();
      for (const d of devolvidos ?? []) {
        ja.set(d.venda_item_id, (ja.get(d.venda_item_id) ?? 0) + Number(d.quantidade));
      }
      return (itens ?? []).map((i: any) => ({
        ...i,
        devolvido: ja.get(i.id) ?? 0,
        devolvivel: Number(i.quantidade) - (ja.get(i.id) ?? 0),
      }));
    },
  });
}

export function useDevolucoes(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_devolucoes', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase.from('erp_devolucoes')
        .select('*, venda:erp_vendas(id, numero_pedido, consumidor_cpf, consumidor_nome, cliente:erp_pessoas(nome_razao, cpf_cnpj, endereco, codigo_municipio_ibge), notas:erp_notas_fiscais!erp_notas_fiscais_venda_id_fkey(id, tipo, numero, serie, status, finalidade)), itens:erp_devolucao_itens(id, nome, quantidade, retornou_estoque), nota:erp_notas_fiscais!erp_devolucoes_nota_fiscal_id_fkey(id, numero, serie, status, chave_acesso)')
        .order('created_at', { ascending: false }).limit(50);
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useRegistrarDevolucao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: {
      vendaId: string;
      itens: { venda_item_id: string; quantidade: number; retorna_estoque: boolean }[];
      motivo?: string;
    }) => {
      const { data, error } = await supabase.schema('erp').rpc('registrar_devolucao', {
        p_venda_id: p.vendaId,
        p_itens: p.itens,
        p_motivo: p.motivo ?? null,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, ...DOMINIOS_DA_VENDA);
      // devolução mexe em estoque, kardex, contas e pontos — invalida o conjunto
      qc.invalidateQueries({ queryKey: ['erp_devolucoes'] });
      qc.invalidateQueries({ queryKey: ['erp_itens_devolviveis'] });
      qc.invalidateQueries({ queryKey: ['erp_vendas'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque_movimentacoes'] });
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
      qc.invalidateQueries({ queryKey: ['erp_cartao_fidelidade'] });
    },
  });
}

// ========================================
// CONTROLE COMERCIAL — Orçamentos, OS, Consignações, Locações
// (migration 037_controle_comercial.sql)
// ========================================

export function useOrcamentos(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_orcamentos', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_orcamentos')
        .select('*, cliente:erp_pessoas(nome_razao), itens:erp_orcamento_itens(*)')
        .order('created_at', { ascending: false }).limit(200);
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateOrcamento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itens, ...orc }: {
      loja_id: string; cliente_id?: string | null; validade?: string | null; observacoes?: string | null;
      itens: { descricao: string; quantidade: number; valor_unitario: number }[];
    }) => {
      const total = itens.reduce((s, i) => s + i.quantidade * i.valor_unitario, 0);
      const { data, error } = await supabase.from('erp_orcamentos').insert({ ...orc, total, status: 'aberto' }).select().single();
      if (error) throw error;
      if (itens.length > 0) {
        const { error: e2 } = await supabase.from('erp_orcamento_itens')
          .insert(itens.map((i) => ({ ...i, orcamento_id: data.id, subtotal: i.quantidade * i.valor_unitario })));
        if (e2) throw e2;
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_orcamentos'] });
      invalidarDominios(qc, "pedidos", "pessoas");
    },
  });
}

export function useUpdateOrcamentoStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from('erp_orcamentos').update({ status }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_orcamentos'] });
      invalidarDominios(qc, "pedidos", "pessoas");
    },
  });
}

export function useOrdensServico(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_ordens_servico', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_ordens_servico')
        .select('*, cliente:erp_pessoas(nome_razao)')
        .order('created_at', { ascending: false }).limit(200);
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateOrdemServico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (os: {
      loja_id: string; cliente_id?: string | null; descricao: string; equipamento?: string | null;
      defeito_relatado?: string | null; valor_servicos?: number; valor_pecas?: number; previsao?: string | null;
    }) => {
      const { data, error } = await supabase.from('erp_ordens_servico')
        .insert({ ...os, status: 'aberta', valor_servicos: os.valor_servicos ?? 0, valor_pecas: os.valor_pecas ?? 0 })
        .select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_ordens_servico'] });
      invalidarDominios(qc, "pessoas");
    },
  });
}

export function useUpdateOrdemServico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; status?: string; valor_servicos?: number; valor_pecas?: number; laudo?: string | null }) => {
      const { error } = await supabase.from('erp_ordens_servico').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_ordens_servico'] });
      invalidarDominios(qc, "pessoas");
    },
  });
}

export function useConsignacoes(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_consignacoes', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_consignacoes')
        .select('*, cliente:erp_pessoas(nome_razao), itens:erp_consignacao_itens(*, produto:erp_produtos(nome))')
        .order('created_at', { ascending: false }).limit(200);
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateConsignacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itens, ...cons }: {
      loja_id: string; cliente_id: string; data_acerto_prevista?: string | null; observacoes?: string | null;
      itens: { produto_id: string; quantidade: number; valor_unitario: number }[];
    }) => {
      const total = itens.reduce((s, i) => s + i.quantidade * i.valor_unitario, 0);
      const { data, error } = await supabase.from('erp_consignacoes').insert({ ...cons, total, status: 'aberta' }).select().single();
      if (error) throw error;
      if (itens.length > 0) {
        const { error: e2 } = await supabase.from('erp_consignacao_itens')
          .insert(itens.map((i) => ({ ...i, consignacao_id: data.id, quantidade_devolvida: 0, quantidade_vendida: 0 })));
        if (e2) throw e2;
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_consignacoes'] });
      invalidarDominios(qc, "pessoas");
    },
  });
}

export function useUpdateConsignacaoStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const updates: any = { status };
      if (status === 'acertada') updates.data_acerto = new Date().toISOString();
      const { error } = await supabase.from('erp_consignacoes').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_consignacoes'] });
      invalidarDominios(qc, "pessoas");
    },
  });
}

export function useLocacoes(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_locacoes', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let query = supabase.from('erp_locacoes')
        .select('*, cliente:erp_pessoas(nome_razao)')
        .order('created_at', { ascending: false }).limit(200);
      if (lojaId) query = query.eq('loja_id', lojaId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateLocacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (loc: {
      loja_id: string; cliente_id: string; descricao_item: string; data_inicio: string;
      data_fim_prevista?: string | null; valor_periodo: number; caucao?: number | null; observacoes?: string | null;
    }) => {
      const { data, error } = await supabase.from('erp_locacoes').insert({ ...loc, status: 'ativa' }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_locacoes'] });
      invalidarDominios(qc, "pessoas");
    },
  });
}

export function useUpdateLocacaoStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const updates: any = { status };
      if (status === 'devolvida') updates.data_devolucao = new Date().toISOString();
      const { error } = await supabase.from('erp_locacoes').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_locacoes'] });
      invalidarDominios(qc, "pessoas");
    },
  });
}

// ========================================
// KARDEX / MOVIMENTAÇÕES DE ESTOQUE
// (migration 045 — o livro de estoque; nunca editável)
// ========================================
export interface EstoqueMovimentacaoFiltro {
  lojaId?: string;
  produtoId?: string;
  tipo?: string;
  origem?: string;
  dataInicio?: string;
  dataFim?: string;
  limite?: number;
}

export function useEstoqueMovimentacoes(filtros: EstoqueMovimentacaoFiltro = {}) {
  return useQuery<any[]>({
    queryKey: ['erp_estoque_movimentacoes', filtros],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .from('erp_estoque_movimentacoes')
        .select('*, produto:erp_produtos(id, nome, sku, unidade), loja:erp_lojas(id, nome, apelido)')
        .order('created_at', { ascending: false })
        .limit(filtros.limite ?? 300);

      if (filtros.lojaId) q = q.eq('loja_id', filtros.lojaId);
      if (filtros.produtoId) q = q.eq('produto_id', filtros.produtoId);
      if (filtros.tipo) q = q.eq('tipo', filtros.tipo);
      if (filtros.origem) q = q.eq('origem', filtros.origem);
      if (filtros.dataInicio) q = q.gte('created_at', filtros.dataInicio);
      if (filtros.dataFim) q = q.lte('created_at', filtros.dataFim);

      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useAjustarEstoque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      lojaId, produtoId, novaQuantidade, observacao,
    }: { lojaId: string; produtoId: string; novaQuantidade: number; observacao?: string }) => {
      const { error } = await supabase
        .schema('erp')
        .rpc('ajustar_estoque_atomico', {
          p_loja_id: lojaId,
          p_produto_id: produtoId,
          p_nova_quantidade: novaQuantidade,
          p_observacao: observacao ?? null,
        });
      if (error) throw new Error(`Falha ao ajustar estoque: ${error.message}`);
    },
    onSuccess: () => {
      invalidarDominios(qc, "estoque");
      qc.invalidateQueries({ queryKey: ['erp_estoque'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque_movimentacoes'] });
    },
  });
}

// ========================================
// FICHA DO PRODUTO (etapa 4 dos pedidos da loja, 10/10/2026)
// ========================================

/** Produto + posição de estoque NA LOJA (quantidade e custo médio). */
export function useFichaProduto(produtoId?: string, lojaId?: string | null) {
  return useQuery<{ produto: any; estoque: any | null } | null>({
    queryKey: ["erp_ficha_produto", produtoId, lojaId],
    enabled: !!produtoId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !produtoId) return null;
      const { data: produto, error } = await supabase.from("erp_produtos").select("*").eq("id", produtoId).maybeSingle();
      if (error) throw error;
      let estoque = null;
      if (lojaId) {
        const r = await supabase.from("erp_estoque").select("quantidade, custo_medio, updated_at")
          .eq("produto_id", produtoId).eq("loja_id", lojaId).maybeSingle();
        if (r.error) throw r.error;
        estoque = r.data;
      }
      return { produto, estoque };
    },
  });
}

/** Toda a movimentação do produto na loja no período — sem o corte de 1000 linhas. */
export function useMovimentosDoProduto(produtoId?: string, lojaId?: string | null, de?: string, ate?: string) {
  return useQuery<any[]>({
    queryKey: ["erp_movimentos_produto", produtoId, lojaId, de, ate],
    enabled: !!produtoId && !!lojaId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !produtoId || !lojaId) return [];
      return lerTudo(() => {
        let q = supabase.from("erp_estoque_movimentacoes").select("*")
          .eq("produto_id", produtoId).eq("loja_id", lojaId);
        // o dia é o do relógio da loja, não o UTC do banco
        if (de) q = q.gte("created_at", new Date(`${de}T00:00:00`).toISOString());
        if (ate) q = q.lte("created_at", new Date(`${ate}T23:59:59.999`).toISOString());
        return q.order("created_at", { ascending: false }).order("id");
      });
    },
  });
}

/**
 * Reposição: entrada de mercadoria com custo, pelo Kardex. O custo médio da
 * loja se move pelo custo informado (creditar_estoque_atomico).
 */
export function useReporEstoque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ lojaId, produtoId, quantidade, custo }: { lojaId: string; produtoId: string; quantidade: number; custo?: number | null }) => {
      const { error } = await supabase.schema("erp").rpc("creditar_estoque_atomico", {
        p_loja_id: lojaId,
        p_itens: [{ produto_id: produtoId, quantidade, ...(custo != null && custo > 0 ? { custo_unitario: custo } : {}) }],
        p_origem: "reposicao",
        p_documento_id: null,
      });
      if (error) throw new Error(`Falha na reposição: ${error.message}`);
    },
    onSuccess: () => invalidarDominios(qc, "estoque"),
  });
}

// ========================================
// INVENTÁRIO / BALANÇO
// ========================================
export function useInventarios(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_inventarios', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .from('erp_inventarios')
        .select('*, loja:erp_lojas(id, nome, apelido)')
        .order('created_at', { ascending: false });
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useInventarioItens(inventarioId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_inventario_itens', inventarioId],
    enabled: !!inventarioId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !inventarioId) return [];
      const { data, error } = await supabase
        .from('erp_inventario_itens')
        .select('*, produto:erp_produtos(id, nome, sku, unidade, codigo_barras)')
        .eq('inventario_id', inventarioId);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useAbrirInventario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ lojaId, observacoes }: { lojaId: string; observacoes?: string }) => {
      const { data, error } = await supabase
        .schema('erp')
        .rpc('abrir_inventario', { p_loja_id: lojaId, p_observacoes: observacoes ?? null });
      if (error) throw new Error(`Falha ao abrir inventário: ${error.message}`);
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_inventarios'] }),
  });
}

export function useSalvarContagem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itemId, quantidadeContada }: { itemId: string; quantidadeContada: number | null }) => {
      const { error } = await supabase
        .from('erp_inventario_itens')
        .update({ quantidade_contada: quantidadeContada })
        .eq('id', itemId);
      if (error) throw new Error(`Falha ao salvar contagem: ${error.message}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_inventario_itens'] }),
  });
}

export function useAplicarInventario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (inventarioId: string) => {
      const { data, error } = await supabase
        .schema('erp')
        .rpc('aplicar_inventario', { p_inventario_id: inventarioId });
      if (error) throw new Error(`Falha ao aplicar inventário: ${error.message}`);
      return data as { inventario_id: string; itens_ajustados: number };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_inventarios'] });
      qc.invalidateQueries({ queryKey: ['erp_inventario_itens'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque_movimentacoes'] });
    },
  });
}

// ========================================
// PLANO DE CONTAS / CENTROS DE CUSTO / DRE
// ========================================
export function usePlanoContas() {
  return useQuery<any[]>({
    queryKey: ['erp_plano_contas'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('erp_plano_contas')
        .select('*')
        .eq('ativo', true)
        .order('codigo');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCentrosCusto() {
  return useQuery<any[]>({
    queryKey: ['erp_centros_custo'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('erp_centros_custo')
        .select('*, loja:erp_lojas(id, nome)')
        .eq('ativo', true)
        .order('codigo');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useDreMensal(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_dre_mensal', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase.from('vw_dre_resumo').select('*').order('competencia', { ascending: false });
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// AUDITORIA (somente admin — RLS garante)
// ========================================
export function useAuditoria(filtros: { tabela?: string; registroId?: string; limite?: number } = {}) {
  return useQuery<any[]>({
    queryKey: ['erp_auditoria', filtros],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .from('erp_auditoria')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(filtros.limite ?? 200);
      if (filtros.tabela) q = q.eq('tabela', filtros.tabela);
      if (filtros.registroId) q = q.eq('registro_id', filtros.registroId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// EVENTOS FISCAIS (migration 047)
// cancelamento, carta de correção, inutilização e devolução
// ========================================
export function useNfeEventos(notaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_nfe_eventos', notaId],
    enabled: !!notaId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !notaId) return [];
      const { data, error } = await supabase
        .from('erp_nfe_eventos')
        .select('*')
        .eq('nota_id', notaId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useInutilizacoes(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_inutilizacoes', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .from('erp_inutilizacoes')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Extrai a mensagem real da Edge Function (que responde com { erro, detalhe }). */
async function erroEdgeFunction(error: any, fallback: string): Promise<string> {
  let detalhe = error?.message ?? fallback;
  try {
    const ctx = await error?.context?.json?.();
    if (ctx?.erro) {
      detalhe = ctx.detalhe?.motivo ? `${ctx.erro}: ${ctx.detalhe.motivo}` : ctx.erro;
      if (ctx.numeros?.length) detalhe += ` (números: ${ctx.numeros.join(', ')})`;
      if (ctx.faltas?.length) detalhe += `: ${ctx.faltas.join(', ')}`;
    }
  } catch { /* mantém a mensagem padrão */ }
  return detalhe;
}

// ========================================
// ASSISTENTE DE IA (edge erp-assistente → agente do n8n, migration 124)
// ========================================
export function usePerguntarAssistente() {
  return useMutation({
    mutationFn: async (p: { mensagem: string; conversa_id?: string; rota?: string; loja_id?: string | null }) => {
      const { data, error } = await supabase.functions.invoke('erp-assistente', { body: p });
      if (error) throw new Error(await erroEdgeFunction(error, 'o assistente não respondeu'));
      return data as { resposta: string; conversa_id: string };
    },
  });
}

export function useCancelarNFe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ nota_id, justificativa }: { nota_id: string; justificativa: string }) => {
      const { data, error } = await supabase.functions.invoke('erp-eventos-fiscais', {
        body: { acao: 'cancelar', nota_id, justificativa },
      });
      if (error) throw new Error(await erroEdgeFunction(error, 'falha ao cancelar'));
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_notas_fiscais'] });
      qc.invalidateQueries({ queryKey: ['erp_nfe_eventos'] });
    },
  });
}

/**
 * Cancelar venda (migration 099). A ordem — simular, cancelar a nota na
 * SEFAZ, cancelar a venda — está em src/lib/cancelar-venda.ts: invertida,
 * uma recusa do banco deixaria a nota cancelada e a venda de pé.
 */
export function useCancelarVenda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ vendaId, motivo, aoAvancar }: { vendaId: string; motivo: string; aoAvancar?: (etapa: string) => void }) => {
      const rpc = async (simular: boolean) => {
        const { data, error } = await supabase.rpc("cancelar_venda", { p_venda_id: vendaId, p_motivo: motivo, p_simular: simular });
        if (error) throw error;
        return data as ResultadoCancelamento;
      };
      return cancelarVendaEmOrdem({
        simular: () => rpc(true),
        notas: async () => {
          const { data, error } = await supabase
            .from("erp_notas_fiscais").select("id, numero, tipo, status").eq("venda_id", vendaId);
          if (error) throw error;
          return (data ?? []) as NotaDaVenda[];
        },
        cancelarNota: async (notaId) => {
          const { data, error } = await supabase.functions.invoke("erp-eventos-fiscais", {
            body: { acao: "cancelar", nota_id: notaId, justificativa: motivo },
          });
          if (error) throw new Error(await erroEdgeFunction(error, "falha ao cancelar a nota"));
          if (data && (data as any).cancelada === false) throw new Error((data as any).motivo ?? "SEFAZ recusou");
          return data;
        },
        cancelar: () => rpc(false),
        aoAvancar,
      });
    },
    // A venda cancelada mexe em tudo que a venda mexeu: caixa, estoque, contas,
    // comissão, fidelidade, pedidos — e nas notas.
    onSettled: () => {
      invalidarDominios(qc, ...DOMINIOS_DA_VENDA);
      qc.invalidateQueries({ queryKey: ["erp_notas_fiscais"] });
      qc.invalidateQueries({ queryKey: ["erp_nfe_eventos"] });
    },
  });
}

export function useCartaCorrecao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ nota_id, correcao }: { nota_id: string; correcao: string }) => {
      const { data, error } = await supabase.functions.invoke('erp-eventos-fiscais', {
        body: { acao: 'cce', nota_id, correcao },
      });
      if (error) throw new Error(await erroEdgeFunction(error, 'falha na carta de correção'));
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_nfe_eventos'] }),
  });
}

export function useInutilizarNumeracao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      loja_id: string; serie: number; numero_inicial: number;
      numero_final: number; justificativa: string; modelo?: number;
    }) => {
      const { data, error } = await supabase.functions.invoke('erp-eventos-fiscais', {
        body: { acao: 'inutilizar', ...params },
      });
      if (error) throw new Error(await erroEdgeFunction(error, 'falha na inutilização'));
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_inutilizacoes'] }),
  });
}

/** O que a edge pediu para completar antes de emitir a NF-e de devolução. */
export interface PendenciaNotaDevolucao {
  mensagem: string;
  destinatario?: { faltas: string[]; sugestao: any };
  nItens?: { id: string; nome: string }[];
  faltas?: string[];
}

/**
 * NF-e de devolução de cliente a partir da devolução registrada (parcial ou
 * total; venda com NF-e ou NFC-e). Quando faltam dados (cupom sem CPF e
 * endereço; nota original sem XML), o erro traz `pendencia` com o que pedir.
 */
export function useEmitirNotaDevolucao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: {
      devolucao_id: string; loja_id: string; espelho?: boolean;
      destinatario?: { cpf_cnpj: string; nome: string; endereco: Record<string, string> };
      n_itens?: Record<string, number>;
    }) => {
      const { data, error } = await supabase.functions.invoke('erp-emitir-nfe', { body: { ...p, tipo: 'nfe' } });
      if (error) {
        let ctx: any = null;
        try { ctx = await error?.context?.clone?.().json?.(); } catch { /* sem corpo */ }
        if (ctx?.precisa_destinatario || ctx?.precisa_n_item) {
          const e: any = new Error(ctx.erro);
          e.pendencia = {
            mensagem: ctx.erro,
            ...(ctx.precisa_destinatario ? { destinatario: { faltas: ctx.faltas ?? [], sugestao: ctx.sugestao ?? {} } } : {}),
            ...(ctx.precisa_n_item ? { nItens: ctx.precisa_n_item } : {}),
          } satisfies PendenciaNotaDevolucao;
          throw e;
        }
        throw new Error(await erroEdgeFunction(error, 'falha na NF-e de devolução'));
      }
      if (data && data.autorizada === false) {
        throw new Error(`SEFAZ rejeitou (cStat ${data.cstat}): ${data.motivo}`);
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_notas_fiscais'] });
      qc.invalidateQueries({ queryKey: ['erp_devolucoes'] });
    },
  });
}

// ========================================
// CONTAS A PAGAR / RECEBER (migration 049)
// ========================================
export function useBaixarConta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      contaId, valor, data, forma,
    }: { contaId: string; valor?: number; data?: string; forma?: string }) => {
      const { error } = await supabase
        .schema('erp')
        .rpc('baixar_conta', {
          p_conta_id: contaId,
          p_valor: valor ?? null,
          p_data: data ?? null,
          p_forma: forma ?? null,
        });
      if (error) throw new Error(`Falha ao baixar conta: ${error.message}`);
    },
    onSuccess: () => {
      invalidarDominios(qc, "contas");
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
      qc.invalidateQueries({ queryKey: ['erp_dre_mensal'] });
    },
  });
}

// ========================================
// FASE 3 — ciclo comercial (migration 050)
// ========================================
export function useConverterOrcamento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      orcamentoId, formaPagamento = 'dinheiro', caixaId,
    }: { orcamentoId: string; formaPagamento?: string; caixaId?: string }) => {
      const { data, error } = await supabase
        .schema('erp')
        .rpc('converter_orcamento_em_venda', {
          p_orcamento_id: orcamentoId,
          p_forma_pagamento: formaPagamento,
          p_caixa_id: caixaId ?? null,
        });
      if (error) throw new Error(`Falha ao converter orçamento: ${error.message}`);
      return data as string;  // id da venda criada
    },
    onSuccess: () => {
      invalidarDominios(qc, ...DOMINIOS_DA_VENDA);
      // A conversão baixa estoque e gera a conta a receber, então invalida tudo isso
      qc.invalidateQueries({ queryKey: ['erp_orcamentos'] });
      qc.invalidateQueries({ queryKey: ['erp_vendas'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque'] });
      qc.invalidateQueries({ queryKey: ['erp_estoque_movimentacoes'] });
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
    },
  });
}

export function useTabelasPreco(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_tabelas_preco', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .from('erp_tabelas_preco')
        .select('*, itens:erp_tabela_preco_itens(id, produto_id, preco, quantidade_minima)')
        .order('prioridade', { ascending: false });
      if (lojaId) q = q.or(`loja_id.eq.${lojaId},loja_id.is.null`);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSalvarTabelaPreco() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (tabela: any) => {
      // itens vai numa chamada à parte (erp_tabela_preco_itens)
      const { itens: _itens, ...cabecalho } = tabela;
      const { data, error } = await supabase
        .from('erp_tabelas_preco')
        .upsert(cabecalho)
        .select()
        .single();
      if (error) throw new Error(`Falha ao salvar tabela de preços: ${error.message}`);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_tabelas_preco'] }),
  });
}

export function useSalvarPrecoItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: {
      id?: string; tabela_id: string; produto_id: string;
      preco: number; quantidade_minima?: number;
    }) => {
      const { error } = await supabase
        .from('erp_tabela_preco_itens')
        .upsert({ quantidade_minima: 1, ...item }, { onConflict: 'tabela_id,produto_id,quantidade_minima' });
      if (error) throw new Error(`Falha ao salvar preço: ${error.message}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_tabelas_preco'] }),
  });
}

/**
 * Preço efetivo de um produto: item específico > ajuste da tabela > preço do
 * produto. Resolvido no banco para o PDV e o front usarem a MESMA regra.
 */
export function usePrecoEfetivo(params: {
  produtoId?: string; lojaId?: string; clienteId?: string; quantidade?: number;
}) {
  return useQuery<number | null>({
    queryKey: ['erp_preco_efetivo', params],
    enabled: !!params.produtoId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !params.produtoId) return null;
      const { data, error } = await supabase
        .schema('erp')
        .rpc('preco_efetivo', {
          p_produto_id: params.produtoId,
          p_loja_id: params.lojaId ?? null,
          p_cliente_id: params.clienteId ?? null,
          p_quantidade: params.quantidade ?? 1,
        });
      if (error) throw error;
      return data === null ? null : Number(data);
    },
  });
}

// ========================================
// FASE 6 — distribuição DF-e (migration 051)
//
// A SEFAZ entrega toda NF-e emitida contra o nosso CNPJ. Enquanto a nota
// estiver como `resumo`, só temos cabeçalho e valor: os itens (e portanto o
// custo real) só chegam depois da manifestação.
// ========================================
export function useDfePendentes(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_dfe_pendentes', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .schema('erp')
        .from('vw_dfe_pendentes')
        .select('*')
        .order('data_emissao', { ascending: false });
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useDfeStatus() {
  return useQuery<any[]>({
    queryKey: ['erp_dfe_nsu'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .schema('erp')
        .from('erp_dfe_nsu')
        .select('*, loja:erp_lojas(id, nome, uf)');
      if (error) throw error;
      return data ?? [];
    },
    // O NSU muda quando a varredura roda; 60s evita a tela mentir por muito tempo.
    refetchInterval: 60_000,
  });
}

export function useDfeConsultas(lojaId?: string, limite = 20) {
  return useQuery<any[]>({
    queryKey: ['erp_dfe_consultas', lojaId, limite],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .schema('erp')
        .from('erp_dfe_consultas')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limite);
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

function invalidarDfe(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['erp_dfe_pendentes'] });
  qc.invalidateQueries({ queryKey: ['erp_dfe_nsu'] });
  qc.invalidateQueries({ queryKey: ['erp_dfe_consultas'] });
}

export function useSincronizarDfe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ loja_id, forcar }: { loja_id: string; forcar?: boolean }) => {
      const { data, error } = await supabase.functions.invoke('erp-dfe', {
        body: { acao: 'sincronizar', loja_id, forcar },
      });
      if (error) throw new Error(await erroEdgeFunction(error, 'falha ao consultar a SEFAZ'));
      return data;
    },
    onSuccess: () => invalidarDfe(qc),
  });
}

export function useManifestarDfe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      nfe_entrada_id, tipo, justificativa,
    }: { nfe_entrada_id: string; tipo: string; justificativa?: string }) => {
      const { data, error } = await supabase.functions.invoke('erp-dfe', {
        body: { acao: 'manifestar', nfe_entrada_id, tipo, justificativa },
      });
      if (error) throw new Error(await erroEdgeFunction(error, 'falha ao manifestar'));
      return data;
    },
    onSuccess: () => invalidarDfe(qc),
  });
}

export function useBaixarNfePorChave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ loja_id, chave }: { loja_id: string; chave: string }) => {
      const { data, error } = await supabase.functions.invoke('erp-dfe', {
        body: { acao: 'baixar_chave', loja_id, chave },
      });
      if (error) throw new Error(await erroEdgeFunction(error, 'falha ao baixar a nota'));
      return data;
    },
    onSuccess: () => invalidarDfe(qc),
  });
}

// ========================================
// FASE 5 — PDV offline (migration 052)
// ========================================
/**
 * Saldos negativos: o passivo que a venda offline deixa. Não é erro a
 * corrigir na mão — é a lista do que precisa de contagem no inventário.
 */
export function useEstoqueNegativo(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_estoque_negativo', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .schema('erp')
        .from('vw_estoque_negativo')
        .select('*')
        .order('quantidade', { ascending: true });
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// FASE 4 — BI sobre a fundação da fase 1 (migration 053)
// ========================================
/**
 * Curva ABC sobre venda REALIZADA. Calculada a partir de preço de tabela
 * seria uma opinião; a partir do que saiu do caixa é um fato.
 */
export function useCurvaAbc(params: { lojaId?: string; desde?: string; ate?: string } = {}) {
  return useQuery<any[]>({
    queryKey: ['erp_curva_abc', params],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .schema('erp')
        .rpc('curva_abc', {
          p_loja_id: params.lojaId ?? null,
          p_desde: params.desde ?? null,
          p_ate: params.ate ?? null,
        });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSugestaoCompra(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_sugestao_compra', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase.from('vw_sugestao_compra').select('*').order('dias_de_cobertura', { ascending: true, nullsFirst: false });
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useEstoqueParado(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_estoque_parado', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase.from('vw_estoque_parado').select('*').order('capital_parado', { ascending: false });
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ========================================
// FASE 7 — escrituração fiscal (migration 054)
// ========================================
export function useSpedArquivos(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_sped_arquivos', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      // `conteudo` fica de fora da listagem de propósito: o arquivo pode ter
      // megabytes e só o que vai ser baixado precisa dele.
      let q = supabase
        .from('erp_sped_arquivos')
        .select('id, loja_id, tipo, competencia, data_inicial, data_final, finalidade, perfil, linhas, bytes, avisos, created_at')
        .order('created_at', { ascending: false })
        .limit(30);
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useGerarSped() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      loja_id: string; competencia: string; tipo?: 'efd' | 'sintegra'; finalidade?: '0' | '1';
    }) => {
      const { data, error } = await supabase.functions.invoke('erp-sped', { body: params });
      if (error) throw new Error(await erroEdgeFunction(error, 'falha ao gerar a escrituração'));
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['erp_sped_arquivos'] }),
  });
}

/** Busca o conteúdo só na hora de baixar. */
export async function baixarSped(arquivoId: string): Promise<string> {
  const { data, error } = await supabase
    .from('erp_sped_arquivos')
    .select('conteudo')
    .eq('id', arquivoId)
    .single();
  if (error) throw new Error(`Falha ao ler o arquivo: ${error.message}`);
  return data.conteudo as string;
}

/**
 * Lê no cadastro da SEFAZ os dados do próprio CNPJ da loja. O endereço daqui
 * é o do EMITENTE em toda NF-e e NFC-e — digitado à mão ele diverge em
 * silêncio, e a divergência só aparece quando a nota é recusada.
 *
 * Sem `aplicar` a chamada só compara e devolve as divergências.
 */
export function useConsultarCadastroSefaz() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ loja_id, aplicar }: { loja_id: string; aplicar?: boolean }) => {
      const { data, error } = await supabase.functions.invoke('erp-consultar-cadastro', {
        body: { loja_id, aplicar },
      });
      if (error) throw new Error(await erroEdgeFunction(error, 'falha ao consultar a SEFAZ'));
      return data;
    },
    onSuccess: (d: any) => {
      if (d?.aplicado) qc.invalidateQueries({ queryKey: ['erp_lojas'] });
    },
  });
}

// ========================================
// FASE 8 — crediário próprio e fidelidade (migration 055)
// ========================================
export function useCrediarioContratos(lojaId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_crediario_contratos', lojaId],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      let q = supabase
        .from('erp_crediario_parcelas')
        .select('*, cliente:erp_pessoas(id, nome_razao, cpf_cnpj, telefone), parcelas:erp_crediario_parcela_itens(*)')
        .order('created_at', { ascending: false });
      if (lojaId) q = q.eq('loja_id', lojaId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Quem deve, quanto, e quanto ainda cabe no limite. */
export function useCrediarioClientes() {
  return useQuery<any[]>({
    queryKey: ['erp_crediario_clientes'],
    queryFn: async () => {
      if (!isSupabaseConfigured()) return [];
      const { data, error } = await supabase
        .from('vw_crediario_clientes')
        .select('*')
        .order('em_atraso', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useAbrirCrediario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: {
      vendaId: string; parcelas: number; jurosMensal?: number;
      tipoJuros?: 'simples' | 'composto'; primeiraData?: string; entrada?: number;
    }) => {
      const { data, error } = await supabase.schema('erp').rpc('abrir_crediario', {
        p_venda_id: p.vendaId,
        p_parcelas: p.parcelas,
        p_juros_mensal: p.jurosMensal ?? null,
        p_tipo_juros: p.tipoJuros ?? 'composto',
        p_primeira_data: p.primeiraData ?? null,
        p_entrada: p.entrada ?? 0,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => {
      invalidarDominios(qc, "contas");
      // O contrato substitui a conta a receber da venda, então o financeiro muda junto.
      qc.invalidateQueries({ queryKey: ['erp_crediario_contratos'] });
      qc.invalidateQueries({ queryKey: ['erp_crediario_clientes'] });
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
    },
  });
}

export function useBaixarParcelaCrediario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { itemId: string; valor?: number; data?: string; forma?: string }) => {
      const { data, error } = await supabase.schema('erp').rpc('baixar_parcela_crediario', {
        p_item_id: p.itemId,
        p_valor: p.valor ?? null,
        p_data: p.data ?? null,
        p_forma: p.forma ?? null,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_crediario_contratos'] });
      qc.invalidateQueries({ queryKey: ['erp_crediario_clientes'] });
      qc.invalidateQueries({ queryKey: ['erp_contas'] });
    },
  });
}

export function useEmitirCartaoFidelidade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { clienteId: string; lojaId: string }) => {
      const { data, error } = await supabase.schema('erp').rpc('emitir_cartao_fidelidade', {
        p_cliente_id: p.clienteId,
        p_loja_id: p.lojaId,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_cartao_fidelidade'] });
      invalidarDominios(qc, "pessoas", "fidelidade");
    },
  });
}

export function useResgatarPontos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { cartaoId: string; pontos: number; vendaId?: string }) => {
      const { data, error } = await supabase.schema('erp').rpc('resgatar_pontos', {
        p_cartao_id: p.cartaoId,
        p_pontos: p.pontos,
        p_venda_id: p.vendaId ?? null,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp_cartao_fidelidade'] });
      invalidarDominios(qc, "fidelidade", "pessoas");
    },
  });
}

export function useMovimentacoesFidelidade(cartaoId?: string) {
  return useQuery<any[]>({
    queryKey: ['erp_fidelidade_movimentacoes', cartaoId],
    enabled: !!cartaoId,
    queryFn: async () => {
      if (!isSupabaseConfigured() || !cartaoId) return [];
      const { data, error } = await supabase
        .from('erp_cartao_fidelidade_movimentacoes')
        .select('*')
        .eq('cartao_id', cartaoId)
        .order('data_movimentacao', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
}
