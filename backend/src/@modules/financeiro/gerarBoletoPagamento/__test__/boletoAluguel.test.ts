import axios from "axios";
import { SinonStub, stub, useFakeTimers } from "sinon";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { fixturesFinanceiro } from "src/@modules/imoveis/alugueis/__test__/financeiroFixtures";
import { GerarBoletoPagamentoUsecase } from "../gerarBoletoPagamento.usecase";
import { GerarBoletoPagamentoRepository } from "../gerarBoletoPagamentoRepository";

const companyUuid = "b0b31000-0000-4000-8000-000000000a01";
const userUuid = "b0b31000-0000-4000-8000-0000000000f1";
const fx = fixturesFinanceiro(companyUuid, userUuid, "test-boleto-aluguel");

let repo: GerarBoletoPagamentoRepository;
let clock: any;
let getStub: SinonStub;
let postStub: SinonStub;
let contaBancariaUuid: string;

async function gerarBoleto(pagamentoUuid: string) {
  await new GerarBoletoPagamentoUsecase(repo).execute({ companyUuid, pagamentoUuid });
  return postStub.firstCall.args[1];
}

describe("Boleto de aluguel leva as regras do aluguel", () => {
  beforeAll(async () => {
    clock = useFakeTimers({ now: new Date("2026-07-05 01:00:00"), toFake: ["Date"] });
    await dataSource.initialize();
    repo = new GerarBoletoPagamentoRepository(new ConnectionHub({ database: dataSource, http: axios.create() }));
    await fx.preparar();
  });
  beforeEach(async () => {
    await fx.limpar();
    contaBancariaUuid = await fx.contaBancaria();
    const http = repo.connectionHub.http as any;
    getStub = stub(http, "get").resolves({ data: { data: [{ id: "cus_1" }] } });
    postStub = stub(http, "post").resolves({
      data: { id: "pay_1", nossoNumero: "1", bankSlipUrl: "url1", dueDate: "2026-07-10", value: 1500, netValue: 1498 },
    });
  });
  afterEach(() => {
    getStub.restore();
    postStub.restore();
  });
  afterAll(async () => {
    await fx.encerrar();
    await dataSource.destroy();
    clock.restore();
  });

  test("boleto de aluguel envia desconto fixo, multa e juros", async () => {
    const { aluguelUuid } = await fx.aluguel({ descontoTipo: "valor", desconto: 100 });
    const { pagamentoUuid } = await fx.cobranca(aluguelUuid, { contaBancariaUuid });
    const corpo = await gerarBoleto(pagamentoUuid);
    expect(postStub.firstCall.args[0]).toContain("v3/payments");
    expect(corpo.discount).toEqual({ value: 100, dueDateLimitDays: 0, type: "FIXED" });
    expect(corpo.fine).toEqual({ value: 2, type: "PERCENTAGE" });
    expect(corpo.interest).toEqual({ value: 1 });
    expect(corpo.dueDate).toBe("2026-07-10");
    expect(corpo.description).toContain("Aluguel 07/2026");
  });

  test("desconto percentual vai como PERCENTAGE", async () => {
    const { aluguelUuid } = await fx.aluguel({ descontoTipo: "percentual", desconto: 5 });
    const { pagamentoUuid } = await fx.cobranca(aluguelUuid, { contaBancariaUuid });
    const corpo = await gerarBoleto(pagamentoUuid);
    expect(corpo.discount).toEqual({ value: 5, dueDateLimitDays: 0, type: "PERCENTAGE" });
  });

  test("sem desconto não envia discount", async () => {
    const { aluguelUuid } = await fx.aluguel({ desconto: null });
    const { pagamentoUuid } = await fx.cobranca(aluguelUuid, { contaBancariaUuid });
    const corpo = await gerarBoleto(pagamentoUuid);
    expect(corpo).not.toHaveProperty("discount");
    expect(corpo.fine).toEqual({ value: 2, type: "PERCENTAGE" });
  });

  test("pagamento de evento não recebe encargos", async () => {
    const { aluguelUuid } = await fx.aluguel();
    const { pagamentoUuid } = await fx.cobranca(aluguelUuid, { origemTipo: "eventoPedido", contaBancariaUuid });
    const corpo = await gerarBoleto(pagamentoUuid);
    expect(corpo).not.toHaveProperty("discount");
    expect(corpo).not.toHaveProperty("fine");
    expect(corpo).not.toHaveProperty("interest");
    expect(corpo.description).toBe("Breve descrição para a cobrança");
  });
});
