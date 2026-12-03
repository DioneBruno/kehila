import { randomUUID } from "crypto";
import { QueryRunner } from "typeorm";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { EditarPedidoRepository } from "../editarPedidoRepository";
import { EditarPedidoUsecase } from "../editarPedido.usecase";

const companyUuid = randomUUID();
const eventoUuid = randomUUID();
const pedidoUuid = randomUUID();

// Cada teste roda em uma transação desfeita no final.
let transacao: QueryRunner;
let usecase: EditarPedidoUsecase;

const editar = (input = {}) =>
  usecase.execute({
    companyUuid,
    eventoUuid,
    pedidoUuid,
    valorBruto: 200,
    valorDesconto: 20.5,
    valorLiquido: 179.5,
    status: "pago",
    pagoEm: "2026-11-30T14:25",
    ...input,
  });

async function buscar() {
  const [linha] = await transacao.query(
    `SELECT valor_bruto "valorBruto", valor_desconto "valorDesconto", valor_liquido "valorLiquido", status,
       TO_CHAR(pago_em, 'YYYY-MM-DD HH24:MI') "pagoEm"
     FROM evento_pedidos WHERE uuid = $1`,
    [pedidoUuid],
  );
  return linha;
}

describe("Deve testar EditarPedidoUsecase", () => {
  beforeAll(async () => {
    await dataSource.initialize();
  });
  beforeEach(async () => {
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    usecase = new EditarPedidoUsecase(new EditarPedidoRepository(new ConnectionHub({ database })));
    await transacao.query(
      `INSERT INTO evento_pedidos (uuid, company_uuid, evento_uuid, idempotency_key, status, valor_bruto, valor_liquido)
       VALUES ($1, $2, $3, $4, 'pendente', 100, 100)`,
      [pedidoUuid, companyUuid, eventoUuid, randomUUID()],
    );
  });
  afterEach(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
  });
  afterAll(async () => {
    await dataSource.destroy();
  });

  test("Deve alterar valores, status e data de pagamento", async () => {
    await editar();
    expect(await buscar()).toEqual({ valorBruto: 200, valorDesconto: 20.5, valorLiquido: 179.5, status: "pago", pagoEm: "2026-11-30 14:25" });
  });

  test("Deve limpar a data de pagamento quando vier vazia", async () => {
    await editar();
    await editar({ status: "pendente", pagoEm: "" });
    expect(await buscar()).toMatchObject({ status: "pendente", pagoEm: null });
  });

  test("Não deve aceitar dados inválidos nem pedido de outro evento ou empresa", async () => {
    for (const valorBruto of [-1, "abc", undefined, null]) await expect(editar({ valorBruto })).rejects.toThrow("maior ou igual a zero");
    await expect(editar({ valorDesconto: 300 })).rejects.toThrow("Desconto não pode ser maior");
    await expect(editar({ status: "qualquer" })).rejects.toThrow("Status do pedido inválido");
    for (const pagoEm of ["30/11/2026", "2026-02-30", "2026-11-30 25:00"])
      await expect(editar({ pagoEm })).rejects.toThrow("Data de pagamento inválida");
    await expect(editar({ eventoUuid: randomUUID() })).rejects.toMatchObject({ statusCode: 404 });
    await expect(editar({ companyUuid: randomUUID() })).rejects.toMatchObject({ statusCode: 404 });
    expect(await buscar()).toMatchObject({ valorBruto: 100, status: "pendente", pagoEm: null });
  });
});
