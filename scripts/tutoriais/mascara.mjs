// ============================================================
// Dados fictícios para os prints dos tutoriais — sem gravar nada no banco.
//
// O ERP só tem produção (não há staging) e produção tem clientes reais.
// Em vez de semear dados de demonstração no banco, o navegador do gerador
// intercepta as respostas do Supabase (PostgREST) e:
//
//   1. MASCARA: troca nome, CPF/CNPJ, e-mail, telefone, endereço e chave de
//      acesso de qualquer pessoa por valores fictícios ("Cliente Exemplo 3",
//      111.111.111-11…), também dentro de textos livres (observações);
//   2. INJETA EXEMPLOS: num roteiro, tabelas inteiras podem ser trocadas por
//      linhas de exemplo (ex.: uma NF-e autorizada para mostrar o botão
//      "Emitir devolução", que em produção ainda não existe);
//   3. LIGA AS PÁGINAS: a tabela de páginas do sistema volta com todas
//      ativas, para fotografar também as telas desligadas nesta instalação.
//
// Nada disso sai do navegador do gerador: o sistema e o banco não mudam.
// ============================================================

const CHAVES_PESSOA = /^(nome|nome_razao|nome_fantasia|razao_social|apelido|contato|responsavel)$/i;
const CHAVES_NOME_DE_PESSOA = /(cliente|consumidor|destinatario|fornecedor|pessoa|usuario|operador|vendedor|funcionario|transportadora|emitente|responsavel|contato|titular|motorista|devedor|credor|favorecido|solicitante)_?nome|nome_(cliente|consumidor|destinatario|fornecedor|pessoa|usuario|operador|vendedor|funcionario|titular|favorecido)/i;
const CHAVES_DOC = /(cpf|cnpj|documento|rg|ie|inscricao_estadual)/i;
const CHAVES_EMAIL = /e-?mail/i;
const CHAVES_FONE = /(telefone|celular|whatsapp|fone)/i;
const CHAVES_CHAVE = /^(chave|chave_acesso|chave_referenciada|chave_nfe|chave_nota_origem)$/i;
const CHAVES_ENDERECO = /^(endereco|endereco_entrega|logradouro|rua|complemento|bairro)$/i;

/** Tabelas cujas linhas SÃO pessoas: o campo "nome" é nome de gente. */
const TABELAS_PESSOA = /pessoa|usuario|funcionario|cliente|fornecedor|transportador|contato|vendedor|dependente|aniversariant|devedor|profiles/i;
/** Linha que tem nome E um dado de contato/documento é de gente, venha de onde vier (view, RPC). */
const SINAIS_PESSOA = /^(cpf_cnpj|cpf|cnpj|email|telefone|celular|whatsapp|tipo_pessoa|data_nascimento|nascimento)$/i;
/** Objetos aninhados que são pessoas (select com join). */
const RELACOES_PESSOA = /^(cliente|consumidor|fornecedor|transportadora|pessoa|usuario|operador|vendedor|funcionario|responsavel|destinatario|criado_por|autor|titular)$/i;

const ROTULO = {
  cliente: "Cliente Exemplo", consumidor: "Cliente Exemplo", destinatario: "Cliente Exemplo",
  fornecedor: "Fornecedor Exemplo", transportadora: "Transportadora Exemplo",
  usuario: "Usuário Exemplo", operador: "Operador Exemplo", vendedor: "Vendedor Exemplo",
  funcionario: "Funcionário Exemplo",
};

function rotuloPara(contexto) {
  for (const [k, v] of Object.entries(ROTULO)) if (contexto.includes(k)) return v;
  return "Pessoa Exemplo";
}

/** Número estável por valor real: o mesmo cliente vira sempre o mesmo "Exemplo N". */
const apelidos = new Map();
function numeroPara(valor) {
  if (!apelidos.has(valor)) apelidos.set(valor, apelidos.size + 1);
  return apelidos.get(valor);
}

function docFicticio(v) {
  const d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 14) return /\D/.test(String(v)) ? "11.111.111/0001-11" : "11111111000111";
  if (d.length === 11) return /\D/.test(String(v)) ? "111.111.111-11" : "11111111111";
  return d.length ? "1".repeat(d.length) : v;
}
const chaveFicticia = (n = 1) => ("2611" + "11111111000111" + "55001" + String(n).padStart(9, "0") + "1" + "1".repeat(9)).slice(0, 44);

/** Troca padrões de dados pessoais dentro de texto livre. */
export function limparTexto(s) {
  return s
    .replace(/\b\d{44}\b/g, () => chaveFicticia())
    .replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, "11.111.111/0001-11")
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "111.111.111-11")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "exemplo@exemplo.com.br")
    .replace(/\(?\b\d{2}\)?\s?9?\d{4}-?\d{4}\b/g, "(87) 99999-0000");
}

