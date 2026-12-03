// ============================================================
// Roteiros "passo a passo" dos tutoriais — o texto é escrito aqui, à mão;
// as imagens saem do sistema rodando (gerar-tutoriais.mjs).
//
// Cada roteiro se prende a uma tela (url) e vira o campo `passos` do
// tutorial dela. Cada passo executa uma ação na tela e fotografa o
// resultado. Regra: NENHUM passo clica no botão que grava ou transmite
// (Registrar, Confirmar, Gerar, Emitir NF-e…). Esse botão é DESTACADO no
// print e o texto diz o que acontece ao clicar. A mascara.mjs barra
// qualquer escrita que escape mesmo assim.
//
// `exemplos` troca tabelas inteiras por linhas fictícias durante o roteiro:
// produção não tem, por exemplo, NF-e autorizada para mostrar o botão
// "Emitir NF-e" da devolução.
// ============================================================

const dias = (n) => new Date(Date.now() - n * 864e5).toISOString();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const chave = (n) => ("26" + "2611" + "11111111000111" + "55" + "001" + String(n).padStart(9, "0") + "1" + "1".repeat(8) + "1").slice(0, 44);

// ---------- dados de exemplo ----------
const CLIENTE = { id: id(9001), nome_razao: "Cliente Exemplo 1", cpf_cnpj: "111.111.111-11", email: "exemplo@exemplo.com.br",
  endereco: { logradouro: "Rua Exemplo", numero: "100", bairro: "Centro", cidade: "Petrolina", uf: "PE", cep: "56300-000" } };

const VENDA = { id: id(1042), numero_pedido: 1042, total: 379.7, subtotal: 379.7, desconto: 0, status: "finalizada",
  data_venda: dias(2), created_at: dias(2), cliente_id: CLIENTE.id, cliente: CLIENTE, itens: [], pagamentos: [] };
const VENDA_ANTIGA = { ...VENDA, id: id(1031), numero_pedido: 1031, total: 129.9, subtotal: 129.9, data_venda: dias(6), created_at: dias(6) };

const ITENS_VENDA = [
  { id: id(1), venda_id: VENDA.id, produto_id: id(501), kit_id: null, nome: "Creatina Monohidratada 300g", quantidade: 2, preco_unitario: 89.9, subtotal: 179.8 },
  { id: id(2), venda_id: VENDA.id, produto_id: id(502), kit_id: null, nome: "Whey Protein Concentrado 900g", quantidade: 1, preco_unitario: 199.9, subtotal: 199.9 },
];

// devolução parcial de venda com cupom NFC-e, ainda sem a NF-e de devolução
const DEVOLUCAO_REGISTRADA = { id: id(7001), venda_id: VENDA_ANTIGA.id, created_at: dias(1), motivo: "Creatina vencida na prateleira",
  valor_devolvido: 89.9, total_da_venda: false, nota_fiscal_id: null, nota: null,
  venda: { id: VENDA_ANTIGA.id, numero_pedido: 1031, cliente: { nome_razao: "Cliente Exemplo 2" },
    notas: [{ id: id(2290), tipo: "nfce", numero: 2290, serie: 1, status: "autorizada", finalidade: 1 }] },
  itens: [{ id: id(7101), nome: "Creatina Monohidratada 300g", quantidade: 1, retornou_estoque: false }] };
// devolução total que já tem a NF-e de devolução
const DEVOLUCAO_COM_NOTA = { id: id(7002), venda_id: id(1020), created_at: dias(5), motivo: "Pote amassado na entrega",
  valor_devolvido: 129.9, total_da_venda: true, nota_fiscal_id: id(152),
  nota: { id: id(152), numero: 152, serie: 1, status: "autorizada", chave_acesso: chave(152) },
  venda: { id: id(1020), numero_pedido: 1020, cliente: { nome_razao: "Cliente Exemplo 3" },
    notas: [{ id: id(140), tipo: "nfe", numero: 140, serie: 1, status: "autorizada", finalidade: 1 }] },
  itens: [{ id: id(7102), nome: "Pré-treino Exemplo 300g", quantidade: 1, retornou_estoque: true }] };

