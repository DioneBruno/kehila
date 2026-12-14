import { randomUUID } from "crypto";
import { stub } from "sinon";
import { QueryRunner } from "typeorm";
import dataSource from "src/@infra/database/datasource";
import { ApiDate } from "src/@modules/shared/apiDate";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { GerarBoletoPagamentoRepository } from "../gerarBoletoPagamentoRepository";
import { GerarBoletoPagamentoUsecase } from "../gerarBoletoPagamento.usecase";

const companyUuid = randomUUID();
const contaBancariaUuid = randomUUID();
const vencimento = ApiDate.addDay(ApiDate.now(), 10, "YYYY-MM-DD");
const urlAtual = "https://api-sandbox.asaas.com/v3/payments/pay_antigo";

// Cada teste roda em uma transação desfeita no final; o gateway é sempre falso.
let transacao: QueryRunner;
let usecase: GerarBoletoPagamentoUsecase;
const http = { get: stub(), post: stub(), delete: stub() };

async function inserir(input: { status?: string; bancoRef?: string | null } = {}) {
  const cobrancaUuid = randomUUID();
  const pagamentoUuid = randomUUID();
  await transacao.query(
    `INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, valor, pagador_nome, pagador_documento) VALUES ($1, $2, $2, 100, 'Teste', '88247744317')`,
    [cobrancaUuid, companyUuid],
  );
  await transacao.query(
    `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, status, banco_ref, nosso_numero, link_boleto, conta_bancaria_uuid)
     VALUES ($1, $2, $2, $3, 'boleto', '2026-01-10', 100, $4, $5, '111', 'link-antigo', $6)`,
    [pagamentoUuid, companyUuid, cobrancaUuid, input.status ?? "PENDING", input.bancoRef === undefined ? "pay_antigo" : input.bancoRef, contaBancariaUuid],
  );
  return pagamentoUuid;
}

async function buscar(uuid: string) {
  const [linha] = await transacao.query(`SELECT banco_ref, nosso_numero, link_boleto, vencimento FROM financeiro_pagamentos WHERE uuid = $1`, [uuid]);
  return linha as Record<string, string | null>;
}

const gerar = (pagamentoUuid: string, input = {}) => usecase.execute({ companyUuid, pagamentoUuid, vencimento, ...input });
const ANTIGO = { banco_ref: "pay_antigo", nosso_numero: "111", link_boleto: "link-antigo", vencimento: "2026-01-10" };
const NOVO = { banco_ref: "pay_novo", nosso_numero: "222", link_boleto: "link-novo", vencimento };

describe("Deve cancelar o boleto atual ao gerar um novo", () => {
  beforeAll(async () => {
    await dataSource.initialize();
  });
  beforeEach(async () => {
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    usecase = new GerarBoletoPagamentoUsecase(new GerarBoletoPagamentoRepository(new ConnectionHub({ database, http: http as any })));
    await transacao.query(
      `INSERT INTO financeiro_contas_bancarias (uuid, company_uuid, banco_numero, chave_api, status, ambiente) VALUES ($1, $2, '461', 'CHAVE_TESTE', 'ativo', 'HOMOLOG')`,
      [contaBancariaUuid, companyUuid],
    );
    Object.values(http).forEach((metodo) => metodo.reset());
    http.get.resolves({ data: { data: [{ id: "cus_1" }] } });
    http.get.withArgs(urlAtual).resolves({ data: { id: "pay_antigo", status: "PENDING", deleted: false } });
    http.delete.resolves({ data: { id: "pay_antigo", deleted: true } });
    http.post.resolves({ data: { id: "pay_novo", nossoNumero: "222", bankSlipUrl: "link-novo", value: 100, netValue: 99 } });
  });
  afterEach(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
  });
  afterAll(async () => {
    await dataSource.destroy();
  });

  test("Cancela o atual antes de gerar o novo", async () => {
    const uuid = await inserir();
    await gerar(uuid);
    expect(http.delete.calledOnce).toBe(true);
    expect(http.delete.firstCall.args[0]).toBe(urlAtual);
    expect(http.delete.firstCall.args[1].headers.access_token).toBe("CHAVE_TESTE");
    expect(http.delete.calledBefore(http.post)).toBe(true);
    expect(await buscar(uuid)).toEqual(NOVO);
  });

  test("Sem boleto emitido, ou já removido no Asaas, apenas gera o novo", async () => {
    const semRef = await inserir({ bancoRef: null });
    await gerar(semRef);
    http.get.withArgs(urlAtual).resolves({ data: { status: "PENDING", deleted: true } });
    const removido = await inserir();
    await gerar(removido);
    expect(http.delete.called).toBe(false);
    expect(await buscar(semRef)).toEqual(NOVO);
    expect(await buscar(removido)).toEqual(NOVO);
  });

  test("Não cancela nem gera se o boleto já foi pago no Asaas", async () => {
    const uuid = await inserir();
    for (const status of ["RECEIVED", "CONFIRMED"]) {
      http.get.withArgs(urlAtual).resolves({ data: { status, deleted: false } });
      await expect(gerar(uuid)).rejects.toThrow("não está mais em aberto");
    }
    expect(http.delete.called || http.post.called).toBe(false);
    expect(await buscar(uuid)).toEqual(ANTIGO);
  });

  test("Não gera o novo se o cancelamento falhar ou não for confirmado", async () => {
    const uuid = await inserir();
    http.delete.rejects({ response: { status: 401, data: { errors: [{ description: "Chave inválida" }] } } });
    await expect(gerar(uuid)).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining("Chave inválida") });
    http.delete.resolves({ data: { deleted: false } });
    await expect(gerar(uuid)).rejects.toThrow("não confirmou");
    expect(http.post.called).toBe(false);
    expect(await buscar(uuid)).toEqual(ANTIGO);
  });

  test("Se a geração falhar após o cancelamento, avisa e permite tentar de novo", async () => {
    const uuid = await inserir();
    http.post.onFirstCall().rejects({ response: { status: 401, data: { errors: [{ description: "Indisponível" }] } } });
    await expect(gerar(uuid)).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining("foi cancelado, mas o novo não foi gerado: Indisponível"),
    });
    expect(await buscar(uuid)).toEqual({ banco_ref: null, nosso_numero: null, link_boleto: null, vencimento });
    await gerar(uuid);
    expect(http.delete.calledOnce).toBe(true);
    expect(await buscar(uuid)).toEqual(NOVO);
  });

  test("Recusa pagamento fechado, vencimento inválido e outra empresa sem chamar o gateway", async () => {
    for (const status of ["pago", "CONFIRMED", "RECEIVED", "cancelado"]) {
      await expect(gerar(await inserir({ status }))).rejects.toThrow("em aberto");
    }
    const uuid = await inserir();
    await expect(gerar(uuid, { vencimento: "10/12/2099" })).rejects.toThrow("inválida");
    await expect(gerar(uuid, { vencimento: "2026-01-01" })).rejects.toThrow("maior que hoje");
    await expect(gerar(uuid, { companyUuid: randomUUID() })).rejects.toThrow("não encontrado");
    expect(http.get.called || http.delete.called || http.post.called).toBe(false);
  });
});
