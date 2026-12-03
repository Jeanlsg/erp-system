import { describe, it, expect } from "vitest";
import { itensDoXml, montarItensDevolucao, enderecoDoDestinatario, faltasDoDestinatario } from "./devolucao.ts";

const XML = `<NFe><infNFe><det nItem="1"><prod><cProd>WHEY-900</cProd><xProd>WHEY</xProd><qCom>2.0000</qCom>
<vUnCom>119.9000000000</vUnCom><vProd>239.80</vProd><vDesc>23.98</vDesc><vOutro>4.00</vOutro></prod><imposto/></det>
<det nItem="2"><prod><cProd>A&amp;B</cProd><qCom>1.0000</qCom><vProd>35.00</vProd></prod></det>
<det nItem="3"><prod><cProd>WHEY-900</cProd><qCom>1.0000</qCom><vProd>119.90</vProd></prod></det></infNFe></NFe>`;

describe("itensDoXml", () => {
  it("lê nItem, código, quantidade e valores de cada det", () => {
    expect(itensDoXml(XML)).toEqual([
      { n_item: 1, codigo: "WHEY-900", quantidade: 2, v_prod: 239.8, v_desc: 23.98, v_outro: 4 },
      { n_item: 2, codigo: "A&B", quantidade: 1, v_prod: 35, v_desc: 0, v_outro: 0 },
      { n_item: 3, codigo: "WHEY-900", quantidade: 1, v_prod: 119.9, v_desc: 0, v_outro: 0 },
    ]);
  });
  it("XML sem itens devolve lista vazia", () => {
    expect(itensDoXml("<html>não é nota</html>")).toEqual([]);
  });
});

describe("montarItensDevolucao", () => {
  const originais = itensDoXml(XML);

  it("parcial: metade do item leva metade do desconto e do acréscimo", () => {
    const r = montarItensDevolucao([{ id: "d1", codigo: "WHEY-900", nome: "Whey", quantidade: 1 }], originais);
    expect(r.erros).toEqual([]);
    expect(r.linhas).toEqual([{ id: "d1", n_item: 1, quantidade: 1, valor_unitario: 119.9, valor_desconto: 11.99, valor_outro: 2 }]);
  });

  it("mesmo produto em dois itens: passa para o seguinte quando o primeiro esgota", () => {
    const r = montarItensDevolucao([
      { id: "a", codigo: "WHEY-900", nome: "Whey", quantidade: 2 },
      { id: "b", codigo: "WHEY-900", nome: "Whey", quantidade: 1 },
    ], originais);
    expect(r.erros).toEqual([]);
    expect(r.linhas.map((l) => l.n_item)).toEqual([1, 3]);
  });

  it("não devolve mais do que a nota original tem", () => {
    const r = montarItensDevolucao([{ id: "x", codigo: "A&B", nome: "AB", quantidade: 2 }], originais);
    expect(r.linhas).toEqual([]);
    expect(r.erros[0]).toContain("tem 1 no item 2");
  });

  it("produto que não está na nota é erro, não item inventado", () => {
    const r = montarItensDevolucao([{ id: "x", codigo: "OUTRO", nome: "Barra", quantidade: 1 }], originais);
    expect(r.erros).toEqual(['"Barra" não está na nota original']);
  });

  it("nº de item informado que é outro produto é recusado", () => {
    const r = montarItensDevolucao([{ id: "x", codigo: "A&B", nome: "AB", quantidade: 1, n_item: 1 }], originais);
    expect(r.erros[0]).toContain("é outro produto");
  });

  it("sem XML: pede o nº do item e, com ele, usa os valores do rateio da venda", () => {
    const base = { quantidade: 3, v_prod: 90, v_desc: 9, v_outro: 0 };
    const sem = montarItensDevolucao([{ id: "d", codigo: "C", nome: "Creatina", quantidade: 1, base }], null);
    expect(sem.faltaNItem).toEqual([{ id: "d", nome: "Creatina" }]);
    expect(sem.linhas).toEqual([]);
    const com = montarItensDevolucao([{ id: "d", codigo: "C", nome: "Creatina", quantidade: 1, base, n_item: 4 }], null);
    expect(com.linhas).toEqual([{ id: "d", n_item: 4, quantidade: 1, valor_unitario: 30, valor_desconto: 3 }]);
  });
});

describe("destinatário", () => {
  it("aceita endereço do cadastro (cidade) ou do formulário (municipio) e pega o IBGE do cadastro", () => {
    const e = enderecoDoDestinatario({ logradouro: "Rua A", bairro: "Centro", cidade: "Petrolina", uf: "pe", cep: "56.300-000" }, 2611101);
    expect(e).toMatchObject({ municipio: "Petrolina", uf: "PE", cep: "56300000", codigo_municipio: "2611101", numero: "S/N" });
    expect(faltasDoDestinatario({ cpf_cnpj: "111.444.777-35", nome: "Cliente", endereco: e })).toEqual([]);
  });
  it("lista o que falta", () => {
    const f = faltasDoDestinatario({ cpf_cnpj: "", nome: "", endereco: enderecoDoDestinatario({}) });
    expect(f).toContain("CPF ou CNPJ");
    expect(f).toContain("código IBGE da cidade (preenchido pelo CEP)");
  });
});
