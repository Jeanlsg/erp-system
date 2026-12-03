import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { HelpCircle, Search, ChevronDown, Mail } from "lucide-react";
import { Link } from "react-router-dom";

const FAQ: { categoria: string; perguntas: { p: string; r: string; link?: { to: string; label: string } }[] }[] = [
  {
    categoria: "Vendas e PDV",
    perguntas: [
      { p: "Como registrar uma venda?", r: "Abra o PDV, bipe ou busque os produtos, escolha a forma de pagamento e finalize. A venda baixa o estoque automaticamente.", link: { to: "/pdv", label: "Abrir PDV" } },
      { p: "Como abrir e fechar o caixa?", r: "Abrir e Fechar Caixa ficam no PDV, não na tela Caixa. No PDV, clique em Abrir Caixa informando o troco inicial; ao final do turno, use Fechar Caixa — o sistema soma vendas, sangrias e entradas e mostra a diferença. A tela Caixa serve para acompanhar o movimento e lançar Sangria e Entrada Extra.", link: { to: "/pdv", label: "Ir para o PDV" } },
      { p: "Como registrar uma devolução?", r: "Em Devoluções, escolha a venda finalizada, marque os itens e a quantidade que voltam (pode ser só parte da venda) e diga se cada item retorna ao estoque — vencido ou avariado fica como perda. Ao confirmar, o sistema ajusta estoque, financeiro (abate a conta em aberto ou gera o reembolso) e pontos. Se a venda tem NF-e ou NFC-e autorizada, emita em seguida a NF-e de devolução pelo botão Emitir NF-e da lista Devoluções registradas (veja em Fiscal).", link: { to: "/devolucoes", label: "Devoluções" } },
      { p: "Como fazer uma pré-venda ou orçamento?", r: "Essas telas existem e estão prontas, mas vêm DESLIGADAS nesta instalação — por isso não aparecem no menu. Quem liga é o administrador principal, em Configurações do Sistema › Páginas do sistema. Enquanto isso, registre a venda direto no PDV.", link: { to: "/pdv", label: "Ir para o PDV" } },
    ],
  },
  {
    categoria: "Estoque e Produtos",
    perguntas: [
      { p: "Como cadastrar um produto?", r: "Em Cadastro e Estoque, clique em Novo Produto. Informe nome, SKU, código de barras, preços e estoque mínimo.", link: { to: "/produtos-estoque-lotes", label: "Cadastro e Estoque" } },
      { p: "Como controlar lotes e validade?", r: "Na mesma tela de Cadastro e Estoque há a aba de Lotes: cadastre lote, fabricação e validade. O sistema alerta sobre lotes vencendo.", link: { to: "/produtos-estoque-lotes", label: "Lotes" } },
      { p: "Como transferir estoque entre lojas?", r: "Use Remessas entre Filiais: crie a remessa na loja de origem e confirme o recebimento na loja de destino.", link: { to: "/remessas", label: "Remessas" } },
      { p: "Como montar kits de produtos?", r: "Em Kits & Combos, crie o kit escolhendo os produtos, as quantidades e o preço promocional do conjunto.", link: { to: "/kits", label: "Kits" } },
    ],
  },
  {
    categoria: "Financeiro e Cobrança",
    perguntas: [
      { p: "Como lançar contas a pagar/receber?", r: "Em Relatórios Financeiros, use o botão Incluir Contas P/R, ou navegue nas abas À Pagar / À Receber.", link: { to: "/financeiro?aba=apagar", label: "Contas" } },
      { p: "Como gerar carnê ou promissória?", r: "No menu Financeiro estão Crediário Próprio (carnê com parcelas) e Promissórias (documento formal para assinatura). Boleto registrado depende de convênio bancário ainda não contratado.", link: { to: "/promissoria", label: "Promissórias" } },
      { p: "Como negativar ou protestar um devedor?", r: "As telas de Cobrança existem, mas vêm DESLIGADAS nesta instalação: fazem sentido quando houver inadimplência relevante. Quem liga é o administrador principal, em Configurações do Sistema › Páginas do sistema. Para ver quem está devendo hoje, use Contas a Receber.", link: { to: "/financeiro?aba=areceber", label: "Contas a Receber" } },
    ],
  },
  {
    categoria: "Fiscal",
    perguntas: [
      { p: "Como configurar o certificado digital?", r: "Em Fiscal → Certificado Digital, envie o arquivo A1 (.pfx) e a senha. O certificado fica criptografado no banco.", link: { to: "/gestao/nfe-certificado", label: "Certificado" } },
      { p: "Como configurar a SEFAZ?", r: "Em Configurações SEFAZ, defina UF, regime tributário, série e ambiente (homologação/produção).", link: { to: "/gestao/configuracoes-sefaz", label: "SEFAZ" } },
      { p: "Como emitir a nota de devolução de um cliente?", r: "Primeiro registre a devolução em Devoluções, com os itens e as quantidades que voltaram (pode ser parcial). Depois, na lista Devoluções registradas, clique em Emitir NF-e. Sai uma NF-e de entrada só com esses itens, CFOP 1202 (mesmo estado) ou 2202 (outro estado), com o mesmo valor unitário da nota da venda e o desconto proporcional, apontando item a item a nota original. Vale para venda com NF-e ou com cupom NFC-e. Se o cupom saiu sem CPF, o sistema pede CPF, nome e endereço de quem devolveu (a NF-e exige; o CEP preenche a cidade). Se o XML da nota da venda não estiver guardado, ele pede o nº de cada item na nota original (1ª coluna do DANFE). A nota da venda continua autorizada: devolução não é cancelamento. Em Notas Fiscais, o botão Emitir devolução leva direto para a tela Devoluções com a venda escolhida. Só gerente ou administrador emite.", link: { to: "/devolucoes", label: "Devoluções" } },
      { p: "Como devolver mercadoria ao fornecedor?", r: "Em Notas devolução fornecedor, crie a devolução: escolha o fornecedor, importe o XML da nota de compra (ou adicione as notas de entrada) e ajuste item a item quantidade, valor, CFOP (5202/6202, ou 5411/6411 com substituição tributária) e tributação. Confira o espelho, confirme a devolução — isso dá baixa no estoque — e só então emita a NF-e. Depois de autorizada, a devolução fica como faturada.", link: { to: "/devolucao-fornecedor", label: "Devolução a fornecedor" } },
      { p: "Como importar uma NFe de compra?", r: "Em Catálogo → Importar NFe, envie o XML da nota. O sistema cria a compra, os produtos novos e atualiza custos.", link: { to: "/compras/importar-nfe", label: "Importar NFe" } },
    ],
  },
  {
    categoria: "Administração",
    perguntas: [
      { p: "Como criar usuários e definir permissões?", r: "Em Administração → Usuários e Permissões, crie o usuário com email/senha e defina o papel (admin, gerente, caixa, estoquista).", link: { to: "/gestao/usuarios", label: "Usuários" } },
      { p: "Como cadastrar uma nova loja/filial?", r: "Em Cadastros → Lojas, clique em Nova Loja. Toda operação (estoque, caixa, vendas) é separada por loja.", link: { to: "/lojas", label: "Lojas" } },
      { p: "Como ativar/desativar módulos do sistema?", r: "Em Configurações Sistema, a área de Feature Flags permite ligar e desligar módulos por loja.", link: { to: "/config/sistema", label: "Configurações" } },
    ],
  },
];

