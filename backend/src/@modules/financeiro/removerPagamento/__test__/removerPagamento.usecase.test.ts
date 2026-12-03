import { randomUUID } from "crypto";
import { stub } from "sinon";
import { QueryRunner } from "typeorm";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { RemoverPagamentoRepository } from "../removerPagamentoRepository";
import { RemoverPagamentoUsecase } from "../removerPagamento.usecase";

const companyUuid = randomUUID();

// Cada teste roda em uma transação desfeita no final; o gateway é sempre falso.
let transacao: QueryRunner;
let usecase: RemoverPagamentoUsecase;
let cobrancaUuid: string;
const get = stub();
const del = stub();

async function inserir(input: { forma?: string; status?: string; bancoRef?: string | null; valor?: number } = {}) {
  const pagamentoUuid = randomUUID();
  await transacao.query(
    `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, status, banco_ref)
     VALUES ($1, $2, $2, $3, $4, '2026-01-10', $5, $6, $7)`,
    [
      pagamentoUuid,
      companyUuid,
      cobrancaUuid,
      input.forma ?? "boleto",
      input.valor ?? 100,
      input.status ?? "PENDING",
      input.bancoRef === undefined ? "pay_001" : input.bancoRef,
    ],
  );
  return pagamentoUuid;
}

async function buscar(pagamentoUuid: string) {
  const [linha] = await transacao.query(
    `SELECT p.deleted_at IS NOT NULL removido, c.valor::float8 total
     FROM financeiro_pagamentos p INNER JOIN financeiro_cobrancas c ON c.uuid = p.cobanca_uuid
     WHERE p.uuid = $1`,
    [pagamentoUuid],
  );
  return linha as { removido: boolean; total: number };
}

const remover = (pagamentoUuid: string, input = {}) => usecase.execute({ companyUuid, pagamentoUuid, ...input });

describe("Deve testar RemoverPagamentoUsecase", () => {
  beforeAll(async () => {
    await dataSource.initialize();
  });
  beforeEach(async () => {
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    usecase = new RemoverPagamentoUsecase(new RemoverPagamentoRepository(new ConnectionHub({ database, http: { get, delete: del } as any })));
    await transacao.query(
      `INSERT INTO financeiro_contas_bancarias (company_uuid, chave_api, status, ambiente) VALUES ($1, 'CHAVE_TESTE', 'ativo', 'HOMOLOG')`,
      [companyUuid],
    );
    cobrancaUuid = randomUUID();
    await transacao.query(`INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, valor) VALUES ($1, $2, $2, 300)`, [
      cobrancaUuid,
      companyUuid,
    ]);
    get.reset();
    del.reset();
    get.resolves({ data: { status: "PENDING" } });
    del.resolves({ data: { deleted: true } });
  });
  afterEach(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
  });
  afterAll(async () => {
    await dataSource.destroy();
  });

  test("Deve cancelar o boleto no gateway, remover a parcela e descontar do total", async () => {
    const uuid = await inserir({ valor: 120.5 });
    await remover(uuid);
    expect(del.calledOnce).toBe(true);
    expect(del.firstCall.args[0]).toContain("/v3/payments/pay_001");
    expect(await buscar(uuid)).toEqual({ removido: true, total: 179.5 });
  });

  test("Não deve chamar o gateway quando não há boleto emitido", async () => {
    for (const input of [{ bancoRef: null }, { forma: "manual", status: "pendente" }]) {
      const uuid = await inserir(input);
      await remover(uuid);
      expect((await buscar(uuid)).removido).toBe(true);
    }
    expect(get.called).toBe(false);
    expect(del.called).toBe(false);
  });

  test("Deve remover quando o boleto já foi excluído no gateway", async () => {
    get.resolves({ data: { deleted: true, status: "PENDING" } });
    const uuid = await inserir();
    await remover(uuid);
    expect(del.called).toBe(false);
    expect((await buscar(uuid)).removido).toBe(true);
  });

  test("Não deve remover pagamento pago, nem de outra empresa", async () => {
    for (const status of ["pago", "CONFIRMED", "RECEIVED"]) {
      const uuid = await inserir({ status });
      await expect(remover(uuid)).rejects.toThrow("já pago");
      expect(await buscar(uuid)).toEqual({ removido: false, total: 300 });
    }
    const uuid = await inserir();
    await expect(remover(uuid, { companyUuid: randomUUID() })).rejects.toMatchObject({ statusCode: 404 });
    expect(get.called).toBe(false);
  });

  test("Não deve remover se o boleto já foi pago no gateway ou o cancelamento falhar", async () => {
    const uuid = await inserir();
    get.resolves({ data: { status: "RECEIVED" } });
    await expect(remover(uuid)).rejects.toThrow("não está mais em aberto");
    get.resolves({ data: { status: "PENDING" } });
    del.rejects({ response: { data: { errors: [{ description: "erro do Asaas" }] } } });
    await expect(remover(uuid)).rejects.toThrow("erro do Asaas");
    expect(await buscar(uuid)).toEqual({ removido: false, total: 300 });
  });
});
