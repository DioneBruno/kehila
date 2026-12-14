import { randomUUID } from "crypto";
import { SinonStub, stub } from "sinon";
import { QueryRunner } from "typeorm";
import { deflateRawSync } from "zlib";
import dataSource from "src/@infra/database/datasource";
import { EnviarEmailUsecase } from "src/@modules/notificacao/email/enviarEmail.usecase";
import { ApiSleep } from "src/@modules/shared/apiSleep";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { RemoverPagamentoUsecase } from "../../removerPagamento/removerPagamento.usecase";
import { RemoverPagamentoRepository } from "../../removerPagamento/removerPagamentoRepository";
import { VerificarPagamentoUsecase } from "../../verificarPagamento/verificarPagamento.usecase";
import { VerificarPagamentoGateway } from "../../verificarPagamento/verificarPagamentoGateway";
import { VerificarPagamentoRepostiory } from "../../verificarPagamento/verificarPagamentoRepository";
import { VerificarPagamentoPeriodoUsecase } from "../../verificarPagamentoPeriodo/verificarPagamentoPeriodo.usecase";
import { VerificarPagamentoPeriodoGateway } from "../../verificarPagamentoPeriodo/verificarPagamentoPeriodoGateway";
import { VerificarPagamentoPeriodoRepository } from "../../verificarPagamentoPeriodo/verificarPagamentoPeriodoRepository";
import { seuNumeroSicoob } from "../sicoobClient";

const companyUuid = randomUUID();
const outraEmpresa = randomUUID();
const SANDBOX = "https://sandbox.sicoob.com.br/sicoob/sandbox/cobranca-bancaria/v3";

