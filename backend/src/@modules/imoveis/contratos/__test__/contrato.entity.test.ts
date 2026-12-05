import {
  calcularMultaRescisoria,
  MSG_DESCONTO_PONTUALIDADE_INVALIDO,
  MSG_DESCONTO_PONTUALIDADE_MAIOR_ALUGUEL,
  MSG_DESCONTO_PONTUALIDADE_TIPO_INVALIDO,
  MSG_DESCONTO_PONTUALIDADE_VALOR_INVALIDO,
  resolverDescontoPontualidade,
  validarDescontoPontualidade,
  mesesRestantes,
  MSG_INFORME_MULTA_RESCISORIA_MESES,
  MSG_INFORME_MULTA_RESCISORIA_PCT,
  MSG_MULTA_RESCISORIA_PCT_INVALIDO,
  MSG_MULTA_RESCISORIA_TIPO_INVALIDO,
  resolverMultaRescisoria,
} from "../contrato.entity";

describe("resolverMultaRescisoria", () => {
  it("sem tipo e sem valores: sem multa", () => {
    expect(resolverMultaRescisoria(undefined, undefined, undefined)).toEqual({ tipo: null, meses: null, pct: null });
    expect(resolverMultaRescisoria(null, null, null)).toEqual({ tipo: null, meses: null, pct: null });
  });

  it("tipo meses guarda os meses e limpa o percentual", () => {
    expect(resolverMultaRescisoria("meses", 3, 10)).toEqual({ tipo: "meses", meses: 3, pct: null });
    expect(resolverMultaRescisoria("meses", "1.55", null)).toEqual({ tipo: "meses", meses: 1.6, pct: null });
  });

  it("tipo percentual guarda o percentual e limpa os meses", () => {
    expect(resolverMultaRescisoria("percentual", 3, 20)).toEqual({ tipo: "percentual", meses: null, pct: 20 });
    expect(resolverMultaRescisoria("percentual", null, "12.345")).toEqual({ tipo: "percentual", meses: null, pct: 12.35 });
  });

  it("tipo explícito null zera mesmo vindo valores", () => {
    expect(resolverMultaRescisoria(null, 3, 20)).toEqual({ tipo: null, meses: null, pct: null });
  });

  it("sem tipo (cliente antigo): meses informados viram tipo meses; percentual vira tipo percentual", () => {
    expect(resolverMultaRescisoria(undefined, 2, undefined)).toEqual({ tipo: "meses", meses: 2, pct: null });
    expect(resolverMultaRescisoria(undefined, undefined, 15)).toEqual({ tipo: "percentual", meses: null, pct: 15 });
  });

  it("valor do tipo é obrigatório", () => {
    expect(() => resolverMultaRescisoria("meses", null, 10)).toThrow(MSG_INFORME_MULTA_RESCISORIA_MESES);
    expect(() => resolverMultaRescisoria("percentual", 3, "")).toThrow(MSG_INFORME_MULTA_RESCISORIA_PCT);
  });

  it.each([0, -1, 100.01, 500, "abc"])("percentual %p é inválido", (pct) => {
    expect(() => resolverMultaRescisoria("percentual", null, pct)).toThrow(MSG_MULTA_RESCISORIA_PCT_INVALIDO);
  });

  it("percentual 100 é aceito", () => {
    expect(resolverMultaRescisoria("percentual", null, 100).pct).toBe(100);
  });

  it("tipo desconhecido é rejeitado", () => {
    expect(() => resolverMultaRescisoria("valor_fixo", 1, null)).toThrow(MSG_MULTA_RESCISORIA_TIPO_INVALIDO);
  });
});

describe("mesesRestantes", () => {
  it("do início ao fim do contrato de 12 meses = 12", () => {
    expect(mesesRestantes("2026-03-15", "2027-03-14")).toBeCloseTo(12, 10);
  });
  it("meses cheios + fração pro rata do mês incompleto", () => {
    // 15/09/2026 a 14/03/2027 = 6 meses cheios
    expect(mesesRestantes("2026-09-15", "2027-03-14")).toBeCloseTo(6, 10);
    // 30/09/2026 até 14/03/2027: 5 meses (até 28/02... ) + fração
    const m = mesesRestantes("2026-09-30", "2027-03-14");
    expect(m).toBeGreaterThan(5);
    expect(m).toBeLessThan(6);
    // último dia do contrato: 1 dia de um mês de 31 dias
    expect(mesesRestantes("2027-03-14", "2027-03-14")).toBeCloseTo(1 / 31, 10);
  });
  it("depois do fim = 0", () => {
    expect(mesesRestantes("2027-03-15", "2027-03-14")).toBe(0);
    expect(mesesRestantes("2028-01-01", "2027-03-14")).toBe(0);
  });
  it("dia 31 em mês curto não estoura", () => {
    expect(mesesRestantes("2026-01-31", "2026-02-27")).toBeCloseTo(1, 10);
    expect(mesesRestantes("2026-01-31", "2026-03-30")).toBeCloseTo(2, 10);
  });
});

