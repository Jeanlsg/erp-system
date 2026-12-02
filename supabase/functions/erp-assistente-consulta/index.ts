// ============================================================
// erp-assistente-consulta — as ferramentas do agente de IA (n8n).
//
// Quem chama é o n8n, com a chave do assistente no header
// X-Assistente-Chave e o id da sessão aberta por erp-assistente. A edge
// assina um JWT de 5 minutos DO USUÁRIO da sessão e consulta com ele: a
// RLS é a mesma da tela. Nada aqui grava no ERP — só leitura, e só as
// consultas desta lista (o agente não monta SQL nem escolhe tabela).
//
// Body: { sessao: uuid, consulta: string, parametros?: object }
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SignJWT } from "https://esm.sh/jose@5.9.6";
import { clienteAdmin, jsonResponse } from "../_shared/erp-admin.ts";

const CONHECIMENTO_URL = Deno.env.get("ERP_CONHECIMENTO_URL") ?? "https://erp.lojaxlife.com.br/tutorial/conhecimento.json";
const TZ = "America/Recife";

type P = Record<string, unknown>;
// deno-lint-ignore no-explicit-any
type Db = any;

const r2 = (v: number) => Math.round(v * 100) / 100;
const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
const dataOk = (v: unknown, padrao: string) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : padrao;
const somaDias = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
};
/** Início/fim do dia em Pernambuco (UTC-3, sem horário de verão) como timestamptz. */
const inicioDia = (iso: string) => `${iso}T00:00:00-03:00`;
const fimDia = (iso: string) => `${iso}T23:59:59.999-03:00`;
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function igual(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonResponse({ erro: "use POST" }, 405);
  const admin = clienteAdmin();

  const { data: chave } = await admin.rpc("assistente_segredo", { p_nome: "assistente_chave" });
  const recebida = req.headers.get("X-Assistente-Chave") ?? "";
  if (!chave || !recebida || !igual(String(chave), recebida)) return jsonResponse({ erro: "não autorizado" }, 401);

  let body: { sessao?: string; consulta?: string; parametros?: P | string };
  try { body = await req.json(); } catch { return jsonResponse({ erro: "corpo inválido" }, 400); }
  let parametros: P = {};
  if (typeof body.parametros === "string") { try { parametros = JSON.parse(body.parametros || "{}"); } catch { parametros = {}; } }
  else parametros = body.parametros ?? {};

  if (!/^[0-9a-f-]{36}$/i.test(String(body.sessao ?? ""))) return jsonResponse({ erro: "sessão inválida: use o id que veio no contexto (sessao: ...)" }, 422);
  const { data: sessao } = await admin.from("erp_assistente_sessoes")
    .select("usuario_id, loja_id, expira_em").eq("id", body.sessao).maybeSingle();
  if (!sessao || new Date(sessao.expira_em) < new Date()) {
    return jsonResponse({ erro: "sessão expirada: peça ao usuário para mandar a pergunta de novo" }, 401);
  }

  const consulta = String(body.consulta ?? "");
  try {
    if (consulta === "ajuda") return jsonResponse(await ajuda(String(parametros.termo ?? "")), 200);

    const db = await clienteDoUsuario(sessao.usuario_id);
    const loja = String(parametros.loja_id ?? "") || sessao.loja_id || null;
    const fn = CONSULTAS[consulta];
    if (!fn) return jsonResponse({ erro: `consulta desconhecida: ${consulta}`, disponiveis: ["ajuda", ...Object.keys(CONSULTAS)] }, 422);
    return jsonResponse(await fn(db, parametros, loja), 200);
  } catch (e) {
    console.error("erp-assistente-consulta:", consulta, e);
    return jsonResponse({ erro: e instanceof Error ? e.message : String(e) }, 500);
  }
});

