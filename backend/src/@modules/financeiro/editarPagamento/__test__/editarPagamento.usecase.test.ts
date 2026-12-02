import { randomUUID } from "crypto";
import { stub } from "sinon";
import { QueryRunner } from "typeorm";
import dataSource from "src/@infra/database/datasource";
import { ApiDate } from "src/@modules/shared/apiDate";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { EditarPagamentoRepository } from "../editarPagamentoRepository";
import { EditarPagamentoUsecase } from "../editarPagamento.usecase";

const companyUuid = randomUUID();
const vencimento = ApiDate.addDay(ApiDate.now(), 10, "YYYY-MM-DD");

// Cada teste roda em uma transação desfeita no final; o gateway é sempre falso.
let transacao: QueryRunner;
let usecase: EditarPagamentoUsecase;
const put = stub();

async function inserir(input: { forma?: string; status?: string; bancoRef?: string | null } = {}) {
  const cobrancaUuid = randomUUID();
  const pagamentoUuid = randomUUID();
  await transacao.query(`INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, valor) VALUES ($1, $2, $2, 300)`, [cobrancaUuid, companyUuid]);
  await transacao.query(
    `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, status, banco_ref, link_boleto)
     VALUES ($1, $2, $2, $3, $4, '2026-01-10', 100, $5, $6, 'link-antigo')`,
    [pagamentoUuid, companyUuid, cobrancaUuid, input.forma ?? "boleto", input.status ?? "PENDING", input.bancoRef === undefined ? "pay_001" : input.bancoRef],
  );
  return pagamentoUuid;
}

async function buscar(pagamentoUuid: string) {
  const [linha] = await transacao.query(
    `SELECT p.valor, p.vencimento, p.link_boleto, p.nosso_numero, p.valor_com_desc_gateway, p.status, c.valor::float8 total
     FROM financeiro_pagamentos p INNER JOIN financeiro_cobrancas c ON c.uuid = p.cobanca_uuid
     WHERE p.uuid = $1`,
    [pagamentoUuid],
  );
  return linha;
}

const editar = (pagamentoUuid: string, input = {}) => usecase.execute({ companyUuid, pagamentoUuid, valor: 120.5, vencimento, ...input });

describe("Deve testar EditarPagamentoUsecase", () => {
  beforeAll(async () => {
    await dataSource.initialize();
  });
  beforeEach(async () => {
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    usecase = new EditarPagamentoUsecase(new EditarPagamentoRepository(new ConnectionHub({ database, http: { put } as any })));
    await transacao.query(`INSERT INTO financeiro_contas_bancarias (company_uuid, chave_api, status, ambiente) VALUES ($1, 'CHAVE_TESTE', 'ativo', 'HOMOLOG')`, [
      companyUuid,
    ]);
    put.reset();
    put.resolves({ data: { netValue: 119, nossoNumero: "999", bankSlipUrl: "link-novo", status: "PENDING" } });
  });
  afterEach(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
  });
  afterAll(async () => {
    await dataSource.destroy();
  });

  test("Deve editar o boleto no gateway e no sistema, ajustando o total da cobrança", async () => {
    const uuid = await inserir();
    await editar(uuid);

    const [url, body, config] = put.firstCall.args;
    expect(url).toBe("https://api-sandbox.asaas.com/v3/payments/pay_001");
    expect(body).toEqual({ billingType: "BOLETO", value: 120.5, dueDate: vencimento });
    expect(config.headers.access_token).toBe("CHAVE_TESTE");
    expect(await buscar(uuid)).toEqual({
      valor: 120.5,
      vencimento,
      link_boleto: "link-novo",
      nosso_numero: "999",
      valor_com_desc_gateway: 119,
      status: "PENDING",
      total: 320.5,
    });
  });

  test("Boleto vencido volta a ficar em aberto conforme o gateway", async () => {
    const uuid = await inserir({ status: "OVERDUE" });
    await editar(uuid);
    expect((await buscar(uuid)).status).toBe("PENDING");
  });

  test("Não deve chamar o gateway quando não for boleto emitido", async () => {
    const cartao = await inserir({ forma: "cartaoCredito", status: "pendente", bancoRef: null });
    const semRef = await inserir({ bancoRef: null });
    await editar(cartao);
    await editar(semRef);
    expect(put.called).toBe(false);
    expect(await buscar(cartao)).toMatchObject({ valor: 120.5, vencimento, total: 320.5, link_boleto: "link-antigo" });
  });

  test("Não deve alterar o sistema se o gateway recusar, e deve informar o motivo com status 400", async () => {
    const uuid = await inserir();
    put.rejects({ response: { status: 401, data: { errors: [{ code: "x", description: "Cobrança já recebida" }] } } });
    await expect(editar(uuid)).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining("Cobrança já recebida") });
    expect(await buscar(uuid)).toMatchObject({ valor: 100, vencimento: "2026-01-10", total: 300 });
  });

  test("Não deve editar pagamento pago, confirmado ou cancelado", async () => {
    for (const status of ["pago", "CONFIRMED", "RECEIVED", "cancelado"]) {
      await expect(editar(await inserir({ status }))).rejects.toThrow("em aberto");
    }
    expect(put.called).toBe(false);
  });

  test("Não deve aceitar valor ou vencimento inválidos nem pagamento de outra empresa", async () => {
    const uuid = await inserir();
    await expect(editar(uuid, { valor: 0 })).rejects.toThrow("maior que zero");
    await expect(editar(uuid, { valor: "abc" })).rejects.toThrow("maior que zero");
    await expect(editar(uuid, { vencimento: "10/12/2099" })).rejects.toThrow("inválida");
    await expect(editar(uuid, { vencimento: "2026-01-01" })).rejects.toThrow("anterior a hoje");
    await expect(editar(uuid, { companyUuid: randomUUID() })).rejects.toThrow("não encontrado");
    expect(put.called).toBe(false);
  });
});
