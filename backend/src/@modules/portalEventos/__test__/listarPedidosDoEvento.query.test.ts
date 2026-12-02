import { randomUUID } from "crypto";
import { QueryRunner } from "typeorm";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PortalEventosQuery } from "../portalEventos.query";

const companyUuid = randomUUID();
const outraCompanyUuid = randomUUID();
const eventoUuid = randomUUID();
const outroEventoUuid = randomUUID();
const tipoUuid = randomUUID();
const anaUuid = randomUUID();
const brunoUuid = randomUUID();

// Tudo roda em uma transação desfeita no final: nada é gravado nem apagado no banco.
let transacao: QueryRunner;
let query: PortalEventosQuery;
let pedidoAna: string;
let pedidoBruno: string;
let pedidoCancelado: string;

async function inserirPedido(input: { userUuid: string; status: string; criadoEm: string; companyUuid?: string; eventoUuid?: string }) {
  const uuid = randomUUID();
  await transacao.query(
    `INSERT INTO evento_pedidos (uuid, company_uuid, evento_uuid, user_uuid, idempotency_key, status, valor_liquido, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, 100, $7)`,
    [uuid, input.companyUuid ?? companyUuid, input.eventoUuid ?? eventoUuid, input.userUuid, randomUUID(), input.status, input.criadoEm],
  );
  return uuid;
}

async function inserirIngresso(pedidoUuid: string, nome: string | null, email: string | null, documento: string | null) {
  const uuid = randomUUID();
  await transacao.query(
    `INSERT INTO evento_ingressos (uuid, company_uuid, evento_uuid, tipo_ingresso_uuid, pedido_uuid, codigo, pessoa_nome, pessoa_email, pessoa_documento)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [uuid, companyUuid, eventoUuid, tipoUuid, pedidoUuid, uuid.replace(/-/g, "").slice(0, 20), nome, email, documento],
  );
  return uuid;
}

async function inserirCobrancaPaga(origemTipo: string, origemUuid: string, valorPago: number) {
  const uuid = randomUUID();
  await transacao.query(
    `INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, origem_tipo, origem_uuid, valor) VALUES ($1, $2, $3, $4, $5, 100)`,
    [uuid, companyUuid, anaUuid, origemTipo, origemUuid],
  );
  await transacao.query(
    `INSERT INTO financeiro_pagamentos (company_uuid, user_uuid, cobanca_uuid, valor, valor_pago, status, forma_pagamento)
     VALUES ($1, $2, $3, 50, $4, 'pago', 'boleto'), ($1, $2, $3, 50, 0, 'pendente', 'boleto')`,
    [companyUuid, anaUuid, uuid, valorPago],
  );
}

const listar = (filtro = {}) => query.listarPedidosDoEvento({ companyUuid, eventoUuid, pagina: 1, porPagina: 20, ...filtro });
const uuids = async (filtro = {}) => (await listar(filtro)).dados.map((pedido) => pedido.uuid);

describe("Deve testar PortalEventosQuery.listarPedidosDoEvento", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    query = new PortalEventosQuery(new ConnectionHub({ database }));

    await transacao.query(`INSERT INTO auth_users (uuid, name, cpf) VALUES ($1, 'Ana Souza', '11122233344'), ($2, 'Bruno Lima', '55566677788')`, [
      anaUuid,
      brunoUuid,
    ]);
    await transacao.query(
      `INSERT INTO evento_lote_tipos_ingresso (uuid, company_uuid, evento_uuid, lote_uuid, nome, preco) VALUES ($1, $2, $3, $4, 'Inteira', 50)`,
      [tipoUuid, companyUuid, eventoUuid, randomUUID()],
    );

    pedidoAna = await inserirPedido({ userUuid: anaUuid, status: "pagamento_gerado", criadoEm: "2026-01-01 10:00" });
    pedidoBruno = await inserirPedido({ userUuid: brunoUuid, status: "pendente", criadoEm: "2026-01-02 10:00" });
    pedidoCancelado = await inserirPedido({ userUuid: anaUuid, status: "cancelado", criadoEm: "2026-01-03 10:00" });
    await inserirPedido({ userUuid: anaUuid, status: "pendente", criadoEm: "2026-01-04 10:00", eventoUuid: outroEventoUuid });
    await inserirPedido({ userUuid: anaUuid, status: "pendente", criadoEm: "2026-01-04 10:00", companyUuid: outraCompanyUuid });

    const carla = await inserirIngresso(pedidoAna, "Carla Dias", "carla@teste.com", "12345678901");
    await inserirIngresso(pedidoAna, "Davi 100%", "davi@teste.com", "98765432100");
    await inserirIngresso(pedidoBruno, null, null, null);
    await inserirCobrancaPaga("eventoPedido", pedidoAna, 30);
    await inserirCobrancaPaga("eventoIngresso", carla, 12.5);
  });
  afterAll(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
    await dataSource.destroy();
  });

  test("Deve listar todos os pedidos do evento, inclusive cancelados, do mais novo ao mais antigo", async () => {
    const { dados, total } = await listar();
    expect(total).toBe(3);
    expect(dados.map((pedido) => pedido.uuid)).toEqual([pedidoCancelado, pedidoBruno, pedidoAna]);
  });

  test("Deve trazer usuário, inscrições e valor pago de cada pedido", async () => {
    const { dados } = await listar();
    const pedido = dados[2];
    expect(pedido).toMatchObject({ usuarioNome: "Ana Souza", usuarioCpf: "11122233344", valorLiquido: 100, valorPago: 42.5 });
    expect(pedido.createdAt).toBe("2026-01-01 10:00");
    expect(pedido.ingressos.map((i) => i.pessoaNome)).toEqual(["Carla Dias", "Davi 100%"]);
    expect(pedido.ingressos[0].tipoIngressoNome).toBe("Inteira");
    expect(dados[0]).toMatchObject({ valorPago: 0, ingressos: [] });
  });

  test("Deve filtrar por status, nome e CPF do usuário", async () => {
    expect(await uuids({ status: "pendente" })).toEqual([pedidoBruno]);
    expect(await uuids({ usuarioNome: "bruno" })).toEqual([pedidoBruno]);
    expect(await uuids({ usuarioCpf: "555.666.777-88" })).toEqual([pedidoBruno]);
  });

  test("Deve filtrar por dados do ingresso e manter todas as inscrições do pedido", async () => {
    expect(await uuids({ pessoaEmail: "DAVI@" })).toEqual([pedidoAna]);
    expect(await uuids({ pessoaDocumento: "123.456.789-01" })).toEqual([pedidoAna]);
    const { dados } = await listar({ pessoaNome: "carla" });
    expect(dados).toHaveLength(1);
    expect(dados[0].ingressos).toHaveLength(2);
  });

  test("Deve exigir que os filtros de ingresso batam na mesma inscrição", async () => {
    expect(await uuids({ pessoaNome: "carla", pessoaEmail: "davi" })).toEqual([]);
    expect(await uuids({ pessoaNome: "carla", status: "pagamento_gerado" })).toEqual([pedidoAna]);
  });

  test("Deve tratar % como texto e ignorar filtros vazios", async () => {
    expect(await uuids({ pessoaNome: "%" })).toEqual([pedidoAna]);
    expect(await uuids({ usuarioNome: "  ", usuarioCpf: "", pessoaDocumento: "" })).toHaveLength(3);
  });

  test("Deve paginar sem perder o total", async () => {
    const { dados, total } = await listar({ pagina: 2, porPagina: 2 });
    expect(total).toBe(3);
    expect(dados.map((pedido) => pedido.uuid)).toEqual([pedidoAna]);
  });
});
