import {
  aplicarPercentual,
  calcularBaixa,
  competenciaDoMesVencimento,
  componentesPorValorPago,
  competenciasDoContrato,
  mesMinimoReajuste,
  MSG_COMPONENTE_INVALIDO,
  MSG_PERCENTUAL_INVALIDO,
  MSG_VALOR_PAGO_NEGATIVO,
  normalizarMes,
  situacaoAluguel,
  validarComponentesBaixa,
  validarPercentual,
  vencimentoDaCompetencia,
  msgReajusteAntesDeUmAno,
} from "../aluguel.entity";

describe("vencimentoDaCompetencia", () => {
  it("mesmo_mes: 2026-11-01, dia 5 -> 2026-11-05", () => {
    expect(vencimentoDaCompetencia("2026-11-01", 5, "mesmo_mes")).toBe("2026-11-05");
  });
  it("mes_seguinte: 2026-11-01, dia 5 -> 2026-12-05", () => {
    expect(vencimentoDaCompetencia("2026-11-01", 5, "mes_seguinte")).toBe("2026-12-05");
  });
  it("mes_seguinte vira o ano: 2026-12-01, dia 10 -> 2027-01-10", () => {
    expect(vencimentoDaCompetencia("2026-12-01", 10, "mes_seguinte")).toBe("2027-01-10");
  });
  it("dia 31 em fevereiro: 2027-02-01 mesmo_mes -> 2027-02-28; 2028-02-01 -> 2028-02-29", () => {
    expect(vencimentoDaCompetencia("2027-02-01", 31, "mesmo_mes")).toBe("2027-02-28");
    expect(vencimentoDaCompetencia("2028-02-01", 31, "mesmo_mes")).toBe("2028-02-29");
  });
  it("mes_seguinte com dia 31: 2027-01-01 -> 2027-02-28", () => {
    expect(vencimentoDaCompetencia("2027-01-01", 31, "mes_seguinte")).toBe("2027-02-28");
  });
});

describe("competenciaDoMesVencimento", () => {
  it("2027-01-01 mes_seguinte -> 2026-12-01; mesmo_mes -> 2027-01-01", () => {
    expect(competenciaDoMesVencimento("2027-01-01", "mes_seguinte")).toBe("2026-12-01");
    expect(competenciaDoMesVencimento("2027-01-01", "mesmo_mes")).toBe("2027-01-01");
  });
});

describe("normalizarMes", () => {
  it("'2026-11' e '2026-11-20' -> '2026-11-01'", () => {
    expect(normalizarMes("2026-11", "x")).toBe("2026-11-01");
    expect(normalizarMes("2026-11-20", "x")).toBe("2026-11-01");
  });
  it.each(["2026-13", "11/2026", "", null, 202611])("rejeita %p", (v) => {
    expect(() => normalizarMes(v, "msg")).toThrow("msg");
  });
});

describe("calcularBaixa", () => {
  const r = { valor: 1500, vencimento: "2026-11-05", multaAtrasoPct: 2, jurosMesPct: 1, descontoPontualidadePct: 5 };
  it("pago no vencimento: desconto 75, multa 0, juros 0, valorPago 1425", () => {
    expect(calcularBaixa(r, "2026-11-05")).toEqual({ diasAtraso: 0, multaValor: 0, jurosValor: 0, descontoValor: 75, valorPago: 1425 });
  });
  it("pago antes: mesmo desconto", () => {
    const c = calcularBaixa(r, "2026-11-01");
    expect(c.diasAtraso).toBe(0);
    expect(c.descontoValor).toBe(75);
    expect(c.valorPago).toBe(1425);
  });
  it("1 dia de atraso: multa 30, juros 0.5, desconto 0, valorPago 1530.5", () => {
    expect(calcularBaixa(r, "2026-11-06")).toEqual({ diasAtraso: 1, multaValor: 30, jurosValor: 0.5, descontoValor: 0, valorPago: 1530.5 });
  });
  it("25 dias: multa 30, juros 12.5, valorPago 1542.5", () => {
    const c = calcularBaixa(r, "2026-11-30");
    expect(c).toMatchObject({ diasAtraso: 25, multaValor: 30, jurosValor: 12.5, valorPago: 1542.5 });
  });
  it("sem desconto no contrato e em dia: desconto 0, valorPago 1500", () => {
    const c = calcularBaixa({ ...r, descontoPontualidadePct: null }, "2026-11-05");
    expect(c.descontoValor).toBe(0);
    expect(c.valorPago).toBe(1500);
  });
  it("desconto em valor fixo: R$ 100 em dia, nada com atraso", () => {
    const fixo = { ...r, descontoPontualidadePct: null, descontoPontualidadeTipo: "valor" as const, descontoPontualidadeValor: 100 };
    expect(calcularBaixa(fixo, "2026-11-05")).toMatchObject({ descontoValor: 100, valorPago: 1400 });
    expect(calcularBaixa(fixo, "2026-11-06")).toMatchObject({ descontoValor: 0, valorPago: 1530.5 });
  });
  it("desconto fixo maior que o aluguel fica limitado ao aluguel", () => {
    const fixo = { ...r, descontoPontualidadePct: null, descontoPontualidadeTipo: "valor" as const, descontoPontualidadeValor: 2000 };
    expect(calcularBaixa(fixo, "2026-11-05")).toMatchObject({ descontoValor: 1500, valorPago: 0 });
  });
});

