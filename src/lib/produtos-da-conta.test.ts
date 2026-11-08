import { describe, expect, it } from "vitest";
import { produtosDaConta } from "./produtos-da-conta";

const item = (nome: string, quantidade: number | string = 1) => ({ quantidade, produto: { nome } });

describe("produtosDaConta", () => {
  it("lista o produto da venda", () => {
    expect(produtosDaConta({ venda: { itens: [item("100 WHEY CRUSH 900G", "1.000")] } })).toBe("1× 100 WHEY CRUSH 900G");
  });
  it("resume quando há muitos itens", () => {
    const conta = { venda: { itens: [item("Whey", 2), item("Creatina"), item("BCAA"), item("Barra", 0.5)] } };
    expect(produtosDaConta(conta)).toBe("2× Whey, 1× Creatina e mais 2");
  });
  it("conta que não é de venda fica vazia", () => {
    expect(produtosDaConta({})).toBe("");
    expect(produtosDaConta({ venda: null })).toBe("");
    expect(produtosDaConta({ venda: { itens: [{ quantidade: 1, produto: null }] } })).toBe("");
  });
});
