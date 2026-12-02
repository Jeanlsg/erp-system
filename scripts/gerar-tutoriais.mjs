#!/usr/bin/env node
// ============================================================
// Gera as imagens e o conteúdo dos tutoriais a partir do sistema RODANDO.
//
// O conteúdo de src/content/tutoriais.json NÃO é escrito à mão: sai daqui.
// Editar o json na unha é perder o trabalho na próxima geração.
//
// USO:
//   ERP_URL=... ERP_EMAIL=... ERP_SENHA=... node scripts/gerar-tutoriais.mjs [rota ...]
//      · sem argumentos, regenera TODAS as rotas do json e as de PAGINAS_NOVAS
//      · com rotas, regenera só elas e PRESERVA as demais
//
// DADOS: roda contra produção sem gravar nada e sem mostrar dado real.
// scripts/tutoriais/mascara.mjs intercepta as respostas do banco no
// navegador e troca nomes, documentos, contatos e chaves por fictícios; a
// mesma interceptação barra qualquer escrita e liga, só na captura, as
// páginas desligadas. scripts/tutoriais/roteiros.mjs traz o "passo a
// passo" (texto curado + print de cada passo) das tarefas principais.
//
// O que faz em cada rota: abre a tela, fotografa como ela abre, clica em cada
// botão que abre modal e fotografa o modal, e lê da própria tela os campos e
// os controles. Nenhuma ação destrutiva é executada — botões cujo texto casa
// com PERIGOSO são descritos, nunca clicados.
//
// Uma versão anterior deste gerador viveu só no diretório temporário de uma
// sessão e se perdeu. Por isso ele mora no repositório agora.
// ============================================================

import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import { instalarMascara } from "./tutoriais/mascara.mjs";
import { ROTEIROS, limparDestaques } from "./tutoriais/roteiros.mjs";
import { gerarConhecimento } from "./tutoriais/conhecimento.mjs";

const URL = process.env.ERP_URL ?? "https://erp.lojaxlife.com.br";
const EMAIL = process.env.ERP_EMAIL;
const SENHA = process.env.ERP_SENHA;
const RAIZ = path.resolve(import.meta.dirname, "..");
/**
 * Conferência de vazamento (opcional, recomendada): arquivo FORA do repo com
 * um nome/e-mail/documento real por linha (tirado do banco na hora). Depois de
 * cada print, o texto da tela é varrido; achou, o print é apagado e o log
 * avisa "VAZAMENTO". Ex.: ERP_DADOS_REAIS=/tmp/reais.txt
 */
const REAIS_PATH = process.env.ERP_DADOS_REAIS;
let REAIS = [];
const vazamentos = [];
const JSON_PATH = path.join(RAIZ, "src/content/tutoriais.json");
const IMG_DIR = path.join(RAIZ, "public/tutorial");

if (!EMAIL || !SENHA) {
  console.error("Faltam ERP_EMAIL e ERP_SENHA no ambiente.");
  process.exit(1);
}

/** Botões que NÃO devem ser clicados: emitem, apagam, transmitem, cobram. */
const PERIGOSO =
  /excluir|apagar|remover|cancelar nota|inutiliz|emitir|transmit|enviar|finalizar|confirmar|salvar|baixa|fechar caixa|abrir caixa|atender|recusar|importar|gerar|sincroniz|buscar novas|receber|pagar|deletar|desativar|inativar|reset/i;

/** Rótulos que abrem modal e são seguros de fotografar. */
const ABRE_MODAL = /^(novo|nova|cadastrar|adicionar|incluir|criar|editar|ver|detalhes|configurações|validade|lotes|kit|classificação|movimentação|relatórios|catálogo|etiquetas|inventário|caixas em aberto|sangria|entrada extra|ler código)/i;

/** perm do menu → cargos que a veem (os mesmos padrões de Usuários e Permissões). */
const P = {
  venda: ["admin", "gerente", "caixa"],
  compra: ["admin", "gerente", "estoquista"],
  fiscal: ["admin", "gerente"],
  produto: ["admin", "gerente", "caixa", "estoquista"],
  cliente: ["admin", "gerente", "caixa"],
  financeiro: ["admin", "gerente"],
  config: ["admin", "gerente"],
  admin: ["admin"],
};

/**
 * Telas do menu que ainda não tinham tutorial (levantamento de 02/12/2026).
 * As desligadas nesta instalação também entram: o tutorial mostra a tela, e
 * a Central de Tutoriais avisa que ela está desligada.
 */
