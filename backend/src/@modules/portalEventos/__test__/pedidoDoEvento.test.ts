import { randomUUID } from "crypto";
import { QueryRunner } from "typeorm";
import dataSource from "src/@infra/database/datasource";
import { EditarPagadorUsecase } from "src/@modules/financeiro/editarPagador/editarPagador.usecase";
import { EditarPagadorRepository } from "src/@modules/financeiro/editarPagador/editarPagadorRepository";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PortalEventosQuery } from "../portalEventos.query";

const companyUuid = randomUUID();
const eventoUuid = randomUUID();
const tipoUuid = randomUUID();
const userUuid = randomUUID();
const pedidoUuid = randomUUID();
const ingressoUuid = randomUUID();
const cobrancaUuid = randomUUID();

// Tudo roda em uma transação desfeita no final: nada é gravado nem apagado no banco.
let transacao: QueryRunner;
let query: PortalEventosQuery;
let editarPagador: EditarPagadorUsecase;

const buscar = (input = {}) => query.buscarPedidoDoEvento({ companyUuid, eventoUuid, pedidoUuid, ...input });

describe("Deve testar o detalhe do pedido no painel do organizador", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    const hub = new ConnectionHub({ database });
    query = new PortalEventosQuery(hub);
    editarPagador = new EditarPagadorUsecase(new EditarPagadorRepository(hub));

    await transacao.query(`INSERT INTO auth_users (uuid, name, cpf) VALUES ($1, 'Ana Souza', '11122233344')`, [userUuid]);
    await transacao.query(
      `INSERT INTO eventos (uuid, company_uuid, user_uuid, titulo, slug, data_inicio) VALUES ($1, $2, $3, 'Congresso', $4, now())`,
      [eventoUuid, companyUuid, userUuid, eventoUuid],
    );
    await transacao.query(
      `INSERT INTO evento_lote_tipos_ingresso (uuid, company_uuid, evento_uuid, lote_uuid, nome, preco) VALUES ($1, $2, $3, $4, 'Inteira', 50)`,
      [tipoUuid, companyUuid, eventoUuid, randomUUID()],
    );
    await transacao.query(
      `INSERT INTO evento_pedidos (uuid, company_uuid, evento_uuid, user_uuid, idempotency_key, status, valor_liquido)
       VALUES ($1, $2, $3, $4, $5, 'pagamento_gerado', 100)`,
      [pedidoUuid, companyUuid, eventoUuid, userUuid, randomUUID()],
    );
    await transacao.query(
      `INSERT INTO evento_ingressos (uuid, company_uuid, evento_uuid, tipo_ingresso_uuid, pedido_uuid, codigo, pessoa_nome)
       VALUES ($1, $2, $3, $4, $5, $6, 'Carla Dias')`,
      [ingressoUuid, companyUuid, eventoUuid, tipoUuid, pedidoUuid, ingressoUuid.replace(/-/g, "").slice(0, 20)],
    );
    await transacao.query(
      `INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, origem_tipo, origem_uuid, valor, pagador_nome, pagador_documento, pagador_email)
       VALUES ($1, $2, $3, 'eventoIngresso', $4, 100, 'Carla Dias', '52998224725', 'carla@teste.com')`,
      [cobrancaUuid, companyUuid, userUuid, ingressoUuid],
    );
    await transacao.query(
      `INSERT INTO financeiro_pagamentos (company_uuid, user_uuid, cobanca_uuid, valor, valor_pago, status, forma_pagamento, pago_manual_descricao)
       VALUES ($1, $2, $3, 100, 100, 'pago', 'manual', 'Pago em dinheiro')`,
      [companyUuid, userUuid, cobrancaUuid],
    );
  });
  afterAll(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
    await dataSource.destroy();
  });

  test("Deve trazer usuário, ingressos e cobranças com os dados completos do pagador", async () => {
    const pedido = await buscar();
    expect(pedido).toMatchObject({ uuid: pedidoUuid, eventoTitulo: "Congresso", usuarioNome: "Ana Souza", usuarioCpf: "11122233344" });
    expect(pedido.ingressos.map((i) => i.pessoaNome)).toEqual(["Carla Dias"]);
    expect(pedido.cobrancas).toHaveLength(1);
    expect(pedido.cobrancas[0]).toMatchObject({ pagadorDocumento: "52998224725", pagadorEmail: "carla@teste.com" });
    expect(pedido.cobrancas[0].pagamentos[0].pagoManualDescricao).toBe("Pago em dinheiro");
  });

  test("Não deve trazer pedido de outra empresa ou de outro evento", async () => {
    await expect(buscar({ companyUuid: randomUUID() })).rejects.toThrow("Pedido não encontrado");
    await expect(buscar({ eventoUuid: randomUUID() })).rejects.toThrow("Pedido não encontrado");
  });

  test("Deve editar o pagador, gravando documento e telefone só com dígitos", async () => {
    await editarPagador.execute({ companyUuid, cobrancaUuid, nome: " Davi Reis ", documento: "111.444.777-35", email: "", telefone: "(65) 99999-0000" });
    const { cobrancas } = await buscar();
    expect(cobrancas[0]).toMatchObject({
      pagadorNome: "Davi Reis",
      pagadorDocumento: "11144477735",
      pagadorEmail: null,
      pagadorTelefone: "65999990000",
    });
  });

  test("Não deve editar pagador com dados inválidos ou de outra empresa", async () => {
    const input = { companyUuid, cobrancaUuid, nome: "Davi Reis", documento: "11144477735" };
    await expect(editarPagador.execute({ ...input, nome: " " })).rejects.toThrow("Nome do pagador");
    await expect(editarPagador.execute({ ...input, documento: "11111111111" })).rejects.toThrow("CPF/CNPJ inválido");
    await expect(editarPagador.execute({ ...input, email: "errado" })).rejects.toThrow("E-mail inválido");
    await expect(editarPagador.execute({ ...input, companyUuid: randomUUID() })).rejects.toThrow("Cobrança não encontrada");
  });
});
