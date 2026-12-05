import { stub, useFakeTimers } from "sinon";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { EnviarEmailUsecase } from "src/@modules/notificacao/email/enviarEmail.usecase";
import { VerificarPagamentoUsecase } from "src/@modules/financeiro/verificarPagamento/verificarPagamento.usecase";
import { VerificarPagamentoRepostiory } from "src/@modules/financeiro/verificarPagamento/verificarPagamentoRepository";
import { VerificarPagamentoGateway } from "src/@modules/financeiro/verificarPagamento/verificarPagamentoGateway";
import { InformarPagamentoManualUsecase } from "src/@modules/financeiro/informarPagamentoManual/informarPagamentoManual.usecase";
import { InformarPagamentoManualRepository } from "src/@modules/financeiro/informarPagamentoManual/informarPagamentoManualRepository";
import { DesfazerPagamentoManualUsecase } from "src/@modules/financeiro/desfazerPagamentoManual/desfazerPagamentoManual.usecase";
import { DesfazerPagamentoManualRepository } from "src/@modules/financeiro/desfazerPagamentoManual/desfazerPagamentoManualRepository";
import { BaixaPorFinanceiro } from "../financeiroAluguel/baixaPorFinanceiro";
import { fixturesFinanceiro } from "./financeiroFixtures";

const companyUuid = "b0b33000-0000-4000-8000-000000000a01";
const userUuid = "b0b33000-0000-4000-8000-0000000000f1";
const fx = fixturesFinanceiro(companyUuid, userUuid, "test-baixa-por-financeiro");

let hub: ConnectionHub;
let clock: any;
let gateway: VerificarPagamentoGateway;
let verificar: VerificarPagamentoUsecase;
let emailStub: any;
let gatewayStub: any;

const aluguelRow = async (uuid: string) =>
  (
    await dataSource.query(
      `SELECT pago_em::text AS pago_em, valor_pago::float8 AS valor_pago, multa_valor::float8 AS multa, juros_valor::float8 AS juros,
              desconto_valor::float8 AS desconto, forma_pagamento, local_pagamento, observacoes, financeiro_pagamento_uuid
       FROM imovel_alugueis WHERE uuid = $1`,
      [uuid],
    )
  )[0];

async function aluguelComCobranca() {
  const { aluguelUuid } = await fx.aluguel({ competencia: "2026-11-01", vencimento: "2026-11-05", valor: 1500, desconto: 5 });
  const { pagamentoUuid } = await fx.cobranca(aluguelUuid, { vencimento: "2026-11-05", bancoRef: "pay_1" });
  return { aluguelUuid, pagamentoUuid };
}

const recebido = (dataPagamento: string, valorPago: number) =>
  gatewayStub.resolves({ status: "pago", dataPagamento, dataCreditado: dataPagamento, valorPago });