const PAGINAS_NOVAS = [
  { url: "/devolucao-fornecedor", sessao: "Fiscal", perfis: P.compra },
  { url: "/fiscal/relatorio-contadora", sessao: "Fiscal", perfis: P.fiscal },
  { url: "/gestao/painel-contador", sessao: "Fiscal", perfis: P.fiscal },
  { url: "/gestao/documentos-demonstrativos", sessao: "Fiscal", perfis: P.fiscal },
  { url: "/faturamento", sessao: "Fiscal", perfis: P.fiscal },
  { url: "/gestao/comissao-dinamica", sessao: "Cadastros e pessoas", perfis: P.admin },
  { url: "/exapp-pedidos", sessao: "Vendas e balcão", perfis: P.venda },
  { url: "/controle-comercial/pedido", sessao: "Vendas e balcão", perfis: P.venda },
  { url: "/controle-comercial/orcamento", sessao: "Vendas e balcão", perfis: P.venda },
  { url: "/controle-comercial/os", sessao: "Vendas e balcão", perfis: P.venda },
  { url: "/controle-comercial/consignacao", sessao: "Vendas e balcão", perfis: P.venda },
  { url: "/controle-comercial/locacao", sessao: "Vendas e balcão", perfis: P.venda },
  { url: "/tef-sitef", sessao: "Configurações", perfis: P.config },
  { url: "/gestao/transportadoras", sessao: "Cadastros e pessoas", perfis: P.compra },
  { url: "/gestao/servicos", sessao: "Cadastros e pessoas", perfis: P.produto },
  { url: "/gestao/agenda-telefonica", sessao: "Cadastros e pessoas", perfis: P.cliente },
  { url: "/gestao/documentos", sessao: "Cadastros e pessoas", perfis: P.cliente },
  { url: "/gestao/arquivos-pastas", sessao: "Cadastros e pessoas", perfis: P.cliente },
  { url: "/gestao/email-inteligente", sessao: "Venda Mais", perfis: P.cliente },
  { url: "/gestao/agenda-compromissos", sessao: "Início e usuários", perfis: P.cliente },
  { url: "/gestao/regioes-entrega", sessao: "Configurações", perfis: P.config },
  { url: "/gestao/ocorrencias", sessao: "Cadastros e pessoas", perfis: P.cliente },
  { url: "/gestao/avaliacoes", sessao: "Cadastros e pessoas", perfis: P.cliente },
  { url: "/gestao/parcelar-debitos", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/localizar-pessoas", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/negativar-devedores", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/encaminhar-protesto", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/recomendacoes", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/solicitacao-parceria", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/gerar-crediario", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/consulta-pessoa-fisica", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/consulta-pessoa-juridica", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/consulta-cheque", sessao: "Financeiro", perfis: P.financeiro },
  { url: "/gestao/dados-empresariais", sessao: "Configurações", perfis: P.config },
  { url: "/gestao/configuracoes-gerais", sessao: "Configurações", perfis: P.admin },
  { url: "/gestao/codigo-barras", sessao: "Estoque e compras", perfis: P.produto },
];

const slug = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "")
   .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/**
 * Descrições curadas de src/lib/ajuda-paginas.ts — é o mesmo texto do botão
 * "?" no cabeçalho. Lido do fonte por regex: são pares literais no arquivo,
 * e importar TypeScript aqui exigiria um passo de build só para isto.
 */
