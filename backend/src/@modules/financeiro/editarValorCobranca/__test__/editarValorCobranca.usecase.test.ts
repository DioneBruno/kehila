import { randomUUID } from "crypto";
import { QueryRunner } from "typeorm";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { EditarValorCobrancaRepository } from "../editarValorCobrancaRepository";
import { EditarValorCobrancaUsecase } from "../editarValorCobranca.usecase";

const companyUuid = randomUUID();
const cobrancaUuid = randomUUID();

// Cada teste roda em uma transação desfeita no final. Sem http: o gateway não pode ser chamado.
let transacao: QueryRunner;
let usecase: EditarValorCobrancaUsecase;

const editar = (input = {}) => usecase.execute({ companyUuid, cobrancaUuid, valor: 360.5, ...input });

async function buscar() {
  const [linha] = await transacao.query(
    `SELECT c.valor::float8 total, array_agg(p.valor::float8 ORDER BY p.valor) parcelas
     FROM financeiro_cobrancas c INNER JOIN financeiro_pagamentos p ON p.cobanca_uuid = c.uuid
     WHERE c.uuid = $1 GROUP BY c.uuid, c.valor`,
    [cobrancaUuid],
  );
  return linha as { total: number; parcelas: number[] };
}

describe("Deve testar EditarValorCobrancaUsecase", () => {
  beforeAll(async () => {
    await dataSource.initialize();
  });
  beforeEach(async () => {
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    usecase = new EditarValorCobrancaUsecase(new EditarValorCobrancaRepository(new ConnectionHub({ database })));
    await transacao.query(`INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, valor) VALUES ($1, $2, $2, 300)`, [
      cobrancaUuid,
      companyUuid,
    ]);
    for (const valor of [100, 200]) {
      await transacao.query(
        `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, status, banco_ref)
         VALUES ($1, $2, $2, $3, 'boleto', '2026-01-10', $4, 'PENDING', 'pay_001')`,
        [randomUUID(), companyUuid, cobrancaUuid, valor],
      );
    }
  });
  afterEach(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
  });
  afterAll(async () => {
    await dataSource.destroy();
  });

  test("Deve alterar só o valor da cobrança, sem mexer nas parcelas", async () => {
    await editar();
    expect(await buscar()).toEqual({ total: 360.5, parcelas: [100, 200] });
  });

  test("Não deve aceitar valor inválido nem cobrança de outra empresa", async () => {
    for (const valor of [0, -1, "abc", undefined, null]) await expect(editar({ valor })).rejects.toThrow("maior que zero");
    await expect(editar({ valor: 100000000 })).rejects.toThrow("acima do permitido");
    await expect(editar({ companyUuid: randomUUID() })).rejects.toMatchObject({ statusCode: 404 });
    expect((await buscar()).total).toBe(300);
  });
});
