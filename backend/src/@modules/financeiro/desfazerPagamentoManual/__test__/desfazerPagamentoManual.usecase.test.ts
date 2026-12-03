import { randomUUID } from "crypto";
import { QueryRunner } from "typeorm";
import dataSource from "src/@infra/database/datasource";
import { ApiDate } from "src/@modules/shared/apiDate";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { DesfazerPagamentoManualRepository } from "../desfazerPagamentoManualRepository";
import { DesfazerPagamentoManualUsecase } from "../desfazerPagamentoManual.usecase";

const companyUuid = randomUUID();
const futuro = ApiDate.addDay(ApiDate.now(), 10, "YYYY-MM-DD");

// Cada teste roda em uma transação desfeita no final. Sem http: o gateway não pode ser chamado.
let transacao: QueryRunner;
let usecase: DesfazerPagamentoManualUsecase;
let cobrancaUuid: string;

async function inserir(input: { forma?: string; status?: string; vencimento?: string } = {}) {
  const pagamentoUuid = randomUUID();
  await transacao.query(
    `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, status,
       valor_pago, pago_em, pago_manual_descricao, pago_manual_user_uuid, pago_manual_data)
     VALUES ($1, $2, $2, $3, $4, $5, 100, $6, 100, '2026-11-20', 'Pago em dinheiro', $2, now())`,
    [pagamentoUuid, companyUuid, cobrancaUuid, input.forma ?? "manual", input.vencimento ?? futuro, input.status ?? "pago"],
  );
  return pagamentoUuid;
}

async function buscar(pagamentoUuid: string) {
  const [linha] = await transacao.query(
    `SELECT forma_pagamento "formaPagamento", status, valor_pago::float8 "valorPago", pago_em "pagoEm",
       pago_manual_descricao "descricao", pago_manual_user_uuid "usuario", pago_manual_data "data"
     FROM financeiro_pagamentos WHERE uuid = $1`,
    [pagamentoUuid],
  );
  return linha;
}

const desfazer = (pagamentoUuid: string, input = {}) => usecase.execute({ companyUuid, pagamentoUuid, ...input });

describe("Deve testar DesfazerPagamentoManualUsecase", () => {
  beforeAll(async () => {
    await dataSource.initialize();
  });
  beforeEach(async () => {
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    usecase = new DesfazerPagamentoManualUsecase(new DesfazerPagamentoManualRepository(new ConnectionHub({ database })));
    cobrancaUuid = randomUUID();
    await transacao.query(`INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, valor) VALUES ($1, $2, $2, 300)`, [
      cobrancaUuid,
      companyUuid,
    ]);
  });
  afterEach(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
  });
  afterAll(async () => {
    await dataSource.destroy();
  });

  test("Deve reabrir a parcela, limpar os dados do pagamento e voltar à forma das outras parcelas", async () => {
    await inserir({ forma: "cartaoCredito", status: "PENDING" });
    const uuid = await inserir();
    await desfazer(uuid);
    expect(await buscar(uuid)).toEqual({
      formaPagamento: "cartaoCredito",
      status: "pendente",
      valorPago: 0,
      pagoEm: null,
      descricao: null,
      usuario: null,
      data: null,
    });
  });

  test("Deve usar boleto quando não há outra parcela e marcar vencido se o vencimento passou", async () => {
    const uuid = await inserir({ vencimento: "2026-01-10" });
    await desfazer(uuid);
    expect(await buscar(uuid)).toMatchObject({ formaPagamento: "boleto", status: "vencido" });
  });

  test("Não deve desfazer pagamento que não foi manual, nem de outra empresa", async () => {
    for (const input of [{ forma: "boleto", status: "pago" }, { status: "pendente" }, { forma: "boleto", status: "RECEIVED" }]) {
      const uuid = await inserir(input);
      await expect(desfazer(uuid)).rejects.toThrow("informado manualmente");
    }
    const uuid = await inserir();
    await expect(desfazer(uuid, { companyUuid: randomUUID() })).rejects.toMatchObject({ statusCode: 404 });
    expect(await buscar(uuid)).toMatchObject({ formaPagamento: "manual", status: "pago" });
  });
});