export function AjudaPage() {
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);

  const filtrado = FAQ.map((cat) => ({
    ...cat,
    perguntas: cat.perguntas.filter((q) => {
      if (!busca) return true;
      const s = busca.toLowerCase();
      return q.p.toLowerCase().includes(s) || q.r.toLowerCase().includes(s);
    }),
  })).filter((cat) => cat.perguntas.length > 0);

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <HelpCircle className="h-6 w-6" /> Central de Ajuda
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Dúvidas frequentes por módulo do sistema</p>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Buscar dúvida..." className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      {filtrado.length === 0 && (
        <p className="text-center text-muted-foreground p-8">Nenhum resultado para "{busca}"</p>
      )}

      {filtrado.map((cat) => (
        <Card key={cat.categoria}>
          <CardHeader className="pb-2"><CardTitle className="text-base">{cat.categoria}</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {cat.perguntas.map((q) => {
              const chave = `${cat.categoria}:${q.p}`;
              const estaAberta = aberta === chave || !!busca;
              return (
                <div key={q.p} className="border rounded-md">
                  <button
                    className="w-full flex items-center justify-between p-3 text-left text-sm font-medium hover:bg-accent rounded-md"
                    onClick={() => setAberta(estaAberta && !busca ? null : chave)}
                  >
                    {q.p}
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${estaAberta ? "rotate-180" : ""}`} />
                  </button>
                  {estaAberta && (
                    <div className="px-3 pb-3 text-sm text-muted-foreground">
                      {q.r}
                      {q.link && (
                        <Link to={q.link.to} className="block mt-1 text-primary hover:underline">→ {q.link.label}</Link>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardContent className="p-4 flex items-center gap-3 text-sm text-muted-foreground">
          <Mail className="h-4 w-4" />
          Não encontrou o que precisava? Escreva para <a className="text-primary hover:underline" href="mailto:xlifetecnologia@gmail.com">xlifetecnologia@gmail.com</a>
        </CardContent>
      </Card>
    </div>
  );
}