async function descricoesCuradas() {
  const src = await fs.readFile(path.join(RAIZ, "src/lib/ajuda-paginas.ts"), "utf8");
  const mapa = new Map();
  const re = /"([\w/.-]*)":\s*\{\s*titulo:\s*"([^"]+)",\s*descricao:\s*"([^"]+)"/g;
  for (const m of src.matchAll(re)) {
    mapa.set("/" + m[1], { titulo: m[2], descricao: m[3] });
  }
  return mapa;
}

async function main() {
  const tutoriais = JSON.parse(await fs.readFile(JSON_PATH, "utf8"));
  const curadas = await descricoesCuradas();
  console.log(`${curadas.size} descrições curadas lidas de ajuda-paginas.ts`);
  const alvos = process.argv.slice(2);
  const paraGerar = alvos.length
    ? tutoriais.filter((t) => alvos.includes(t.url))
    : tutoriais;

  // páginas do menu que ainda não têm tutorial entram sozinhas
  const novasPedidas = alvos.length ? alvos : PAGINAS_NOVAS.map((n) => n.url);
  const faltando = novasPedidas.filter((a) => !tutoriais.some((t) => t.url === a));
  if (faltando.length) {
    console.log(`rotas sem tutorial, serão criadas: ${faltando.join(", ")}`);
    for (const url of faltando) {
      const meta = PAGINAS_NOVAS.find((n) => n.url === url) ?? {};
      paraGerar.push({ url, titulo: url, novo: true, sessao: meta.sessao, perfis: meta.perfis });
    }
  }

  if (REAIS_PATH) {
    REAIS = (await fs.readFile(REAIS_PATH, "utf8")).split("\n").map((l) => l.trim().toLowerCase()).filter((l) => l.length >= 4);
    console.log(`conferência de vazamento ligada (${REAIS.length} termos reais)`);
  }
  console.log(`gerando ${paraGerar.length} de ${tutoriais.length} tutoriais\n`);

  const nav = await chromium.launch({ args: ["--lang=pt-BR"] });
  const page = await novaPagina(nav);
  console.log("autenticado\n");

  const novos = [];
  for (const t of paraGerar) {
    console.log(`▸ ${t.url}`);
    try {
      novos.push(await gerarUm(page, t, curadas));
    } catch (e) {
      console.log(`  ! falhou: ${e.message.split("\n")[0]} — mantendo o tutorial anterior`);
      if (!t.novo) novos.push(t);
    }
  }

  // passo a passo: cada roteiro roda numa sessão nova, para o cache do
  // sistema (persistido no navegador) não misturar dados de exemplo e reais
  const rotasGeradas = new Set(novos.map((n) => n.url));
  for (const r of ROTEIROS.filter((r) => rotasGeradas.has(r.url))) {
    console.log(`▸ passo a passo: ${r.titulo}`);
    try {
      const passos = await gerarRoteiro(nav, r);
      const t = novos.find((n) => n.url === r.url);
      t.roteiros = [...(t.roteiros ?? []).filter((x) => x.titulo !== r.titulo), { titulo: r.titulo, passos }];
    } catch (e) {
      console.log(`  ! roteiro falhou: ${e.message.split("\n")[0]}`);
      const antigo = tutoriais.find((x) => x.url === r.url)?.roteiros?.find((x) => x.titulo === r.titulo);
      const t = novos.find((n) => n.url === r.url);
      if (antigo && t) t.roteiros = [...(t.roteiros ?? []), antigo];
    }
  }

  await nav.close();

  // mescla: o que foi gerado substitui, o resto fica como estava
  const porUrl = new Map(tutoriais.map((t) => [t.url, t]));
  for (const n of novos) porUrl.set(n.url, n);
  const final = [...porUrl.values()].sort((a, b) => a.url.localeCompare(b.url));

  await fs.writeFile(JSON_PATH, JSON.stringify(final, null, 1) + "\n");
  console.log(`\n${JSON_PATH} atualizado — ${final.length} tutoriais`);
  if (REAIS.length) console.log(vazamentos.length ? `\n!!! ${vazamentos.length} print(s) com dado real foram apagados: ${vazamentos.map((v) => v.arq).join(", ")}` : "\nconferência de vazamento: nenhum dado real nos prints");
  const k = await gerarConhecimento();
  console.log(`${k.destino} atualizado — ${k.itens} itens para o assistente de IA`);
}

async function gerarUm(page, t, curadas) {
  const base = slug(t.url === "/" ? "inicio" : t.url);
  await page.goto(`${URL}${t.url}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3200);

  // Só o conteúdo da página: sem isto, os grupos do menu lateral
  // ("Vendas e Pedidos10", "Gestão27") entravam como controles da tela.
  const conteudo = page.locator("main");

  const imagens = [];
  const arqInicial = `${base}-inicial.jpeg`;
  await fotografar(page, arqInicial);
  imagens.push({ arquivo: arqInicial, legenda: "A tela como ela abre" });
  console.log(`  ✓ ${arqInicial}`);

  const tituloTela = (await page.locator("h1").first().textContent().catch(() => null))?.trim();
  const subtitulo =
    (await page.locator("h1").first().locator("xpath=following::p[1]").textContent().catch(() => null))?.trim() || "";

  // O objetivo é a descrição curada (a mesma do botão "?"), não o subtítulo da
  // tela — que muitas vezes é só um contador ("3 cliente(s) cadastrado(s)") e
  // envelheceria a cada geração.
  const curada = curadas.get(t.url);
  const titulo = curada?.titulo || tituloTela || t.titulo;
  const objetivo = curada?.descricao || t.objetivo || subtitulo;

  // campos visíveis
  const campos = [...new Set(
    (await conteudo.locator("label").allTextContents())
      .map((s) => s.replace(/\s+/g, " ").trim())
      .filter((s) => s && s.length < 48),
  )].slice(0, 24);

  // Controles: botões com texto E os que só têm ícone, cujo rótulo vive no
  // title/aria-label. Sem o segundo caso, ações de linha como Editar e
  // Inativar sumiam do tutorial — justamente as que o usuário mais erra.
  const rotulos = [...new Set(
    (await conteudo.getByRole("button").evaluateAll((els) =>
      els.map((e) => (e.textContent || "").replace(/\s+/g, " ").trim()
        || e.getAttribute("title") || e.getAttribute("aria-label") || ""),
    )).filter(Boolean),
  )];

  const controles = [];
  for (const nome of rotulos.slice(0, 28)) {
    const perigoso = PERIGOSO.test(nome);
    let faz = perigoso
      ? "Ação com efeito real — o sistema pede confirmação antes"
      : "Abre a tela ou a seção correspondente";

    if (!perigoso && ABRE_MODAL.test(nome)) {
      const r = await fotografarModal(page, conteudo, nome, base, imagens);
      if (r) faz = r;
      await page.goto(`${URL}${t.url}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1600);
    }
    controles.push({ nome, tipo: "botão", faz, cuidado: perigoso });
  }

  return {
    url: t.url,
    titulo,
    sessao: t.sessao || "Outras telas",
    grupo: t.grupo ?? "",
    objetivo,
    apoio: subtitulo || t.apoio || "",
    perfis: t.perfis ?? ["admin"],
    campos,
    controles,
    imagens,
    ...(t.roteiros ? { roteiros: t.roteiros } : {}),
  };
}