const NOTA_BASE = { serie: 1, ambiente: "producao", tipo_emissao: 1, modelo: 55, certificado_id: id(1),
  consumidor_nome: CLIENTE.nome_razao, consumidor_cpf_cnpj: CLIENTE.cpf_cnpj, consumidor_email: CLIENTE.email,
  cstat: "100", mensagem_retorno: "Autorizado o uso da NF-e", xml_path: "exemplo.xml" };
const NFE_VENDA = { ...NOTA_BASE, id: id(158), numero: 158, tipo: "nfe", finalidade: 1, status: "autorizada",
  data_emissao: dias(2), valor_total: 379.7, protocolo: "126260000123456", chave_acesso: chave(158), venda_id: VENDA.id,
  natureza_operacao: "VENDA DE MERCADORIA" };
const NFE_DEVOLUCAO = { ...NOTA_BASE, id: id(152), numero: 152, tipo: "nfe", finalidade: 4, status: "autorizada",
  data_emissao: dias(5), valor_total: 129.9, protocolo: "126260000123401", chave_acesso: chave(152), venda_id: null,
  nota_referenciada_id: id(140), natureza_operacao: "DEVOLUCAO DE VENDA" };
const NFCE = { ...NOTA_BASE, id: id(2301), numero: 2301, modelo: 65, tipo: "nfce", finalidade: 1, status: "autorizada",
  data_emissao: dias(1), valor_total: 64.9, protocolo: "126260000123499", chave_acesso: chave(2301), venda_id: id(1050),
  consumidor_nome: null, consumidor_cpf_cnpj: null, consumidor_email: null };

const FORNECEDOR = { id: id(8001), nome_razao: "Distribuidora Exemplo Ltda", cpf_cnpj: "11.111.111/0001-11", eh_fornecedor: true,
  ativo: true, uf: "PE", telefone: "(87) 99999-0000", email: "exemplo@exemplo.com.br", inscricao_estadual: "111111111",
  codigo_municipio_ibge: "2611101",
  endereco: { logradouro: "Rua Exemplo", numero: "100", bairro: "Distrito Industrial", cidade: "Petrolina", uf: "PE", cep: "56300-000", codigo_municipio: "2611101" } };

const NOTA_ENTRADA = { id: id(6001), numero: 48213, serie: 1, fornecedor_id: FORNECEDOR.id, chave_acesso: chave(48213),
  valor_total: 2398.8, data_emissao: dias(20), data_entrada: dias(19), status: "lancada",
  itens: [
    { id: id(6101), numero_item: 1, produto_id: id(501), nome: "Creatina Monohidratada 300g", codigo_ean: "7890000000017", ncm: "21069030", unidade: "UN", quantidade: 12, valor_unitario: 54.9, valor_total: 658.8, icms_origem: "0", icms_csosn: "102" },
    { id: id(6102), numero_item: 2, produto_id: id(502), nome: "Whey Protein Concentrado 900g", codigo_ean: "7890000000024", ncm: "21061000", unidade: "UN", quantidade: 12, valor_unitario: 145, valor_total: 1740, icms_origem: "0", icms_csosn: "102" },
  ] };

const devFornecedor = (n, status, valor, notaStatus, extra = {}) => ({
  id: id(5000 + n), status, created_at: dias(n), loja_id: id(1), fornecedor_id: FORNECEDOR.id, valor_total: valor,
  natureza_operacao: "DEVOLUCAO DE COMPRA PARA COMERCIALIZACAO", motivo: "Lote com validade curta", finalidade: 4,
  fornecedor: { nome_razao: FORNECEDOR.nome_razao, cpf_cnpj: FORNECEDOR.cpf_cnpj, uf: "PE", email: FORNECEDOR.email },
  itens: [{ id: id(5100 + n), nome: "Creatina Monohidratada 300g", quantidade: 2, valor_unitario: 54.9, valor_total: 109.8, cfop: "5202" }],
  nota: notaStatus ? { id: id(5200 + n), numero: 160 + n, serie: 1, status: notaStatus, ambiente: "producao", chave_acesso: chave(160 + n),
    data_emissao: dias(n), cstat: "100", mensagem_retorno: "Autorizado o uso da NF-e", danfe_path: "exemplo.pdf" } : null,
  ...extra,
});