describe("calcularMultaRescisoria", () => {
  const contrato = { valorAluguel: 2000, inicio: "2026-03-15", fim: "2027-03-14", multaRescisoriaMeses: null, multaRescisoriaPct: null };

  it("sem multa: zero, mas informa o que falta", () => {
    expect(calcularMultaRescisoria({ ...contrato, multaRescisoriaTipo: null }, "2026-09-15")).toMatchObject({
      tipo: null,
      mesesRestantes: 6,
      valorRestante: 12000,
      multaValor: 0,
    });
  });

  it("por meses: meses × aluguel proporcional ao tempo que falta", () => {
    const c = { ...contrato, multaRescisoriaTipo: "meses" as const, multaRescisoriaMeses: 3 };
    // contrato inteiro pela frente: multa cheia
    expect(calcularMultaRescisoria(c, "2026-03-15")).toMatchObject({ duracaoMeses: 12, mesesRestantes: 12, multaValor: 6000 });
    // faltam 6 de 12 meses: metade
    expect(calcularMultaRescisoria(c, "2026-09-15").multaValor).toBe(3000);
    // faltam 2 de 12 meses
    expect(calcularMultaRescisoria(c, "2027-01-15").multaValor).toBe(1000);
    expect(calcularMultaRescisoria({ ...c, multaRescisoriaMeses: 1.5 }, "2026-09-15").multaValor).toBe(1500);
    // depois do fim: zero
    expect(calcularMultaRescisoria(c, "2027-03-15").multaValor).toBe(0);
  });

  it("percentual: % sobre os aluguéis que faltam até o fim", () => {
    const c = { ...contrato, multaRescisoriaTipo: "percentual" as const, multaRescisoriaPct: 20 };
    expect(calcularMultaRescisoria(c, "2026-09-15")).toMatchObject({ valorRestante: 12000, multaValor: 2400 });
    expect(calcularMultaRescisoria(c, "2026-03-15")).toMatchObject({ valorRestante: 24000, multaValor: 4800 });
    expect(calcularMultaRescisoria(c, "2027-03-15")).toMatchObject({ valorRestante: 0, multaValor: 0 });
  });

  it("data antes do início conta a partir do início", () => {
    const c = { ...contrato, multaRescisoriaTipo: "percentual" as const, multaRescisoriaPct: 10 };
    expect(calcularMultaRescisoria(c, "2026-01-01")).toMatchObject({ valorRestante: 24000, multaValor: 2400 });
  });
});

describe("validarDescontoPontualidade", () => {
  it("vazio = sem desconto", () => {
    expect(validarDescontoPontualidade(null)).toBeNull();
    expect(validarDescontoPontualidade("")).toBeNull();
    expect(validarDescontoPontualidade(undefined)).toBeNull();
  });
  it.each([0, 5, "7.5", 99.99, 100])("%p é aceito", (v) => {
    expect(validarDescontoPontualidade(v)).toBe(Number(v));
  });
  it.each([100.01, 101, 500, -1, "abc"])("%p é rejeitado", (v) => {
    expect(() => validarDescontoPontualidade(v)).toThrow(MSG_DESCONTO_PONTUALIDADE_INVALIDO);
  });
});

describe("resolverDescontoPontualidade", () => {
  it("percentual: guarda só o percentual", () => {
    expect(resolverDescontoPontualidade("percentual", 5, 300, 2000)).toEqual({ tipo: "percentual", pct: 5, valor: null });
  });
  it("valor: guarda só o valor em reais", () => {
    expect(resolverDescontoPontualidade("valor", 5, "150.5", 2000)).toEqual({ tipo: "valor", pct: null, valor: 150.5 });
  });
  it("sem tipo: infere pelo campo informado (clientes antigos mandam só o percentual)", () => {
    expect(resolverDescontoPontualidade(undefined, 5, undefined, 2000)).toEqual({ tipo: "percentual", pct: 5, valor: null });
    expect(resolverDescontoPontualidade(undefined, null, 100, 2000)).toEqual({ tipo: "valor", pct: null, valor: 100 });
    expect(resolverDescontoPontualidade(undefined, undefined, undefined, 2000)).toEqual({ tipo: "percentual", pct: null, valor: null });
  });
  it("vazio = sem desconto, em qualquer tipo", () => {
    expect(resolverDescontoPontualidade("valor", null, "", 2000)).toEqual({ tipo: "valor", pct: null, valor: null });
  });
  it("valor até o aluguel é aceito; acima, negativo ou inválido é rejeitado", () => {
    expect(resolverDescontoPontualidade("valor", null, 2000, 2000).valor).toBe(2000);
    expect(() => resolverDescontoPontualidade("valor", null, 2000.01, 2000)).toThrow(MSG_DESCONTO_PONTUALIDADE_MAIOR_ALUGUEL);
    expect(() => resolverDescontoPontualidade("valor", null, -1, 2000)).toThrow(MSG_DESCONTO_PONTUALIDADE_VALOR_INVALIDO);
    expect(() => resolverDescontoPontualidade("valor", null, "abc", 2000)).toThrow(MSG_DESCONTO_PONTUALIDADE_VALOR_INVALIDO);
  });
  it("percentual continua limitado a 100; tipo desconhecido é rejeitado", () => {
    expect(() => resolverDescontoPontualidade("percentual", 101, null, 2000)).toThrow(MSG_DESCONTO_PONTUALIDADE_INVALIDO);
    expect(() => resolverDescontoPontualidade("fixo", 5, null, 2000)).toThrow(MSG_DESCONTO_PONTUALIDADE_TIPO_INVALIDO);
  });
});