/** Tira o print e confere se algum dado real apareceu no texto da tela. */
async function fotografar(page, arq) {
  const destino = path.join(IMG_DIR, arq);
  await page.screenshot({ path: destino, type: "jpeg", quality: 82 });
  if (!REAIS.length) return;
  const texto = (await page.evaluate(() => document.body.innerText + " " +
    [...document.querySelectorAll("input, textarea")].map((e) => e.value).join(" "))).toLowerCase();
  const achados = REAIS.filter((r) => {
    const i = texto.indexOf(r);
    if (i < 0) return false;
    const antes = texto[i - 1] ?? " ", depois = texto[i + r.length] ?? " ";
    return !/[\p{L}\d]/u.test(antes) && !/[\p{L}\d]/u.test(depois);
  });
  if (achados.length) {
    vazamentos.push({ arq, achados: achados.length });
    await fs.rm(destino, { force: true });
    console.log(`  ! VAZAMENTO em ${arq}: ${achados.length} termo(s) real(is) na tela — print apagado`);
  }
}

/** Navegador logado, com a máscara de dados ligada. */
async function novaPagina(nav, exemplos = () => ({})) {
  const ctx = await nav.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2,
    locale: "pt-BR", timezoneId: "America/Recife",
  });
  const page = await ctx.newPage();
  await instalarMascara(page, exemplos);
  await page.goto(`${URL}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", EMAIL);
  await page.fill("#senha", SENHA);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  return page;
}

/** Executa um roteiro e fotografa cada passo. */
async function gerarRoteiro(nav, r) {
  const page = await novaPagina(nav, () => r.exemplos ?? {});
  try {
    await page.goto(`${URL}${r.url}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(3000);
    const base = `${slug(r.url)}-passo-${slug(r.titulo).slice(0, 30)}`;
    const passos = [];
    for (const [i, p] of r.passos.entries()) {
      await p.acao(page);
      await page.waitForTimeout(700);
      const arq = `${base}-${String(i + 1).padStart(2, "0")}.jpeg`;
      await fotografar(page, arq);
      await limparDestaques(page);
      passos.push({ titulo: p.titulo, texto: p.texto, imagem: arq, cuidado: !!p.cuidado });
      console.log(`  ✓ ${arq}`);
    }
    return passos;
  } finally {
    await page.context().close();
  }
}

/** Clica no botão, fotografa o modal e descreve o que ele pede. */
async function fotografarModal(page, conteudo, nome, base, imagens) {
  try {
    await conteudo.getByRole("button", { name: nome, exact: true }).first().click({ timeout: 4000 });
    await page.waitForTimeout(1500);
    const modal = page.locator('[role="dialog"]');
    if (!(await modal.count())) return null;

    const arq = `${base}-modal-${slug(nome)}.jpeg`;
    await fotografar(page, arq);
    imagens.push({ arquivo: arq, legenda: `O que aparece ao clicar em "${nome}"` });
    console.log(`  ✓ ${arq}`);

    const tituloModal = (await modal.locator("h2, h3").first().textContent().catch(() => null))?.trim();
    const pedidos = [...new Set(
      (await modal.locator("label").allTextContents())
        .map((s) => s.replace(/\s+/g, " ").trim())
        .filter((s) => s && s.length < 44),
    )].slice(0, 8);

    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    return pedidos.length
      ? `Abre ${tituloModal || nome}, pedindo: ${pedidos.join(", ")}`
      : `Abre ${tituloModal || nome}`;
  } catch {
    return null;
  }
}

await main();
