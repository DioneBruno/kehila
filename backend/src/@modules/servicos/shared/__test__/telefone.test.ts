import { normalizarTelefone } from "../telefone";

describe("normalizarTelefone", () => {
  test.each([
    ["(65) 99999-8888", "65999998888"],
    ["+55 65 99999-8888", "65999998888"],
    ["6533221100", "6533221100"],
    ["123", null],
    ["maria@x.com", null],
    ["", null],
    [null, null],
    [undefined, null],
  ])("%s -> %s", (entrada, esperado) => {
    expect(normalizarTelefone(entrada as any)).toBe(esperado);
  });
});