/** ZIP de um arquivo só, no formato em que o Sicoob entrega as movimentações. */
function zip(conteudo: string): string {
  const nome = Buffer.from("LIQUI.json");
  const dados = deflateRawSync(Buffer.from(conteudo));
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(dados.length, 18);
  local.writeUInt16LE(nome.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(dados.length, 20);
  central.writeUInt16LE(nome.length, 28);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(1, 10);
  fim.writeUInt32LE(local.length + nome.length + dados.length, 16);
  return Buffer.concat([local, nome, dados, central, nome, fim]).toString("base64");
}

const liquidacao = (uuid: string, campos = {}) => ({
  siglaMovimento: "LIQUI",
  seuNumero: seuNumeroSicoob(uuid),
  dataLiquidacao: "2026-07-10T00:00:00-03:00",
  dataPrevisaoCredito: "2026-07-11T00:00:00-03:00",
  valorLiquido: 102.5,
  ...campos,
});

// Cada teste roda em uma transação desfeita no final; o gateway é sempre falso.
let transacao: QueryRunner;
let hub: ConnectionHub;
let email: SinonStub;
let sleep: SinonStub;
const http = { get: stub(), post: stub(), delete: stub() };

async function pagamento(bancoRef = "111", empresa = companyUuid) {
  const cobrancaUuid = randomUUID();
  const uuid = randomUUID();
  await transacao.query(`INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, valor, pagador_nome) VALUES ($1, $2, $2, 100, 'Teste')`, [
    cobrancaUuid,
    empresa,
  ]);
  await transacao.query(
    `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, status, banco_ref)
     VALUES ($1, $2, $2, $3, 'boleto', '2026-07-10', 100, 'pendente', $4)`,
    [uuid, empresa, cobrancaUuid, bancoRef],
  );
  return uuid;
}

async function buscar(uuid: string) {
  const [p] = await transacao.query(
    `SELECT status, valor_pago::float8 AS valor, TO_CHAR(pago_em, 'YYYY-MM-DD') AS data, deleted_at IS NOT NULL AS removido FROM financeiro_pagamentos WHERE uuid = $1`,
    [uuid],
  );
  return p as { status: string; valor: number; data: string | null; removido: boolean };
}

function responder(boleto: object, registros: object[], idArquivos: number[] = [1]) {
  http.get.withArgs(`${SANDBOX}/boletos`).resolves({ data: { resultado: boleto } });
  http.get.withArgs(`${SANDBOX}/boletos/movimentacoes`).resolves({ status: idArquivos.length ? 200 : 204, data: { resultado: { idArquivos } } });
  http.get.withArgs(`${SANDBOX}/boletos/movimentacoes/download`).resolves({ data: { resultado: { arquivo: zip(JSON.stringify(registros)) } } });
}

const LIQUIDADO = {
  situacaoBoleto: "Liquidado",
  listaHistorico: [
    { dataHistorico: "2026-07-01", descricaoHistorico: "ENTRADA" },
    { dataHistorico: "2026-07-10", descricaoHistorico: "LIQUIDAÇÃO" },
  ],
};
const ABERTO = { status: "pendente", valor: 0, data: null, removido: false };

const verificar = (uuid: string) =>
  new VerificarPagamentoUsecase(new VerificarPagamentoRepostiory(hub), new VerificarPagamentoGateway(hub)).execute({
    companyUuid,
    pagamentoUuid: uuid,
  });
const verificarPeriodo = () =>
  new VerificarPagamentoPeriodoUsecase(new VerificarPagamentoPeriodoRepository(hub), new VerificarPagamentoPeriodoGateway(hub)).execute({
    companyUuid,
    dataInicial: "2026-07-10",
    dataFinal: "2026-07-11",
  });
const remover = (uuid: string) => new RemoverPagamentoUsecase(new RemoverPagamentoRepository(hub)).execute({ companyUuid, pagamentoUuid: uuid });

describe("Remover e verificar pagamentos do Sicoob", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    email = stub(EnviarEmailUsecase.prototype, "execute").resolves();
    sleep = stub(ApiSleep, "milliseconds").resolves();
  });
  beforeEach(async () => {
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    hub = new ConnectionHub({ database, http: http as any });
    await transacao.query(
      `INSERT INTO financeiro_contas_bancarias (company_uuid, banco_numero, conta, digito, chave_api, status, ambiente)
       VALUES ($1, '756', '12345', '6', '{"clientId":"C","numeroCliente":1,"accessToken":"T"}', 'ativo', 'HOMOLOG')`,
      [companyUuid],
    );
    Object.values(http).forEach((metodo) => metodo.reset());
    sleep.resetHistory();
    http.post.resolves({ data: { resultado: { codigoSolicitacao: 132 } } });
  });
  afterEach(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
  });
  afterAll(async () => {
    email.restore();
    sleep.restore();
    await dataSource.destroy();
  });

  test("remover baixa o boleto no Sicoob; se já foi pago, nada muda", async () => {
    const uuid = await pagamento();
    responder({ situacaoBoleto: "Liquidado" }, []);
    await expect(remover(uuid)).rejects.toThrow("não está mais em aberto no Sicoob");
    expect(http.post.called).toBe(false);
    expect(await buscar(uuid)).toEqual(ABERTO);

    responder({ situacaoBoleto: "Em Aberto" }, []);
    await remover(uuid);
    expect(http.post.firstCall.args[0]).toBe(`${SANDBOX}/boletos/111/baixar`);
    expect((await buscar(uuid)).removido).toBe(true);
  });

  test("remover boleto do Asaas continua no Asaas mesmo com conta do Sicoob ativa", async () => {
    const uuid = await pagamento("pay_1");
    await transacao.query(
      `INSERT INTO financeiro_contas_bancarias (company_uuid, banco_numero, chave_api, status) VALUES ($1, '461', 'CHAVE_ASAAS', 'ativo')`,
      [companyUuid],
    );
    http.get.resolves({ data: { status: "PENDING" } });
    http.delete.resolves({ data: { deleted: true } });
    await remover(uuid);
    expect(http.delete.firstCall.args[0]).toContain("asaas.com/v3/payments/pay_1");
    expect(http.delete.firstCall.args[1].headers.access_token).toBe("CHAVE_ASAAS");
  });

  test("verificar recebe com o valor e a data do arquivo de movimentações", async () => {
    const uuid = await pagamento();
    responder(LIQUIDADO, [liquidacao(randomUUID(), { valorLiquido: 999 }), liquidacao(uuid)]);
    await verificar(uuid);
    expect(http.post.firstCall.args[1]).toEqual({ numeroCliente: 1, tipoMovimento: 5, dataInicial: "2026-07-09", dataFinal: "2026-07-10" });
    expect(await buscar(uuid)).toEqual({ status: "pago", valor: 102.5, data: "2026-07-10", removido: false });
  });

  test("verificar não muda nada com boleto em aberto", async () => {
    const uuid = await pagamento();
    responder({ situacaoBoleto: "Em Aberto" }, []);
    await verificar(uuid);
    expect(http.post.called).toBe(false);
    expect(await buscar(uuid)).toEqual(ABERTO);
  });

  test("verificar avisa, sem inventar valor, quando falta data, arquivo ou registro", async () => {
    const uuid = await pagamento();
    responder({ situacaoBoleto: "Liquidado", listaHistorico: [] }, []);
    await expect(verificar(uuid)).rejects.toThrow("não informou a data");
    responder(LIQUIDADO, [], []);
    await expect(verificar(uuid)).rejects.toThrow("ainda está processando");
    expect(sleep.callCount).toBe(9);
    responder(LIQUIDADO, [liquidacao(randomUUID())]);
    await expect(verificar(uuid)).rejects.toThrow("não informou o valor");
    expect(await buscar(uuid)).toEqual(ABERTO);
  });

  test("período recebe só os pagamentos da empresa, aceita descSeuNumero e espera o arquivo", async () => {
    const pago = await pagamento();
    const outroPago = await pagamento("222");
    const emAberto = await pagamento("333");
    const deOutraEmpresa = await pagamento("111", outraEmpresa);
    responder({}, [
      liquidacao(pago),
      liquidacao(outroPago, { seuNumero: undefined, descSeuNumero: seuNumeroSicoob(outroPago).toUpperCase(), valorLiquido: 100 }),
      liquidacao(deOutraEmpresa),
      liquidacao(emAberto, { siglaMovimento: "BAIX" }),
    ]);
    http.get.withArgs(`${SANDBOX}/boletos/movimentacoes`).onFirstCall().resolves({ status: 204, data: "" });
    await verificarPeriodo();
    expect(sleep.calledOnce).toBe(true);
    expect(await buscar(pago)).toMatchObject({ status: "pago", valor: 102.5 });
    expect(await buscar(outroPago)).toMatchObject({ status: "pago", valor: 100 });
    expect(await buscar(emAberto)).toEqual(ABERTO);
    expect(await buscar(deOutraEmpresa)).toEqual(ABERTO);
  });

  test("período sem conta do Sicoob não chama o Sicoob", async () => {
    await transacao.query(`UPDATE financeiro_contas_bancarias SET status = 'inativo' WHERE company_uuid = $1`, [companyUuid]);
    await verificarPeriodo();
    expect(http.post.called || http.get.called).toBe(false);
  });
});