describe("Baixa do aluguel pelo financeiro", () => {
  beforeAll(async () => {
    clock = useFakeTimers({ now: new Date("2026-12-01 10:00:00"), toFake: ["Date"] });
    await dataSource.initialize();
    hub = new ConnectionHub({ database: dataSource });
    gateway = new VerificarPagamentoGateway(hub);
    verificar = new VerificarPagamentoUsecase(new VerificarPagamentoRepostiory(hub), gateway);
    await fx.preparar();
  });
  beforeEach(async () => {
    await fx.limpar();
    await fx.contaBancaria("Asaas Teste");
    emailStub = stub(EnviarEmailUsecase.prototype, "execute").resolves();
    gatewayStub = stub(gateway, "verificarPagamento");
  });
  afterEach(() => {
    emailStub.restore();
    gatewayStub.restore();
  });
  afterAll(async () => {
    await fx.encerrar();
    await dataSource.destroy();
    clock.restore();
  });

  test("verificar pagamento recebido dá baixa no aluguel", async () => {
    const { aluguelUuid, pagamentoUuid } = await aluguelComCobranca();
    recebido("2026-11-05", 1425);
    await verificar.execute({ companyUuid, pagamentoUuid });
    expect(await aluguelRow(aluguelUuid)).toMatchObject({
      pago_em: "2026-11-05",
      valor_pago: 1425,
      desconto: 75,
      multa: 0,
      juros: 0,
      forma_pagamento: "boleto",
      local_pagamento: "Asaas Teste",
      observacoes: "Pago pelo financeiro",
      financeiro_pagamento_uuid: pagamentoUuid,
    });
  });

  test("observação que o aluguel já tinha é mantida; baixa do financeiro acrescenta uma linha, sem repetir ao refazer", async () => {
    const { aluguelUuid, pagamentoUuid } = await aluguelComCobranca();
    await dataSource.query(`UPDATE imovel_alugueis SET observacoes = 'Inquilino pediu recibo' WHERE uuid = $1`, [aluguelUuid]);
    recebido("2026-11-05", 1425);
    await verificar.execute({ companyUuid, pagamentoUuid });
    expect((await aluguelRow(aluguelUuid)).observacoes).toBe("Inquilino pediu recibo\nPago pelo financeiro");
    await new BaixaPorFinanceiro(hub).desfeito(companyUuid, pagamentoUuid);
    await verificar.execute({ companyUuid, pagamentoUuid });
    expect((await aluguelRow(aluguelUuid)).observacoes).toBe("Inquilino pediu recibo\nPago pelo financeiro");
  });

  test("verificar de novo não muda nada nem lança", async () => {
    const { aluguelUuid, pagamentoUuid } = await aluguelComCobranca();
    recebido("2026-11-05", 1425);
    await verificar.execute({ companyUuid, pagamentoUuid });
    const antes = await aluguelRow(aluguelUuid);
    await dataSource.query(`UPDATE financeiro_pagamentos SET status = 'pendente' WHERE uuid = $1`, [pagamentoUuid]); // força passar de novo
    await verificar.execute({ companyUuid, pagamentoUuid });
    expect(await aluguelRow(aluguelUuid)).toEqual(antes);
  });

  test("pagamento manual no financeiro dá baixa com forma null e local = descrição", async () => {
    const { aluguelUuid, pagamentoUuid } = await aluguelComCobranca();
    const manual = new InformarPagamentoManualUsecase(new InformarPagamentoManualRepository(hub));
    await manual.execute({ companyUuid, userUuid, pagamentoUuid, valorPago: 1510, pagoEm: "2026-11-10", pagoDescricao: "Depósito na conta" });
    expect(await aluguelRow(aluguelUuid)).toMatchObject({
      pago_em: "2026-11-10",
      valor_pago: 1510,
      multa: 10,
      juros: 0,
      forma_pagamento: null,
      local_pagamento: "Depósito na conta",
      financeiro_pagamento_uuid: pagamentoUuid,
    });
  });

  test("descrição longa vira local com 100 caracteres", async () => {
    const { aluguelUuid, pagamentoUuid } = await aluguelComCobranca();
    const manual = new InformarPagamentoManualUsecase(new InformarPagamentoManualRepository(hub));
    await manual.execute({ companyUuid, userUuid, pagamentoUuid, valorPago: 1500, pagoEm: "2026-11-05", pagoDescricao: "x".repeat(150) });
    expect((await aluguelRow(aluguelUuid)).local_pagamento).toHaveLength(100);
  });

  test("desfazer pagamento manual desfaz a baixa do aluguel", async () => {
    const { aluguelUuid, pagamentoUuid } = await aluguelComCobranca();
    await new InformarPagamentoManualUsecase(new InformarPagamentoManualRepository(hub)).execute({
      companyUuid,
      userUuid,
      pagamentoUuid,
      valorPago: 1500,
      pagoEm: "2026-11-05",
      pagoDescricao: "Dinheiro",
    });
    await new DesfazerPagamentoManualUsecase(new DesfazerPagamentoManualRepository(hub)).execute({ companyUuid, pagamentoUuid });
    expect(await aluguelRow(aluguelUuid)).toMatchObject({
      pago_em: null,
      valor_pago: null,
      multa: null,
      juros: null,
      desconto: null,
      forma_pagamento: null,
      local_pagamento: null,
      financeiro_pagamento_uuid: null,
    });
  });

  test("pagamento de outra origem não mexe em aluguel", async () => {
    const { aluguelUuid } = await fx.aluguel({ competencia: "2026-11-01", vencimento: "2026-11-05" });
    const { pagamentoUuid } = await fx.cobranca(aluguelUuid, { origemTipo: "eventoPedido", bancoRef: "pay_2" });
    recebido("2026-11-05", 1500);
    await verificar.execute({ companyUuid, pagamentoUuid });
    expect((await aluguelRow(aluguelUuid)).pago_em).toBeNull();
  });

  test("aluguel já pago à mão: verificar não lança e não sobrescreve", async () => {
    const { aluguelUuid, pagamentoUuid } = await aluguelComCobranca();
    await dataSource.query(`UPDATE imovel_alugueis SET pago_em = '2026-11-03', valor_pago = 1500, forma_pagamento = 'dinheiro' WHERE uuid = $1`, [
      aluguelUuid,
    ]);
    recebido("2026-11-05", 1425);
    await verificar.execute({ companyUuid, pagamentoUuid });
    expect(await aluguelRow(aluguelUuid)).toMatchObject({
      pago_em: "2026-11-03",
      valor_pago: 1500,
      forma_pagamento: "dinheiro",
      financeiro_pagamento_uuid: null,
    });
  });
});
