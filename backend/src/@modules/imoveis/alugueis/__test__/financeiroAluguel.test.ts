import axios from "axios";
import { SinonStub, stub, useFakeTimers } from "sinon";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MSG_ALUGUEL_COM_FINANCEIRO, MSG_ALUGUEL_SEM_FINANCEIRO, MSG_ALUGUEL_VENCIDO_FINANCEIRO } from "../aluguel.entity";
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
    await fx.contaBancaria();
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
});
