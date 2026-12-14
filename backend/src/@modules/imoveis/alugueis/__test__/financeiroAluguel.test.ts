import axios from "axios";
import { SinonStub, stub, useFakeTimers } from "sinon";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import {
  MSG_ALUGUEL_COM_FINANCEIRO,
  MSG_ALUGUEL_SEM_FINANCEIRO,
  MSG_ALUGUEL_VENCIDO_FINANCEIRO,
  MSG_BAIXA_PELO_FINANCEIRO,
  MSG_BOLETO_JA_PAGO,
  MSG_CANCELE_FINANCEIRO,
} from "../aluguel.entity";
import { PagamentoAluguelUsecase } from "../pagamentoAluguel/pagamentoAluguel.usecase";
import { PagamentoAluguelRepository } from "../pagamentoAluguel/pagamentoAluguelRepository";
import { AlterarAluguelUsecase } from "../alterarAluguel/alterarAluguel.usecase";
import { AlterarAluguelRepository } from "../alterarAluguel/alterarAluguelRepository";
import { DeletarAluguelUsecase } from "../deletarAluguel/deletarAluguel.usecase";
import { DeletarAluguelRepository } from "../deletarAluguel/deletarAluguelRepository";
import { GerarAlugueisUsecase } from "../gerarAlugueis/gerarAlugueis.usecase";
import { GerarAlugueisRepository } from "../gerarAlugueis/gerarAlugueisRepository";
import { AplicarReajusteUsecase } from "../../contratos/aplicarReajuste/aplicarReajuste.usecase";
import { AplicarReajusteRepository } from "../../contratos/aplicarReajuste/aplicarReajusteRepository";
import { RegistrarEventoContratoUsecase } from "../../contratos/registrarEventoContrato/registrarEventoContrato.usecase";
import { RegistrarEventoContratoRepository } from "../../contratos/registrarEventoContrato/registrarEventoContratoRepository";
import { FinanceiroAluguelUsecase } from "../financeiroAluguel/financeiroAluguel.usecase";
import { FinanceiroAluguelRepository } from "../financeiroAluguel/financeiroAluguelRepository";
import { erro, fixturesFinanceiro } from "./financeiroFixtures";

const companyUuid = "b0b32000-0000-4000-8000-000000000a01";
const outraEmpresa = "b0b32000-0000-4000-8000-000000000b01";
const userUuid = "b0b32000-0000-4000-8000-0000000000f1";
const HOJE = "2026-07-05";
const fx = fixturesFinanceiro(companyUuid, userUuid, "test-financeiro-aluguel");

let hub: ConnectionHub;
let financeiro: FinanceiroAluguelUsecase;
let clock: any;
let getStub: SinonStub;
let postStub: SinonStub;
let deleteStub: SinonStub;

const linhasDaOrigem = async (aluguelUuid: string) =>
  dataSource.query(
    `SELECT c.uuid AS cobranca, c.deleted_at AS cobranca_excluida, c.valor::float8 AS valor, c.pagador_documento, c.pagamentos_quantidade,
            p.uuid AS pagamento, p.deleted_at AS pagamento_excluido, p.forma_pagamento, p.vencimento, p.link_boleto, p.banco_ref
     FROM financeiro_cobrancas c LEFT JOIN financeiro_pagamentos p ON p.cobanca_uuid = c.uuid
     WHERE c.origem_tipo = 'imovelAluguel' AND c.origem_uuid = $1`,
    [aluguelUuid],
  );

const gerar = (uuid: string, company = companyUuid) => financeiro.gerar({ companyUuid: company, userUuid, uuid, hoje: HOJE });

let contaBancariaUuid: string;

