// ============================================================
// erp-assistente — o balão de chat do ERP fala com o agente do n8n.
//
//   ERP (usuário logado) → esta edge → n8n (agente GPT-6 Luna, canal API)
//                                       ↳ ferramentas → erp-assistente-consulta
//
// O navegador não chama o n8n direto: o canal API do agente só aceita
// chamada de servidor, e a chave dele não pode ir para o bundle.
//
// O agente não recebe o token do usuário. Recebe o id de uma SESSÃO de
// 30 minutos (erp_assistente_sessoes); com ela, erp-assistente-consulta
// assina um JWT curto do próprio usuário e a RLS decide o que ele vê.
//
// Body: { mensagem: string, conversa_id?: string, rota?: string, loja_id?: string }
// Resposta: { resposta: string, conversa_id: string }
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { clienteAdmin, corsHeaders, jsonResponse } from "../_shared/erp-admin.ts";

const LIMITE_POR_10_MIN = 30;
const MAX_CARACTERES = 2000;
const PAPEL: Record<string, string> = {
  admin: "administrador", gerente: "gerente", caixa: "operador de caixa",
  vendedor: "vendedor", estoquista: "estoquista",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ erro: "use POST" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return jsonResponse({ erro: "faça login" }, 401);

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const doUsuario = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: quem, error: errAuth } = await doUsuario.auth.getUser();
  if (errAuth || !quem?.user) return jsonResponse({ erro: "sessão expirada, entre de novo" }, 401);

  let body: { mensagem?: string; conversa_id?: string; rota?: string; loja_id?: string };
  try { body = await req.json(); } catch { return jsonResponse({ erro: "corpo inválido" }, 400); }
  const mensagem = String(body.mensagem ?? "").trim();
  if (!mensagem) return jsonResponse({ erro: "escreva a pergunta" }, 422);
  if (mensagem.length > MAX_CARACTERES) return jsonResponse({ erro: `pergunta longa demais (máx. ${MAX_CARACTERES} caracteres)` }, 422);

  const admin = clienteAdmin();
  const { data: usuario } = await admin.from("erp_usuarios")
    .select("id, nome, role, papeis, ativo, bloqueado, loja_default_id")
    .eq("id", quem.user.id).maybeSingle();
  if (!usuario || !usuario.ativo || usuario.bloqueado) return jsonResponse({ erro: "usuário sem acesso ao ERP" }, 403);

  // limite de uso: protege a conta da OpenAI de um laço ou de abuso
  const desde = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count } = await admin.from("erp_assistente_mensagens")
    .select("id", { count: "exact", head: true })
    .eq("usuario_id", usuario.id).gte("criado_em", desde);
  if ((count ?? 0) >= LIMITE_POR_10_MIN) {
    return jsonResponse({ erro: "muitas perguntas seguidas — espere alguns minutos" }, 429);
  }

  const [{ data: n8nUrl }, { data: chave }] = await Promise.all([
    admin.rpc("assistente_segredo", { p_nome: "assistente_n8n_url" }),
    admin.rpc("assistente_segredo", { p_nome: "assistente_chave" }),
  ]);
  if (!n8nUrl || !chave) return jsonResponse({ erro: "assistente ainda não configurado" }, 503);

  const lojaId = body.loja_id || usuario.loja_default_id || null;
  const { data: sessao, error: errSessao } = await admin.from("erp_assistente_sessoes")
    .insert({ usuario_id: usuario.id, loja_id: lojaId, rota: body.rota ?? null })
    .select("id").single();
  if (errSessao) return jsonResponse({ erro: "não foi possível abrir a sessão do assistente" }, 500);

  // limpeza oportunista das sessões vencidas
  admin.from("erp_assistente_sessoes").delete().lt("expira_em", new Date().toISOString()).then(() => {});

  const { data: loja } = lojaId
    ? await admin.from("erp_lojas").select("nome, apelido").eq("id", lojaId).maybeSingle()
    : { data: null };

  const agora = new Date().toLocaleString("pt-BR", { timeZone: "America/Recife" });
  const contexto = [
    "[contexto do sistema — não mostre ao usuário]",
    `sessao: ${sessao.id}`,
    `usuario: ${usuario.nome} (${PAPEL[usuario.role] ?? usuario.role})`,
    `loja escolhida: ${loja?.apelido || loja?.nome || "nenhuma"}${lojaId ? ` (id ${lojaId})` : ""}`,
    `tela aberta: ${body.rota || "desconhecida"}`,
    `agora: ${agora} (horário de Pernambuco/Bahia)`,
    "[fim do contexto]",
  ].join("\n");

  const conversaId = String(body.conversa_id || crypto.randomUUID()).slice(0, 80);
  let resposta = "";
  let erro: string | null = null;
  try {
    const r = await fetch(String(n8nUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Assistente-Chave": String(chave) },
      body: JSON.stringify({ message: `${contexto}\n\n${mensagem}`, conversationId: conversaId }),
      signal: AbortSignal.timeout(90_000),
    });
    const texto = await r.text();
    if (!r.ok) throw new Error(`n8n respondeu ${r.status}: ${texto.slice(0, 300)}`);
    resposta = extrairResposta(texto);
    if (!resposta) throw new Error(`resposta vazia do n8n: ${texto.slice(0, 300)}`);
  } catch (e) {
    erro = e instanceof Error ? e.message : String(e);
  }

  await admin.from("erp_assistente_mensagens").insert({
    usuario_id: usuario.id, conversa_id: conversaId, rota: body.rota ?? null,
    pergunta: mensagem, resposta: resposta || null, erro,
  });

  if (erro) {
    console.error("erp-assistente:", erro);
    return jsonResponse({ erro: "o assistente não respondeu agora — tente de novo em instantes" }, 502);
  }
  return jsonResponse({ resposta, conversa_id: conversaId }, 200);
});

/** O canal API do n8n devolve JSON; o texto vem em um destes campos. */
function extrairResposta(texto: string): string {
  try {
    const j = JSON.parse(texto);
    const v = j.reply ?? j.response ?? j.output ?? j.text ?? j.message ?? j.content ?? j.data?.reply ?? j.data?.output;
    if (typeof v === "string") return v.trim();
    if (Array.isArray(j.messages)) {
      return j.messages.filter((m: any) => m.role !== "user").map((m: any) => m.text ?? m.content ?? "").join("\n").trim();
    }
    return "";
  } catch {
    return texto.trim();
  }
}