/** Cliente com um JWT curto do próprio usuário: a RLS vale como na tela. */
async function clienteDoUsuario(usuarioId: string): Promise<Db> {
  const segredo = new TextEncoder().encode(Deno.env.get("JWT_SECRET") ?? "");
  const agora = Math.floor(Date.now() / 1000);
  const jwt = await new SignJWT({ role: "authenticated", aud: "authenticated" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(usuarioId).setIssuedAt(agora).setExpirationTime(agora + 300)
    .sign(segredo);
  return createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    db: { schema: "erp" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function erroDb(error: { message?: string } | null) {
  if (error) throw new Error(error.message ?? "erro ao consultar");
}

// ---------- ajuda: tutoriais e FAQ (o mesmo texto da Central de Tutoriais) ----------
let cacheConhecimento: { em: number; itens: any[] } | null = null;
async function ajuda(termo: string) {
  if (!cacheConhecimento || Date.now() - cacheConhecimento.em > 10 * 60_000) {
    const r = await fetch(CONHECIMENTO_URL, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`não consegui ler os tutoriais (${r.status})`);
    cacheConhecimento = { em: Date.now(), itens: await r.json() };
  }
  const palavras = semAcento(termo).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  if (!palavras.length) return { erro: "informe o termo, ex.: 'nota de devolução'" };
  const pontuados = cacheConhecimento.itens.map((it) => {
    const titulo = semAcento(`${it.titulo} ${it.pergunta ?? ""}`);
    const corpo = semAcento(JSON.stringify(it));
    let p = 0;
    for (const w of palavras) {
      if (titulo.includes(w)) p += 5;
      const n = corpo.split(w).length - 1;
      p += Math.min(n, 6);
    }
    return { it, p };
  }).filter((x) => x.p > 0).sort((a, b) => b.p - a.p).slice(0, 4);
  return { resultados: pontuados.map((x) => x.it) };
}

// ---------- consultas de dados ----------
const CONSULTAS: Record<string, (db: Db, p: P, loja: string | null) => Promise<unknown>> = {
  async lojas(db) {
    const { data, error } = await db.from("erp_lojas").select("id, nome, apelido, cidade, uf, matriz").eq("ativo", true);
    erroDb(error);
    return { lojas: data };
  },

  async vendas_resumo(db, p, loja) {
    const hoje = hojeISO();
    const de = dataOk(p.de, hoje), ate = dataOk(p.ate, de);
    const todasLojas = p.todas_lojas === true || p.todas_lojas === "true";
    const vendas: any[] = [];
    for (let off = 0; off < 20000; off += 1000) {
      let q = db.from("erp_vendas").select("id, loja_id, total, desconto, status, lucro_total, data_venda")
        .gte("data_venda", inicioDia(de)).lte("data_venda", fimDia(ate)).range(off, off + 999);
      if (loja && !todasLojas) q = q.eq("loja_id", loja);
      const { data, error } = await q;
      erroDb(error);
      vendas.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    const ok = vendas.filter((v) => v.status === "finalizada");
    const total = ok.reduce((s, v) => s + Number(v.total ?? 0), 0);
    const porForma: Record<string, number> = {};
    const ids = ok.map((v) => v.id);
    for (let i = 0; i < ids.length; i += 300) {
      const { data, error } = await db.from("erp_venda_pagamentos").select("forma, valor").in("venda_id", ids.slice(i, i + 300));
      erroDb(error);
      for (const pg of data ?? []) porForma[pg.forma] = r2((porForma[pg.forma] ?? 0) + Number(pg.valor ?? 0));
    }
    return {
      periodo: { de, ate }, escopo: todasLojas || !loja ? "todas as lojas que o usuário vê" : "loja escolhida",
      vendas_finalizadas: ok.length, faturamento: r2(total),
      ticket_medio: ok.length ? r2(total / ok.length) : 0,
      descontos: r2(ok.reduce((s, v) => s + Number(v.desconto ?? 0), 0)),
      lucro_estimado: r2(ok.reduce((s, v) => s + Number(v.lucro_total ?? 0), 0)),
      canceladas: vendas.filter((v) => v.status === "cancelada").length,
      devolvidas: vendas.filter((v) => v.status === "devolvida").length,
      pendentes: vendas.filter((v) => v.status === "pendente").length,
      por_forma_pagamento: porForma,
    };
  },

  async venda(db, p) {
    const numero = Number(p.numero_pedido);
    if (!numero) return { erro: "informe numero_pedido" };
    const { data, error } = await db.from("erp_vendas")
      .select("numero_pedido, data_venda, status, subtotal, desconto, total, consumidor_nome, motivo_cancelamento, cliente:erp_pessoas(nome_razao), itens:erp_venda_itens(nome, quantidade, preco_unitario, subtotal), pagamentos:erp_venda_pagamentos(forma, valor, parcelas), loja:erp_lojas(apelido, nome)")
      .eq("numero_pedido", numero).limit(3);
    erroDb(error);
    if (!data?.length) return { resultado: "nenhuma venda com esse número que este usuário possa ver" };
    return { vendas: data };
  },

  async estoque_produto(db, p) {
    const termo = String(p.busca ?? "").trim().replace(/[%,()]/g, " ");
    if (termo.length < 2) return { erro: "informe busca (nome, SKU ou código de barras)" };
    const { data: produtos, error } = await db.from("erp_produtos")
      .select("id, nome, sku, codigo_barras, preco_venda, estoque_minimo, controla_lote")
      .eq("ativo", true)
      .or(`nome.ilike.%${termo}%,sku.ilike.%${termo}%,codigo_barras.eq.${termo.replace(/\s/g, "")}`)
      .order("nome").limit(10);
    erroDb(error);
    if (!produtos?.length) return { resultado: "nenhum produto encontrado" };
    const ids = produtos.map((x: any) => x.id);
    const [{ data: est, error: e1 }, { data: lotes, error: e2 }] = await Promise.all([
      db.from("erp_estoque").select("produto_id, quantidade, loja:erp_lojas(apelido, nome)").in("produto_id", ids),
      db.from("erp_lotes").select("produto_id, codigo, data_validade, quantidade").in("produto_id", ids).gt("quantidade", 0).order("data_validade").limit(50),
    ]);
    erroDb(e1); erroDb(e2);
    return {
      produtos: produtos.map((x: any) => ({
        nome: x.nome, sku: x.sku, codigo_barras: x.codigo_barras, preco_venda: x.preco_venda, estoque_minimo: x.estoque_minimo,
        estoque_por_loja: (est ?? []).filter((e: any) => e.produto_id === x.id)
          .map((e: any) => ({ loja: e.loja?.apelido || e.loja?.nome, quantidade: e.quantidade })),
        lotes: (lotes ?? []).filter((l: any) => l.produto_id === x.id).slice(0, 5)
          .map((l: any) => ({ lote: l.codigo, validade: l.data_validade, quantidade: l.quantidade })),
      })),
    };
  },

  async abaixo_do_minimo(db, _p, loja) {
    let q = db.from("erp_estoque").select("quantidade, loja_id, produto:erp_produtos!inner(nome, sku, estoque_minimo, ativo)")
      .eq("produto.ativo", true).limit(5000);
    if (loja) q = q.eq("loja_id", loja);
    const { data, error } = await q;
    erroDb(error);
    const baixos = (data ?? []).filter((e: any) => Number(e.produto?.estoque_minimo ?? 0) > 0 && Number(e.quantidade) < Number(e.produto.estoque_minimo))
      .sort((a: any, b: any) => (a.quantidade - a.produto.estoque_minimo) - (b.quantidade - b.produto.estoque_minimo));
    return { total: baixos.length, itens: baixos.slice(0, 25).map((e: any) => ({ produto: e.produto.nome, sku: e.produto.sku, tem: e.quantidade, minimo: e.produto.estoque_minimo })) };
  },

  async lotes_vencendo(db, p, loja) {
    const dias = Math.min(Math.max(Number(p.dias ?? 30) || 30, 1), 365);
    const limite = somaDias(hojeISO(), dias);
    let q = db.from("erp_lotes").select("codigo, data_validade, quantidade, produto:erp_produtos(nome, sku)")
      .gt("quantidade", 0).lte("data_validade", limite).order("data_validade").limit(40);
    if (loja) q = q.eq("loja_id", loja);
    const { data, error } = await q;
    erroDb(error);
    const hoje = hojeISO();
    return {
      ate: limite,
      vencidos: (data ?? []).filter((l: any) => l.data_validade < hoje).length,
      lotes: (data ?? []).map((l: any) => ({ produto: l.produto?.nome, lote: l.codigo, validade: l.data_validade, quantidade: l.quantidade, vencido: l.data_validade < hoje })),
    };
  },

  async contas(db, p, loja) {
    const tipo = p.tipo === "pagar" ? "pagar" : "receber";
    const situacao = ["vencidas", "a_vencer", "pagas"].includes(String(p.situacao)) ? String(p.situacao) : "vencidas";
    const hoje = hojeISO();
    let q = db.from("erp_contas").select("descricao, valor, valor_pago, data_vencimento, data_pagamento, status, parcela_numero, parcela_total, pessoa:erp_pessoas(nome_razao)")
      .eq("tipo", tipo).limit(2000);
    if (loja) q = q.eq("loja_id", loja);
    if (situacao === "pagas") {
      const de = dataOk(p.de, somaDias(hoje, -30)), ate = dataOk(p.ate, hoje);
      q = q.eq("status", "pago").gte("data_pagamento", de).lte("data_pagamento", ate).order("data_pagamento", { ascending: false });
    } else if (situacao === "vencidas") {
      q = q.in("status", ["pendente", "vencido"]).lt("data_vencimento", hoje).order("data_vencimento");
    } else {
      const ate = dataOk(p.ate, somaDias(hoje, 30));
      q = q.in("status", ["pendente", "vencido"]).gte("data_vencimento", hoje).lte("data_vencimento", ate).order("data_vencimento");
    }
    const { data, error } = await q;
    erroDb(error);
    const lista = data ?? [];
    const soma = lista.reduce((s: number, c: any) => s + Number(situacao === "pagas" ? c.valor_pago ?? c.valor : c.valor), 0);
    return {
      tipo, situacao, quantidade: lista.length, total: r2(soma),
      contas: lista.slice(0, 15).map((c: any) => ({
        descricao: c.descricao, pessoa: c.pessoa?.nome_razao ?? null, valor: c.valor,
        vencimento: c.data_vencimento, pagamento: c.data_pagamento,
        parcela: c.parcela_total ? `${c.parcela_numero}/${c.parcela_total}` : null,
      })),
    };
  },

  async notas_fiscais(db, p, loja) {
    const hoje = hojeISO();
    const de = dataOk(p.de, somaDias(hoje, -7)), ate = dataOk(p.ate, hoje);
    let q = db.from("erp_notas_fiscais").select("numero, serie, tipo, finalidade, status, valor_total, data_emissao, mensagem_retorno, consumidor_nome")
      .gte("data_emissao", inicioDia(de)).lte("data_emissao", fimDia(ate)).order("data_emissao", { ascending: false }).limit(1000);
    if (loja) q = q.eq("loja_id", loja);
    if (p.tipo) q = q.eq("tipo", String(p.tipo));
    if (p.status) q = q.eq("status", String(p.status));
    const { data, error } = await q;
    erroDb(error);
    const porStatus: Record<string, number> = {};
    for (const n of data ?? []) porStatus[n.status] = (porStatus[n.status] ?? 0) + 1;
    return {
      periodo: { de, ate }, quantidade: (data ?? []).length, por_status: porStatus,
      ultimas: (data ?? []).slice(0, 10).map((n: any) => ({
        numero: n.numero, tipo: n.tipo, devolucao: n.finalidade === 4, status: n.status, valor: n.valor_total,
        emissao: n.data_emissao, retorno_sefaz: n.status === "rejeitada" ? n.mensagem_retorno : undefined,
      })),
    };
  },

  async caixa(db, _p, loja) {
    let q = db.from("erp_caixa").select("numero_caixa, status, data_abertura, data_fechamento, valor_inicial, total_vendas, total_sangrias, total_entradas_extras, loja:erp_lojas(apelido, nome)")
      .order("data_abertura", { ascending: false }).limit(5);
    if (loja) q = q.eq("loja_id", loja);
    const { data, error } = await q;
    erroDb(error);
    return { caixas: (data ?? []).map((c: any) => ({ ...c, loja: c.loja?.apelido || c.loja?.nome })) };
  },
};
