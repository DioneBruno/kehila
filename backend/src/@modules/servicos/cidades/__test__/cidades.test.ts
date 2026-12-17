import municipios from "../municipios.json";
import { buscarCidades, cidadePorIbge } from "../cidades";

describe("cidades IBGE", () => {
  test("busca ignora acento e caixa", () => {
    expect(buscarCidades("cuiaba")[0]).toEqual({ ibge: 5103403, nome: "Cuiabá", uf: "MT" });
    expect(buscarCidades("CUIABÁ", "mt")[0].ibge).toBe(5103403);
  });

  test("prefixo vem antes de quem apenas contém o texto", () => {
    const nomes = buscarCidades("santa rita").map((c) => c.nome);
    expect(nomes[0].toLowerCase().startsWith("santa rita")).toBe(true);
    const resultado = buscarCidades("rita", undefined, 200).map((c) => c.nome.toLowerCase());
    const ultimoPrefixo = resultado.map((n) => n.startsWith("rita")).lastIndexOf(true);
    const primeiroContem = resultado.findIndex((n) => !n.startsWith("rita"));
    expect(primeiroContem).toBeGreaterThan(ultimoPrefixo);
  });

  test("filtra por UF e respeita o limite", () => {
    const lista = buscarCidades("sao", "SP", 5);
    expect(lista).toHaveLength(5);
    expect(lista.every((c) => c.uf === "SP")).toBe(true);
  });

  test("cidadePorIbge", () => {
    expect(cidadePorIbge(5103403)?.nome).toBe("Cuiabá");
    expect(cidadePorIbge(9999999)).toBeNull();
  });

  test("lista completa do IBGE (5571 em dez/2026, inclui Boa Esperança do Norte/MT, criado em 2025)", () => {
    expect(municipios).toHaveLength(5571);
    expect(cidadePorIbge(5101837)?.uf).toBe("MT");
  });
});