function mascarar(valor, chave = "", contexto = "", tabelaPessoa = false) {
  if (Array.isArray(valor)) return valor.map((v) => mascarar(v, chave, contexto, tabelaPessoa));
  if (valor && typeof valor === "object") {
    const chaves = Object.keys(valor);
    const pareceLoja = chaves.includes("matriz") || chaves.includes("inscricao_estadual") && chaves.includes("apelido");
    const pareceGente = !pareceLoja && chaves.some((k) => CHAVES_PESSOA.test(k)) && chaves.some((k) => SINAIS_PESSOA.test(k));
    const ehPessoa = (tabelaPessoa && !pareceLoja) || pareceGente || RELACOES_PESSOA.test(chave);
    const ctx = RELACOES_PESSOA.test(chave) ? chave.toLowerCase() : contexto;
    const out = {};
    for (const [k, v] of Object.entries(valor)) {
      if (CHAVES_ENDERECO.test(k) && v && typeof v === "object") {
        out[k] = { ...v, logradouro: "Rua Exemplo", numero: "100", complemento: "", bairro: "Centro" };
        continue;
      }
      out[k] = mascarar(v, k, ctx, ehPessoa && !RELACOES_PESSOA.test(k) && !Array.isArray(v));
      if (ehPessoa && CHAVES_PESSOA.test(k) && typeof v === "string" && v.trim()) {
        out[k] = `${rotuloPara(ctx)} ${numeroPara(v)}`;
      }
    }
    return out;
  }
  if (typeof valor !== "string" || !valor) return valor;
  if (CHAVES_NOME_DE_PESSOA.test(chave)) return `${rotuloPara(chave.toLowerCase())} ${numeroPara(valor)}`;
  if (CHAVES_DOC.test(chave) && /\d{5}/.test(valor)) return docFicticio(valor);
  if (CHAVES_EMAIL.test(chave)) return "exemplo@exemplo.com.br";
  if (CHAVES_FONE.test(chave) && /\d{4}/.test(valor)) return "(87) 99999-0000";
  if (CHAVES_CHAVE.test(chave) && /\d{40}/.test(valor)) return chaveFicticia();
  if (CHAVES_ENDERECO.test(chave)) return "Rua Exemplo, 100";
  return limparTexto(valor);
}

/** Aplica os filtros "eq" do PostgREST às linhas de exemplo (o resto é ignorado). */
function filtrar(linhas, url) {
  const params = new URL(url).searchParams;
  let out = linhas;
  for (const [col, cond] of params) {
    // loja_id fica de fora: os exemplos valem para a loja que estiver escolhida
    if (["select", "order", "limit", "offset", "or", "and", "loja_id"].includes(col) || col.includes(".")) continue;
    const m = /^eq\.(.*)$/.exec(cond);
    if (!m) continue;
    out = out.filter((l) => !(col in l) || String(l[col]) === m[1]);
  }
  return out;
}

/**
 * Liga a interceptação numa página do Playwright.
 * `exemplos()` devolve o mapa tabela → linhas do roteiro em curso (ou {}).
 */
export async function instalarMascara(page, exemplos = () => ({})) {
  await page.route(/\/rest\/v1\//, async (route) => {
    const req = route.request();
    const url = req.url();
    const tabela = decodeURIComponent(new URL(url).pathname.split("/rest/v1/")[1] ?? "");
    const fixtures = exemplos();

    // tabela substituída por exemplos: responde sem ir ao banco
    if (req.method() === "GET" && tabela in fixtures) {
      const linhas = filtrar(fixtures[tabela], url);
      const umSo = /vnd\.pgrst\.object/.test(req.headers()["accept"] ?? "");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "content-range": `0-${Math.max(linhas.length - 1, 0)}/${linhas.length}`, "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" },
        body: JSON.stringify(umSo ? (linhas[0] ?? null) : linhas),
      });
    }

    // o gerador nunca grava: qualquer escrita é barrada aqui também
    // (RPC passa só se o nome é de leitura: registrar_devolucao_pdv e afins, não)
    const rpcQueGrava = tabela.startsWith("rpc/") &&
      /registrar|criar|confirm|exclu|atualiz|emitir|baix|cancel|inser|salv|grav|abrir|fechar|reabr|estorn|aplic|marc|definir|set_|upsert|delet|insert|update|limpar|apagar|enviar|import|gerar|lancar|pagar|receber|transfer|ajust|vincul|desativ|ativar/i.test(tabela);
    if (rpcQueGrava || (!["GET", "HEAD", "OPTIONS"].includes(req.method()) && !tabela.startsWith("rpc/"))) {
      return route.fulfill({ status: 403, contentType: "application/json", body: '{"message":"gerador de tutoriais: escrita bloqueada"}' });
    }

    const resp = await route.fetch();
    const tipo = resp.headers()["content-type"] ?? "";
    if (!tipo.includes("json")) return route.fulfill({ response: resp });
    let corpo;
    try { corpo = await resp.json(); } catch { return route.fulfill({ response: resp }); }

    if (/erp_feature_flags/.test(tabela) && Array.isArray(corpo)) {
      corpo = corpo.map((f) => ({ ...f, ativo: true }));
    } else {
      const ctx = /usuario/.test(tabela) ? "usuario" : /funcionario/.test(tabela) ? "funcionario" : /transportador/.test(tabela) ? "transportadora" : "";
      corpo = mascarar(corpo, "", ctx, TABELAS_PESSOA.test(tabela));
    }
    return route.fulfill({ response: resp, body: JSON.stringify(corpo) });
  });

  // edge functions só são chamadas por clique em ação real — o gerador não
  // clica nelas, mas, se algo escapar, não sai daqui
  await page.route(/\/functions\/v1\//, (route) =>
    route.fulfill({ status: 403, contentType: "application/json", body: '{"erro":"gerador de tutoriais: função bloqueada"}' }));
}
