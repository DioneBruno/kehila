import { AlugueisController } from "../alugueis.controller";
import { ContratosController } from "../contratos.controller";

const EMPRESA = "11111111-1111-4111-8111-111111111111";
const OUTRA = "22222222-2222-4222-8222-222222222222";
const ALUGUEL = "33333333-3333-4333-8333-333333333333";
const USUARIO = "44444444-4444-4444-8444-444444444444";

function montar() {
  const q = {
    listarAlugueis: jest.fn().mockResolvedValue({ data: [], total: 0, totalValor: 0, totalPago: 0, totalAtualizadoEmAberto: 0 }),
    buscarAluguel: jest.fn().mockResolvedValue(null),
    alugueisAtrasados: jest.fn().mockResolvedValue([]),
  };
  const gerar = {
    emLote: jest.fn().mockResolvedValue({ criados: 1, existentes: 0 }),
    porContrato: jest.fn().mockResolvedValue({ uuid: "x", criado: true }),
  };
  const pagamento = { calcular: jest.fn().mockResolvedValue({}), registrar: jest.fn().mockResolvedValue({}), desfazer: jest.fn() };
  const alterar = { execute: jest.fn() };
  const deletar = { execute: jest.fn() };
  const financeiro = { gerar: jest.fn().mockResolvedValue({ linkBoleto: "l" }), cancelar: jest.fn() };
  const ctrl = new AlugueisController(q as any, gerar as any, pagamento as any, alterar as any, deletar as any, financeiro as any);
  const reajuste = { execute: jest.fn().mockResolvedValue({ eventoUuid: "e" }) };
  const contratos = new ContratosController(q as any, {} as any, {} as any, {} as any, gerar as any, reajuste as any);
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  return { ctrl, contratos, q, gerar, pagamento, alterar, deletar, reajuste, financeiro, res };
}

const req = { companyUuid: EMPRESA, userUuid: USUARIO };