describe("componentesPorValorPago", () => {
  const r = { valor: 1500, vencimento: "2026-11-05", multaAtrasoPct: 2, jurosMesPct: 1, descontoPontualidadePct: 5 };
  const fecha = (c: any) => expect(Math.round((1500 + c.multaValor + c.jurosValor - c.descontoValor) * 100) / 100).toBe(c.valorPago);
  it("pago em dia com 1425: desconto 75", () => {
    const c = componentesPorValorPago(r, "2026-11-05", 1425);
    expect(c).toEqual({ diasAtraso: 0, descontoValor: 75, multaValor: 0, jurosValor: 0, valorPago: 1425 });
  });
  it("25 dias depois com 1542.5: multa 30 e juros 12.5", () => {
    const c = componentesPorValorPago(r, "2026-11-30", 1542.5);
    expect(c).toMatchObject({ diasAtraso: 25, multaValor: 30, jurosValor: 12.5, descontoValor: 0 });
    fecha(c);
  });
  it("atrasado com 1510: multa até a sugerida, sem juros", () => {
    const c = componentesPorValorPago(r, "2026-11-10", 1510);
    expect(c).toMatchObject({ multaValor: 10, jurosValor: 0, descontoValor: 0 });
    fecha(c);
  });
  it("atrasado com 1600: multa 30 e o resto juros", () => {
    const c = componentesPorValorPago(r, "2026-11-10", 1600);
    expect(c).toMatchObject({ multaValor: 30, jurosValor: 70 });
    fecha(c);
  });
  it("pago com 1000: desconto 500", () => {
    const c = componentesPorValorPago(r, "2026-11-10", 1000);
    expect(c).toMatchObject({ descontoValor: 500, multaValor: 0, jurosValor: 0 });
    fecha(c);
  });
  it("centavos: 1500.1 atrasado vira multa 0.1", () => {
    const c = componentesPorValorPago(r, "2026-11-10", 1500.1);
    expect(c).toMatchObject({ multaValor: 0.1, jurosValor: 0 });
    fecha(c);
  });
});

describe("validarComponentesBaixa", () => {
  const sugerido = calcularBaixa(
    { valor: 1500, vencimento: "2026-11-05", multaAtrasoPct: 2, jurosMesPct: 1, descontoPontualidadePct: 5 },
    "2026-11-30",
  );
  it("ausentes usam o sugerido", () => {
    expect(validarComponentesBaixa({}, sugerido, 1500)).toEqual(sugerido);
    expect(validarComponentesBaixa({ multaValor: null, jurosValor: null, descontoValor: null }, sugerido, 1500)).toEqual(sugerido);
  });
  it("multaValor 0 editado recalcula valorPago", () => {
    const c = validarComponentesBaixa({ multaValor: 0 }, sugerido, 1500);
    expect(c.multaValor).toBe(0);
    expect(c.valorPago).toBe(1512.5);
  });
  it.each(["30,00", -1, true, ""])("rejeita componente %p -> MSG_COMPONENTE_INVALIDO", (v) => {
    expect(() => validarComponentesBaixa({ multaValor: v }, sugerido, 1500)).toThrow(MSG_COMPONENTE_INVALIDO);
  });
  it("desconto 2000 em valor 1500 -> MSG_VALOR_PAGO_NEGATIVO", () => {
    expect(() => validarComponentesBaixa({ descontoValor: 2000 }, sugerido, 1500)).toThrow(MSG_VALOR_PAGO_NEGATIVO);
  });
});