// ---------- ações de apoio ----------
/** Contorna o elemento de vermelho para o print mostrar onde clicar. */
export async function destacar(loc) {
  await loc.first().scrollIntoViewIfNeeded().catch(() => {});
  await loc.first().evaluate((el) => {
    el.dataset.tutorialDestaque = "1";
    el.style.outline = "3px solid #e11d48";
    el.style.outlineOffset = "3px";
    el.style.borderRadius = el.style.borderRadius || "6px";
  });
}
export async function limparDestaques(page) {
  await page.evaluate(() => document.querySelectorAll("[data-tutorial-destaque]").forEach((el) => {
    el.style.outline = ""; el.style.outlineOffset = ""; delete el.dataset.tutorialDestaque;
  }));
}

// ---------- roteiros ----------
export const ROTEIROS = [
  {
    url: "/devolucoes",
    titulo: "Registrar a devolução de um cliente e emitir a NF-e de devolução",
    exemplos: {
      erp_vendas: [VENDA, VENDA_ANTIGA],
      erp_venda_itens: ITENS_VENDA,
      erp_devolucao_itens: [],
      erp_devolucoes: [DEVOLUCAO_REGISTRADA, DEVOLUCAO_COM_NOTA],
    },
    passos: [
      {
        titulo: "Abra Devoluções",
        texto: "No menu, entre em Vendas › Devoluções. Em cima fica o quadro para registrar; embaixo, as devoluções já feitas.",
        acao: async () => {},
      },
      {
        titulo: "Procure a venda",
        texto: "No campo Venda, digite o número do pedido, o valor ou o nome do cliente. Só aparecem vendas finalizadas.",
        acao: async (page) => {
          const campo = page.getByPlaceholder("Buscar por número, valor ou cliente…");
          await campo.click();
          await campo.fill("1042");
          await page.waitForTimeout(600);
          await destacar(campo);
        },
      },
      {
        titulo: "Escolha a venda e veja os itens",
        texto: "Ao escolher a venda, aparecem os itens com o quanto foi vendido e o quanto já voltou. Dá para devolver só parte: um item, ou menos unidades do que foram vendidas.",
        acao: async (page) => {
          await page.getByRole("button", { name: /#1042/ }).first().click();
          await page.waitForTimeout(1200);
        },
      },
      {
        titulo: "Marque o que volta e para onde vai",
        texto: "Em Devolver, digite a quantidade. Se o produto está bom, deixe \"retorna ao estoque\" marcado. Se está vencido ou avariado, desmarque: ele não volta à prateleira e fica registrado como perda.",
        acao: async (page) => {
          const qtd = page.locator("main table input[type=number]").first();
          await qtd.fill("1");
          await page.waitForTimeout(400);
          const caixa = page.locator("main table input[type=checkbox]").first();
          await caixa.uncheck();
          await page.waitForTimeout(300);
          await destacar(page.locator("main table tbody tr").first());
        },
      },
      {
        titulo: "Escreva o motivo e registre",
        texto: "Preencha o Motivo e confira o valor a devolver. Ao clicar em Registrar devolução, o sistema faz tudo junto: acerta o estoque, abate a conta a receber (venda não paga) ou lança o reembolso (venda paga) e estorna os pontos do cliente. O aviso que aparece em seguida já traz o botão Emitir NF-e de devolução.",
        cuidado: true,
        acao: async (page) => {
          await page.getByPlaceholder("Ex.: creatina vencida na prateleira").fill("Creatina vencida na prateleira");
          await destacar(page.getByRole("button", { name: "Registrar devolução" }));
        },
      },
      {
        titulo: "Confira a devolução registrada",
        texto: "A devolução aparece na lista de baixo, marcada como total ou parcial, com os itens que viraram perda. A coluna Nota fiscal diz se a venda tinha nota: \"NF-e nº …\" é a devolução já emitida; \"Emitir NF-e\" quer dizer que falta emitir; \"venda sem nota\" não precisa de nota.",
        acao: async (page) => {
          const card = page.getByText("Devoluções registradas");
          await card.scrollIntoViewIfNeeded();
          await destacar(page.locator("main table").last());
        },
      },
      {
        titulo: "Clique em Emitir NF-e",
        texto: "Na linha da devolução, clique em Emitir NF-e (só gerente ou administrador vê o botão). Funciona para venda com NF-e e também com cupom NFC-e, e a nota sai só com os itens e as quantidades devolvidos.",
        acao: async (page) => {
          await destacar(page.locator("main table").last().getByRole("button", { name: "Emitir NF-e" }));
        },
      },
      {
        titulo: "Confira e emita",
        texto: "A janela mostra a venda, a nota original e os itens. Ao clicar em Emitir NF-e de devolução, sai uma NF-e de ENTRADA (CFOP 1202, ou 2202 para cliente de outro estado) com o mesmo valor unitário da nota da venda e o desconto proporcional, apontando item a item a nota original. Se o cupom saiu sem CPF, a janela pede CPF, nome e endereço de quem devolveu (o CEP preenche a cidade). Se o XML da nota da venda não estiver guardado, ela pede o nº de cada item na nota original, que está na 1ª coluna do DANFE. A nota da venda continua autorizada: devolução não é cancelamento.",
        cuidado: true,
        acao: async (page) => {
          await page.locator("main table").last().getByRole("button", { name: "Emitir NF-e" }).first().click();
          await page.waitForTimeout(900);
          await destacar(page.locator('[role="dialog"] button', { hasText: "Emitir NF-e de devolução" }));
        },
      },
    ],
  },

  {
    url: "/notas-fiscais",
    titulo: "Começar a devolução pela nota da venda",
    exemplos: {
      erp_notas_fiscais: [NFE_VENDA, NFE_DEVOLUCAO, NFCE],
      erp_nfe_eventos: [],
      erp_vendas: [VENDA],
    },
    passos: [
      {
        titulo: "Abra a nota da venda",
        texto: "Em Fiscal › Notas Fiscais, ache a nota da venda que voltou: NF-e na aba \"NF-e de venda\" ou cupom na aba de NFC-e. Clique no olho (Ver detalhes).",
        acao: async (page) => {
          await page.locator("main button", { hasText: "NF-e de venda" }).first().click();
          await page.waitForTimeout(1200);
          await destacar(page.locator('main button[title="Ver detalhes"]').first());
        },
      },
      {
        titulo: "Clique em Emitir devolução",
        texto: "O botão Emitir devolução leva para a tela Devoluções com a venda já escolhida. Lá você marca os itens e as quantidades que voltaram, registra (estoque e financeiro) e emite a NF-e de devolução só com eles. Vale para NF-e e para cupom NFC-e.",
        acao: async (page) => {
          await page.locator('main button[title="Ver detalhes"]').first().click();
          await page.waitForTimeout(1000);
          await destacar(page.locator('[role="dialog"] button', { hasText: "Emitir devolução" }));
        },
      },
      {
        titulo: "Encontre a nota na aba Devoluções",
        texto: "Autorizada, a NF-e de devolução fica na aba Devoluções de Notas Fiscais. Lá você baixa o XML, vê o DANFE e, se precisar, cancela ou faz carta de correção.",
        acao: async (page) => {
          await page.keyboard.press("Escape");
          await page.waitForTimeout(400);
          await page.locator("main button", { hasText: /^Devoluções/ }).first().click();
          await page.waitForTimeout(1200);
          await destacar(page.locator("main button", { hasText: /^Devoluções/ }).first());
        },
      },
    ],
  },

  {
    url: "/devolucao-fornecedor",
    titulo: "Devolver mercadoria ao fornecedor com NF-e",
    exemplos: {
      erp_devolucoes_fornecedor: [
        devFornecedor(3, "faturada", 109.8, "autorizada"),
        devFornecedor(1, "confirmada", 290, null),
        devFornecedor(0, "rascunho", 54.9, null),
      ],
      erp_pessoas: [FORNECEDOR],
      erp_nfe_entrada: [NOTA_ENTRADA],
    },
    passos: [
      {
        titulo: "Abra Notas devolução fornecedor",
        texto: "No menu Fiscal, entre em Notas devolução fornecedor. A lista mostra cada devolução com a situação: rascunho (em andamento), estoque baixado faltando a nota, ou autorizada.",
        acao: async () => {},
      },
      {
        titulo: "Comece uma devolução nova",
        texto: "Clique em Gerar Nota de Devolução p/ Fornecedor e escolha o fornecedor. Se aparecer \"Incompleto\", falta CNPJ, endereço ou código IBGE no cadastro: complete em Gestão Empresarial › Fornecedores antes.",
        acao: async (page) => {
          await page.getByRole("button", { name: /Gerar Nota de Devolução p\/ Fornecedor/ }).click();
          await page.waitForTimeout(900);
          await destacar(page.locator('[role="dialog"] tbody tr').first());
        },
      },
      {
        titulo: "Confira os dados da nota",
        texto: "Com o fornecedor escolhido, abre a tela da nota: natureza da operação, finalidade, volumes, frete e transportadora. Os campos já vêm preenchidos com o padrão; ajuste o que mudar.",
        acao: async (page) => {
          await page.locator('[role="dialog"] tbody tr').first().click();
          await page.waitForTimeout(1200);
        },
      },
      {
        titulo: "Traga os produtos da nota de compra",
        texto: "Clique em Buscar NF Entrada e escolha a nota em que a mercadoria chegou. Também dá para usar Importar XML com o arquivo que o fornecedor mandou, ou buscar o produto pelo nome. A nota de devolução precisa da chave da nota de compra.",
        acao: async (page) => {
          await page.getByRole("button", { name: "Buscar NF Entrada" }).click();
          await page.waitForTimeout(900);
          await destacar(page.locator('[role="dialog"]').last().locator("tbody tr").first());
        },
      },
      {
        titulo: "Ajuste quantidade e tributos de cada item",
        texto: "Os itens da nota entram na lista. No lápis (Editar), informe só a quantidade que volta, o valor e a tributação do item: CFOP 5202 (mesmo estado) ou 6202 (outro estado); com substituição tributária, 5411 ou 6411.",
        acao: async (page) => {
          await page.locator('[role="dialog"]').last().locator("tbody tr").first().click();
          await page.waitForTimeout(1200);
          const editar = page.locator('[role="dialog"] button[title^="Editar"]');
          if (await editar.count()) await destacar(editar);
        },
      },
      {
        titulo: "Veja o espelho e gere a nota",
        texto: "Espelho de Nota (Prévia) mostra como a nota vai sair, sem enviar. Gerar Nota de Devolução confirma a devolução (o estoque sai na hora) e transmite a NF-e para a SEFAZ.",
        cuidado: true,
        acao: async (page) => {
          await destacar(page.getByRole("button", { name: /Gerar Nota de Devolução$/ }));
          await destacar(page.getByRole("button", { name: /Espelho de Nota/ }));
        },
      },
      {
        titulo: "Acompanhe na lista",
        texto: "Se a SEFAZ recusar ou a internet cair, a devolução fica como \"Estoque baixado · falta a nota\": corrija e clique em Emitir NF-e. Autorizada, a linha mostra o DANFE e o envio por e-mail. Cancelamento e carta de correção ficam em Notas Fiscais › Devoluções.",
        acao: async (page) => {
          await page.keyboard.press("Escape");
          await page.waitForTimeout(600);
          const emitir = page.getByRole("button", { name: /Emitir NF-e/ });
          if (await emitir.count()) await destacar(emitir);
        },
      },
    ],
  },
];