describe("AlugueisController: tenant e uuid vêm de req/params, nunca do corpo", () => {
  test("gerar e cancelar financeiro usam empresa e usuário do req", async () => {
    const { ctrl, financeiro, res } = montar();
    await ctrl.gerarFinanceiro(req, ALUGUEL, res);
    expect(financeiro.gerar.mock.calls[0][0]).toMatchObject({ companyUuid: EMPRESA, userUuid: USUARIO, uuid: ALUGUEL });
    expect(res.status).toHaveBeenCalledWith(201);
    await ctrl.cancelarFinanceiro(req, ALUGUEL, res);
    expect(financeiro.cancelar.mock.calls[0][0]).toEqual({ companyUuid: EMPRESA, uuid: ALUGUEL });
  });

  test("gerar ignora companyUuid e hoje do corpo", async () => {
    const { ctrl, gerar, res } = montar();
    await ctrl.gerar(req, { mesVencimento: "2026-11", companyUuid: OUTRA, hoje: "2000-01-01" }, res);
    const input = gerar.emLote.mock.calls[0][0];
    expect(input.companyUuid).toBe(EMPRESA);
    expect(input.userUuid).toBe(USUARIO);
    expect(input.hoje).not.toBe("2000-01-01");
    expect(input.mesVencimento).toBe("2026-11");
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test("pagamento usa uuid da rota, não do corpo", async () => {
    const { ctrl, pagamento, res } = montar();
    await ctrl.registrarPagamento(req, ALUGUEL, { companyUuid: OUTRA, uuid: OUTRA, hoje: "2000-01-01", pagoEm: "2026-01-01" }, res);
    const input = pagamento.registrar.mock.calls[0][0];
    expect(input).toMatchObject({ companyUuid: EMPRESA, uuid: ALUGUEL, pagoEm: "2026-01-01" });
    expect(input.hoje).not.toBe("2000-01-01");
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test("alterar ignora companyUuid e uuid do corpo", async () => {
    const { ctrl, alterar, res } = montar();
    await ctrl.alterar(req, ALUGUEL, { valor: 10, companyUuid: OUTRA, uuid: OUTRA }, res);
    expect(alterar.execute.mock.calls[0][0]).toMatchObject({ companyUuid: EMPRESA, uuid: ALUGUEL, valor: 10 });
  });

  test("cálculo repassa pagoEm da query", async () => {
    const { ctrl, pagamento, res } = montar();
    await ctrl.calcular(req, ALUGUEL, "2026-11-30", res);
    expect(pagamento.calcular.mock.calls[0][0]).toMatchObject({ companyUuid: EMPRESA, uuid: ALUGUEL, pagoEm: "2026-11-30" });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test("reajuste repassa userUuid do req e ignora companyUuid do corpo", async () => {
    const { contratos, reajuste, res } = montar();
    await contratos.reajustar(req, ALUGUEL, { percentual: 5, data: "2026-11-01", companyUuid: OUTRA, userUuid: OUTRA }, res);
    expect(reajuste.execute.mock.calls[0][0]).toMatchObject({
      companyUuid: EMPRESA,
      userUuid: USUARIO,
      contratoUuid: ALUGUEL,
      percentual: 5,
      data: "2026-11-01",
    });
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test("POST contrato/alugueis: 201 se criou, 200 se já existia", async () => {
    const { contratos, gerar, res } = montar();
    await contratos.gerarAluguel(req, ALUGUEL, { competencia: "2026-11" }, res);
    expect(gerar.porContrato.mock.calls[0][0]).toMatchObject({
      companyUuid: EMPRESA,
      userUuid: USUARIO,
      contratoUuid: ALUGUEL,
      competencia: "2026-11",
    });
    expect(res.status).toHaveBeenLastCalledWith(201);
    gerar.porContrato.mockResolvedValue({ uuid: "x", criado: false });
    await contratos.gerarAluguel(req, ALUGUEL, { competencia: "2026-11" }, res);
    expect(res.status).toHaveBeenLastCalledWith(200);
  });
});

describe("AlugueisController: listagem", () => {
  const listar = (ctrl: AlugueisController, res: any, f: Record<string, any>) =>
    ctrl.listar(
      req,
      f.situacao,
      f.competencia,
      f.contratoUuid,
      f.inquilinoUuid,
      f.imovelUuid,
      f.proprietarioUuid,
      f.vencimentoDe,
      f.vencimentoAte,
      f.busca,
      f.pagina,
      f.porPagina,
      f.ordem,
      res,
    );

  test.each([
    [{ situacao: "xyz" }, 400],
    [{ situacao: ["pago", "atrasado"] }, 400],
    [{ competencia: "2026-13" }, 400],
    [{ vencimentoDe: "2026-02-30" }, 400],
    [{ vencimentoAte: "ontem" }, 400],
    [{ ordem: "aleatoria" }, 400],
    [{ ordem: ["recentes", "recentes"] }, 400],
    [{ contratoUuid: "nao-uuid" }, 404],
    [{ inquilinoUuid: "nao-uuid" }, 404],
  ])("%j -> %i", async (filtro, status) => {
    const { ctrl, q, res } = montar();
    await expect(listar(ctrl, res, filtro)).rejects.toMatchObject({ statusCode: status });
    expect(q.listarAlugueis).not.toHaveBeenCalled();
  });

  test("filtros válidos passam, competência é normalizada e porPagina limitado a 100", async () => {
    const { ctrl, q, res } = montar();
    await listar(ctrl, res, { situacao: "atrasado", competencia: "2026-11", contratoUuid: ALUGUEL, porPagina: "500" });
    const [empresa, filtro] = q.listarAlugueis.mock.calls[0];
    expect(empresa).toBe(EMPRESA);
    expect(filtro).toMatchObject({ situacao: "atrasado", competencia: "2026-11-01", contratoUuid: ALUGUEL, pagina: 1, porPagina: 100 });
    expect(res.json).toHaveBeenCalledWith({ success: true, data: [], meta: expect.objectContaining({ total: 0, totalAtualizadoEmAberto: 0 }) });
  });

  test("ordem recentes passa ao filtro; ausente fica indefinida", async () => {
    const { ctrl, q, res } = montar();
    await listar(ctrl, res, { ordem: "recentes" });
    await listar(ctrl, res, {});
    expect(q.listarAlugueis.mock.calls[0][1].ordem).toBe("recentes");
    expect(q.listarAlugueis.mock.calls[1][1].ordem).toBeUndefined();
  });

  test("atrasados com uuid inválido -> 404", async () => {
    const { ctrl, res } = montar();
    await expect(ctrl.atrasados(req, "x", "", res)).rejects.toMatchObject({ statusCode: 404 });
  });

  test("detalhe inexistente -> 404", async () => {
    const { ctrl, res } = montar();
    await expect(ctrl.detalhar(req, ALUGUEL, res)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("AlugueisController: perfil", () => {
  test("DELETE sem ser admin -> 403 e não chama o use case", async () => {
    const { ctrl, deletar, res } = montar();
    await expect(ctrl.excluir({ companyUuid: EMPRESA, userPosition: "gerente" }, ALUGUEL, res)).rejects.toMatchObject({ statusCode: 403 });
    expect(deletar.execute).not.toHaveBeenCalled();
    await ctrl.excluir({ companyUuid: EMPRESA, userPosition: "admin" }, ALUGUEL, res);
    expect(deletar.execute).toHaveBeenCalledWith({ companyUuid: EMPRESA, uuid: ALUGUEL });
  });
});

describe("AlugueisController: ordem das rotas", () => {
  test("atrasados e gerar são declarados antes de :uuid", () => {
    const nomes = Object.getOwnPropertyNames(AlugueisController.prototype);
    expect(nomes.indexOf("atrasados")).toBeLessThan(nomes.indexOf("detalhar"));
    expect(nomes.indexOf("gerar")).toBeLessThan(nomes.indexOf("detalhar"));
  });
});