describe("Gerar financeiro do aluguel", () => {
  beforeAll(async () => {
    clock = useFakeTimers({ now: new Date("2026-07-05 01:00:00"), toFake: ["Date"] });
    await dataSource.initialize();
    hub = new ConnectionHub({ database: dataSource, http: axios.create() });
    financeiro = new FinanceiroAluguelUsecase(new FinanceiroAluguelRepository(hub));
    await fx.preparar();
  });
  beforeEach(async () => {
    await fx.limpar();
    contaBancariaUuid = await fx.contaBancaria();
    const http = hub.http as any;
    getStub = stub(http, "get").callsFake((url: string) => {
      if (url.includes("v3/customers")) return Promise.resolve({ data: { data: [{ id: "cus_1" }] } });
      return Promise.resolve({ data: { status: "PENDING" } });
    });
    postStub = stub(http, "post").resolves({
      data: { id: "pay_1", nossoNumero: "1", bankSlipUrl: "https://boleto/1", value: 1500, netValue: 1498 },
    });
    deleteStub = stub(http, "delete").resolves({ data: { deleted: true } });
  });
  afterEach(() => {
    getStub.restore();
    postStub.restore();
    deleteStub.restore();
  });
  afterAll(async () => {
    await fx.encerrar();
    await dataSource.destroy();
    clock.restore();
  });

  test("gera cobrança imovelAluguel com 1 pagamento e boleto", async () => {
    const { aluguelUuid, inquilinoDocumento } = await fx.aluguel();
    const r = await gerar(aluguelUuid);
    expect(r.linkBoleto).toBe("https://boleto/1");
    const [linha] = await linhasDaOrigem(aluguelUuid);
    expect(linha).toMatchObject({
      valor: 1500,
      pagador_documento: inquilinoDocumento,
      pagamentos_quantidade: 1,
      forma_pagamento: "boleto",
      vencimento: "2026-07-10",
      link_boleto: "https://boleto/1",
      banco_ref: "pay_1",
      cobranca_excluida: null,
    });
    expect(r).toMatchObject({ cobrancaUuid: linha.cobranca, pagamentoUuid: linha.pagamento });
    const [pagamento] = await dataSource.query(`SELECT conta_bancaria_uuid FROM financeiro_pagamentos WHERE uuid = $1`, [linha.pagamento]);
    expect(pagamento.conta_bancaria_uuid).toBe(contaBancariaUuid);
  });

  test("segunda geração -> 409", async () => {
    const { aluguelUuid } = await fx.aluguel();
    await gerar(aluguelUuid);
    const e = await erro(gerar(aluguelUuid));
    expect(e).toMatchObject({ message: MSG_ALUGUEL_COM_FINANCEIRO, statusCode: 409 });
  });

  test("aluguel pago -> 409", async () => {
    const { aluguelUuid } = await fx.aluguel();
    await dataSource.query(`UPDATE imovel_alugueis SET pago_em = '2026-07-01', valor_pago = 1500 WHERE uuid = $1`, [aluguelUuid]);
    expect((await erro(gerar(aluguelUuid))).statusCode).toBe(409);
  });

  test("vencimento antes de hoje -> 400", async () => {
    const { aluguelUuid } = await fx.aluguel({ vencimento: "2026-07-04" });
    expect(await erro(gerar(aluguelUuid))).toMatchObject({ message: MSG_ALUGUEL_VENCIDO_FINANCEIRO, statusCode: 400 });
  });

  test("outra empresa -> 404", async () => {
    const { aluguelUuid } = await fx.aluguel();
    expect((await erro(gerar(aluguelUuid, outraEmpresa))).statusCode).toBe(404);
  });

  test("gateway recusa -> nada gravado", async () => {
    postStub.rejects({ response: { data: { errors: [{ description: "CPF inválido" }] } } });
    const { aluguelUuid } = await fx.aluguel();
    const e = await erro(gerar(aluguelUuid));
    expect(e.message).toContain("CPF inválido");
    expect(e.statusCode).toBe(400);
    expect(await linhasDaOrigem(aluguelUuid)).toHaveLength(0);
  });

  test("sem conta bancária ativa -> 400 e nada gravado", async () => {
    await dataSource.query(`DELETE FROM financeiro_contas_bancarias WHERE company_uuid = $1`, [companyUuid]);
    const { aluguelUuid } = await fx.aluguel();
    expect(await erro(gerar(aluguelUuid))).toMatchObject({ message: "Conta bancária não encontrada", statusCode: 400 });
    expect(await linhasDaOrigem(aluguelUuid)).toHaveLength(0);
  });

  test("cancelar remove pagamento e cobrança e cancela o boleto", async () => {
    const { aluguelUuid } = await fx.aluguel();
    await gerar(aluguelUuid);
    await financeiro.cancelar({ companyUuid, uuid: aluguelUuid });
    expect(deleteStub.firstCall.args[0]).toContain("v3/payments/pay_1");
    const [linha] = await linhasDaOrigem(aluguelUuid);
    expect(linha.cobranca_excluida).not.toBeNull();
    expect(linha.pagamento_excluido).not.toBeNull();
    // pode gerar de novo
    await gerar(aluguelUuid);
    expect((await linhasDaOrigem(aluguelUuid)).filter((l: any) => !l.cobranca_excluida)).toHaveLength(1);
  });

  test("cancelar sem financeiro -> 404", async () => {
    const { aluguelUuid } = await fx.aluguel();
    expect(await erro(financeiro.cancelar({ companyUuid, uuid: aluguelUuid }))).toMatchObject({
      message: MSG_ALUGUEL_SEM_FINANCEIRO,
      statusCode: 404,
    });
  });

  describe("com financeiro ativo", () => {
    const aluguelRow = async (uuid: string) =>
      (
        await dataSource.query(
          `SELECT pago_em::text AS pago_em, valor::float8 AS valor, vencimento::text AS vencimento, deleted_at, financeiro_pagamento_uuid
           FROM imovel_alugueis WHERE uuid = $1`,
          [uuid],
        )
      )[0];
    const comFinanceiro = async (o: Parameters<typeof fx.aluguel>[0] = {}) => {
      const a = await fx.aluguel(o);
      await gerar(a.aluguelUuid);
      return a;
    };
    const pagamentoAluguel = () => new PagamentoAluguelUsecase(new PagamentoAluguelRepository(hub));

    test("baixa direta cancela o boleto e registra a baixa", async () => {
      const { aluguelUuid } = await comFinanceiro();
      await pagamentoAluguel().registrar({ companyUuid, uuid: aluguelUuid, hoje: HOJE, pagoEm: HOJE, formaPagamento: "dinheiro" });
      expect(deleteStub.called).toBe(true);
      const [linha] = await linhasDaOrigem(aluguelUuid);
      expect(linha.cobranca_excluida).not.toBeNull();
      expect(linha.pagamento_excluido).not.toBeNull();
      expect(await aluguelRow(aluguelUuid)).toMatchObject({ pago_em: HOJE, financeiro_pagamento_uuid: null });
    });

    test("baixa direta com boleto já pago no Asaas -> erro e aluguel em aberto", async () => {
      const { aluguelUuid } = await comFinanceiro();
      getStub.callsFake((url: string) =>
        Promise.resolve(url.includes("v3/customers") ? { data: { data: [{ id: "cus_1" }] } } : { data: { status: "RECEIVED" } }),
      );
      const e = await erro(pagamentoAluguel().registrar({ companyUuid, uuid: aluguelUuid, hoje: HOJE, pagoEm: HOJE, formaPagamento: "dinheiro" }));
      expect(e).toMatchObject({ message: MSG_BOLETO_JA_PAGO, statusCode: 409 });
      expect((await aluguelRow(aluguelUuid)).pago_em).toBeNull();
      expect((await linhasDaOrigem(aluguelUuid))[0].cobranca_excluida).toBeNull();
    });

    test("desfazer pelo aluguel uma baixa do financeiro -> 409", async () => {
      const { aluguelUuid } = await comFinanceiro();
      const [linha] = await linhasDaOrigem(aluguelUuid);
      await dataSource.query(`UPDATE imovel_alugueis SET pago_em = $2, valor_pago = 1500, financeiro_pagamento_uuid = $3 WHERE uuid = $1`, [
        aluguelUuid,
        HOJE,
        linha.pagamento,
      ]);
      expect(await erro(pagamentoAluguel().desfazer({ companyUuid, uuid: aluguelUuid }))).toMatchObject({
        message: MSG_BAIXA_PELO_FINANCEIRO,
        statusCode: 409,
      });
    });

    test("alterar valor ou vencimento -> 409; observações funciona", async () => {
      const { aluguelUuid } = await comFinanceiro();
      const alterar = new AlterarAluguelUsecase(new AlterarAluguelRepository(hub));
      expect(await erro(alterar.execute({ companyUuid, uuid: aluguelUuid, valor: 1600 }))).toMatchObject({
        message: MSG_CANCELE_FINANCEIRO,
        statusCode: 409,
      });
      expect((await erro(alterar.execute({ companyUuid, uuid: aluguelUuid, vencimento: "2026-07-20" }))).message).toBe(MSG_CANCELE_FINANCEIRO);
      await alterar.execute({ companyUuid, uuid: aluguelUuid, observacoes: "ok" });
    });

    test("excluir -> 409", async () => {
      const { aluguelUuid } = await comFinanceiro();
      const deletar = new DeletarAluguelUsecase(new DeletarAluguelRepository(hub));
      expect(await erro(deletar.execute({ companyUuid, uuid: aluguelUuid }))).toMatchObject({ message: MSG_CANCELE_FINANCEIRO, statusCode: 409 });
      expect((await aluguelRow(aluguelUuid)).deleted_at).toBeNull();
    });

    test("recalcular a vencer pula o aluguel com financeiro", async () => {
      const { aluguelUuid, contratoUuid } = await comFinanceiro({ competencia: "2026-08-01", vencimento: "2026-08-10" });
      await dataSource.query(`UPDATE imovel_contratos SET dia_vencimento = 20 WHERE uuid = $1`, [contratoUuid]);
      const r = await new GerarAlugueisUsecase(new GerarAlugueisRepository(hub)).recalcularAVencer({ companyUuid, hoje: HOJE, contratoUuid });
      expect(r).toEqual({ atualizados: 0, aVencer: 0, comFinanceiro: 1 });
      expect((await aluguelRow(aluguelUuid)).vencimento).toBe("2026-08-10");
    });

    test("reajuste não muda o valor do aluguel com financeiro", async () => {
      const { aluguelUuid, contratoUuid } = await comFinanceiro({
        competencia: "2026-08-01",
        vencimento: "2026-08-10",
        contratoInicio: "2025-07-01",
      });
      await new AplicarReajusteUsecase(new AplicarReajusteRepository(hub)).execute({
        companyUuid,
        userUuid,
        hoje: HOJE,
        contratoUuid,
        percentual: 10,
        data: "2026-07-01",
      });
      expect((await aluguelRow(aluguelUuid)).valor).toBe(1500);
    });

    test("aditivo não muda o valor do aluguel com financeiro", async () => {
      const { aluguelUuid, contratoUuid } = await comFinanceiro({ competencia: "2026-08-01", vencimento: "2026-08-10" });
      await new RegistrarEventoContratoUsecase(new RegistrarEventoContratoRepository(hub)).execute({
        companyUuid,
        userUuid,
        contratoUuid,
        tipo: "aditivo",
        data: "2026-07-05",
        descricao: "Aditivo",
        valorNovo: 1800,
      });
      expect((await aluguelRow(aluguelUuid)).valor).toBe(1500);
    });

    test("rescisão com aluguel futuro com financeiro -> 409 com a competência; nada excluído", async () => {
      const { aluguelUuid, contratoUuid } = await comFinanceiro({ competencia: "2026-08-01", vencimento: "2026-08-10" });
      const e = await erro(
        new RegistrarEventoContratoUsecase(new RegistrarEventoContratoRepository(hub)).execute({
          companyUuid,
          userUuid,
          contratoUuid,
          tipo: "rescisao",
          data: "2026-07-05",
          descricao: "Rescisão",
        }),
      );
      expect(e.statusCode).toBe(409);
      expect(e.message).toContain("08/2026");
      expect((await aluguelRow(aluguelUuid)).deleted_at).toBeNull();
      const [c] = await dataSource.query(`SELECT status FROM imovel_contratos WHERE uuid = $1`, [contratoUuid]);
      expect(c.status).toBe("vigente");
    });
  });
});