describe("situacaoAluguel", () => {
  it("pago quando pagoEm preenchido mesmo vencido", () => {
    expect(situacaoAluguel({ pagoEm: "2026-11-20", vencimento: "2026-11-05" }, "2026-11-30")).toBe("pago");
  });
  it("atrasado quando vencimento < hoje; a_vencer quando vencimento == hoje", () => {
    expect(situacaoAluguel({ pagoEm: null, vencimento: "2026-11-29" }, "2026-11-30")).toBe("atrasado");
    expect(situacaoAluguel({ pagoEm: null, vencimento: "2026-11-30" }, "2026-11-30")).toBe("a_vencer");
  });
});

describe("reajuste", () => {
  it.each([-20, 100, 4.3215])("aceita percentual %p", (p) => {
    expect(validarPercentual(p)).toBe(p);
  });
  it.each([-20.0001, 100.0001, "4,5", "", true, null])("rejeita percentual %p -> MSG_PERCENTUAL_INVALIDO", (p) => {
    expect(() => validarPercentual(p)).toThrow(MSG_PERCENTUAL_INVALIDO);
  });
  it("aplicarPercentual(1500, 4.32) -> 1564.8; (1500, -1.5) -> 1477.5", () => {
    expect(aplicarPercentual(1500, 4.32)).toBe(1564.8);
    expect(aplicarPercentual(1500, -1.5)).toBe(1477.5);
    expect(aplicarPercentual(750, 4.32)).toBe(782.4);
  });
  it("aplicarPercentual é exato (meio centavo arredonda para cima, como ROUND do Postgres): (1007, 3.5) -> 1042.25", () => {
    expect(aplicarPercentual(1007, 3.5)).toBe(1042.25);
    expect(aplicarPercentual(1000, -0.005)).toBe(999.95);
  });
  it("mesMinimoReajuste(null, '2025-03-10') -> '2026-03-01'; ('2026-01-15', ...) -> '2027-01-01'", () => {
    expect(mesMinimoReajuste(null, "2025-03-10")).toBe("2026-03-01");
    expect(mesMinimoReajuste("2026-01-15", "2025-03-10")).toBe("2027-01-01");
  });
  it("msgReajusteAntesDeUmAno formata MM/AAAA", () => {
    expect(msgReajusteAntesDeUmAno("2027-01-01")).toBe("Reajuste só é permitido a partir de 01/2027");
  });
});

describe("competenciasDoContrato", () => {
  it("15/03/2026 a 14/03/2027: 12 competências, de 2026-03 a 2027-02", () => {
    const c = competenciasDoContrato("2026-03-15", "2027-03-14");
    expect(c).toHaveLength(12);
    expect(c[0]).toBe("2026-03-01");
    expect(c.at(-1)).toBe("2027-02-01");
  });
  it("01/03/2026 a 28/02/2027: 12 competências", () => {
    expect(competenciasDoContrato("2026-03-01", "2027-02-28")).toHaveLength(12);
  });
  it("fim no dia do início do período conta o período", () => {
    expect(competenciasDoContrato("2026-03-15", "2026-04-15")).toEqual(["2026-03-01", "2026-04-01"]);
  });
  it("início no dia 31: meses curtos usam o último dia", () => {
    expect(competenciasDoContrato("2026-01-31", "2026-03-30")).toEqual(["2026-01-01", "2026-02-01"]);
    expect(competenciasDoContrato("2026-01-31", "2026-03-31")).toEqual(["2026-01-01", "2026-02-01", "2026-03-01"]);
  });
});
