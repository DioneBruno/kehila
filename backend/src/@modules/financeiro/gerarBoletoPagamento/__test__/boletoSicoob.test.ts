import { randomUUID } from "crypto";
import { stub } from "sinon";
import { QueryRunner } from "typeorm";
import dataSource from "src/@infra/database/datasource";
import { ApiDate } from "src/@modules/shared/apiDate";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { RemoverPagamentoGatewayAsaas } from "src/@modules/financeiro/removerPagamento/removerPagamentoGateway.asaas";
import { AbrirBoletoUsecase } from "../../abrirBoleto/abrirBoleto.usecase";
import { GerarBoletoPagamentoGatewaySicoob } from "../gerarBoletoPagamentoGateway.sicoob";
import { GerarBoletoPagamentoRepository } from "../gerarBoletoPagamentoRepository";
import { GerarBoletoPagamentoUsecase } from "../gerarBoletoPagamento.usecase";

const companyUuid = randomUUID();
const documento = "88247744317";
const vencimento = ApiDate.addDay(ApiDate.now("YYYY-MM-DD"), 10, "YYYY-MM-DD");
const SANDBOX = "https://sandbox.sicoob.com.br/sicoob/sandbox/cobranca-bancaria/v3";
const PROD = "https://api.sicoob.com.br/cobranca-bancaria/v3";
const CREDENCIAIS = { clientId: "CLIENT", numeroCliente: 25546454, accessToken: "TOKEN" };
const apiOriginal = process.env.SYSTEM_URL_API;

// Cada teste roda em uma transação desfeita no final; o gateway é sempre falso.
let transacao: QueryRunner;
let hub: ConnectionHub;
let repo: GerarBoletoPagamentoRepository;
const http = { get: stub(), post: stub(), delete: stub() };

async function conta(chaveApi: string, ambiente = "HOMOLOG", banco: string | null = "756") {
  await transacao.query(
    `INSERT INTO financeiro_contas_bancarias (company_uuid, banco_numero, conta, digito, chave_api, status, ambiente) VALUES ($1, $2, '12345', '6', $3, 'ativo', $4)`,
    [companyUuid, banco, chaveApi, ambiente],
  );
}

async function endereco() {
  await transacao.query(
    `INSERT INTO auth_pessoas (uuid, company_uuid, nome, cpf, endereco_cep, endereco_logradouro, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf)
     VALUES ($1, $2, 'Teste', '882.477.443-17', '78000-000', 'Rua das Flores', '10', 'Centro', 'Cuiabá', 'MT')`,
    [randomUUID(), companyUuid],
  );
}

async function pagamento(bancoRef: string | null = null) {
  const cobrancaUuid = randomUUID();
  const uuid = randomUUID();
  await transacao.query(
    `INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, valor, pagador_nome, pagador_documento) VALUES ($1, $2, $2, 100, 'Teste', $3)`,
    [cobrancaUuid, companyUuid, documento],
  );
  await transacao.query(
    `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, status, banco_ref, nosso_numero, link_boleto, conta_bancaria_uuid)
     VALUES ($1, $2, $2, $3, 'boleto', $4, 100, 'pendente', $5, $5, 'link-antigo',
       (SELECT uuid FROM financeiro_contas_bancarias WHERE company_uuid = $2 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1))`,
    [uuid, companyUuid, cobrancaUuid, vencimento, bancoRef],
  );
  return uuid;
}

const buscar = async (uuid: string) =>
  (await transacao.query(`SELECT banco_ref, link_boleto, pix FROM financeiro_pagamentos WHERE uuid = $1`, [uuid]))[0];
const gerar = (pagamentoUuid: string) => new GerarBoletoPagamentoUsecase(repo).execute({ companyUuid, pagamentoUuid });

describe("Boleto pelo Sicoob (756)", () => {
  beforeAll(async () => {
    process.env.SYSTEM_URL_API = "https://api.teste/";
    await dataSource.initialize();
  });
  beforeEach(async () => {
    transacao = dataSource.createQueryRunner();
    await transacao.startTransaction();
    const database = { query: (sql: string, valores?: unknown[]) => transacao.query(sql, valores as any[]) } as any;
    hub = new ConnectionHub({ database, http: http as any });
    repo = new GerarBoletoPagamentoRepository(hub);
    await transacao.query(
      `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, 'test-boleto-sicoob', 'Empresa Teste Sicoob', '00000000000000')`,
      [companyUuid],
    );
    Object.values(http).forEach((metodo) => metodo.reset());
    http.get.resolves({ data: { resultado: { situacaoBoleto: "Em Aberto", pdfBoleto: Buffer.from("%PDF-teste").toString("base64") } } });
    http.post.resolves({ data: { resultado: { nossoNumero: 222, valor: 100 } } });
  });
  afterEach(async () => {
    await transacao.rollbackTransaction();
    await transacao.release();
  });
  afterAll(async () => {
    await dataSource.destroy();
    if (apiOriginal === undefined) delete process.env.SYSTEM_URL_API;
    else process.env.SYSTEM_URL_API = apiOriginal;
  });

  test("emite no sandbox com os campos exigidos e sem opcionais vazios", async () => {
    await conta(JSON.stringify(CREDENCIAIS));
    await endereco();
    const uuid = await pagamento();
    await gerar(uuid);

    const [url, corpo, config] = http.post.firstCall.args;
    expect(url).toBe(`${SANDBOX}/boletos`);
    expect(config.headers).toMatchObject({ client_id: "CLIENT", Authorization: "Bearer TOKEN" });
    expect(corpo).toMatchObject({
      numeroCliente: 25546454,
      codigoModalidade: 1,
      numeroContaCorrente: 123456,
      valor: 100,
      dataVencimento: vencimento,
      tipoDesconto: 0,
      tipoMulta: 0,
      tipoJurosMora: 3,
      codigoProtesto: 3,
      codigoNegativacao: 3,
    });
    expect(corpo.pagador).toEqual({
      numeroCpfCnpj: documento,
      nome: "Teste",
      endereco: "Rua das Flores, 10",
      bairro: "Centro",
      cidade: "Cuiabá",
      cep: "78000000",
      uf: "MT",
    });
    expect(corpo).not.toHaveProperty("mensagensInstrucao");
    const salvo = await buscar(uuid);
    expect(salvo.banco_ref).toBe("222");
    expect(salvo.link_boleto).toMatch(new RegExp(`^https://api\\.teste/boletos/${uuid}/[0-9a-f-]{36}$`));
  });

  test("leva desconto, multa e juros do aluguel", async () => {
    await conta(JSON.stringify(CREDENCIAIS));
    await endereco();
    const p = await repo.buscarPagamento(companyUuid, await pagamento());
    const gateway = new GerarBoletoPagamentoGatewaySicoob(hub);
    const encargos = { descontoTipo: "valor" as const, desconto: 15, multaPct: 2, jurosMesPct: 1, descricao: "Aluguel 07/2026" };
    p.props.encargos = encargos;
    await gateway.gerarBoleto(p);
    const diaSeguinte = ApiDate.addDay(vencimento, 1, "YYYY-MM-DD");
    expect(http.post.firstCall.args[1]).toMatchObject({
      tipoDesconto: 1,
      dataPrimeiroDesconto: vencimento,
      valorPrimeiroDesconto: 15,
      tipoMulta: 2,
      dataMulta: diaSeguinte,
      valorMulta: 2,
      tipoJurosMora: 2,
      dataJurosMora: diaSeguinte,
      valorJurosMora: 1,
      mensagensInstrucao: ["Aluguel 07/2026"],
    });
    p.props.encargos = { ...encargos, descontoTipo: "percentual", desconto: 5 };
    await gateway.gerarBoleto(p);
    expect(http.post.secondCall.args[1]).toMatchObject({ tipoDesconto: 2, valorPrimeiroDesconto: 5 });
  });

  test("em produção busca o token com o certificado antes de emitir", async () => {
    await conta(JSON.stringify({ clientId: "CLIENT", numeroCliente: 1, certificado: "CERT", chavePrivada: "CHAVE" }), "PROD");
    await endereco();
    http.post.onFirstCall().resolves({ data: { access_token: "TOKEN_PROD" } });
    await gerar(await pagamento());
    const [urlToken, form, configToken] = http.post.firstCall.args;
    expect(urlToken).toBe("https://auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token");
    expect(form).toBe("grant_type=client_credentials&client_id=CLIENT&scope=boletos_inclusao+boletos_consulta+boletos_alteracao");
    expect(configToken.httpsAgent.options).toMatchObject({ cert: "CERT", key: "CHAVE" });
    expect(http.post.secondCall.args[0]).toBe(`${PROD}/boletos`);
    expect(http.post.secondCall.args[2].headers.Authorization).toBe("Bearer TOKEN_PROD");
    expect(http.post.secondCall.args[2].httpsAgent).toBe(configToken.httpsAgent);
  });

  test("baixa o boleto atual antes de emitir; já baixado, só emite", async () => {
    await conta(JSON.stringify(CREDENCIAIS));
    await endereco();
    await gerar(await pagamento("111"));
    expect(http.get.firstCall.args[1].params.nossoNumero).toBe(111);
    expect(http.post.args.map(([url]) => url)).toEqual([`${SANDBOX}/boletos/111/baixar`, `${SANDBOX}/boletos`]);
    http.post.resetHistory();
    http.get.resolves({ data: { resultado: { situacaoBoleto: "Baixado" } } });
    await gerar(await pagamento("111"));
    expect(http.post.args.map(([url]) => url)).toEqual([`${SANDBOX}/boletos`]);
  });

  test("não baixa nem emite se já foi pago, se é de outro gateway ou se falta endereço", async () => {
    await conta(JSON.stringify(CREDENCIAIS));
    const semEndereco = await pagamento("111");
    await expect(gerar(semEndereco)).rejects.toThrow("exige o endereço do pagador");
    await endereco();
    http.get.resolves({ data: { resultado: { situacaoBoleto: "Liquidado" } } });
    await expect(gerar(semEndereco)).rejects.toThrow("não está mais em aberto");
    await expect(gerar(await pagamento("pay_antigo"))).rejects.toThrow("não foi emitido pelo Sicoob");
    expect(http.post.called).toBe(false);
    expect(await buscar(semEndereco)).toEqual({ banco_ref: "111", link_boleto: "link-antigo", pix: null });
  });

  test("com Gerar Pix na conta pede o QR Code e grava o copia e cola; sem pix não pede", async () => {
    await endereco();
    await conta(JSON.stringify(CREDENCIAIS));
    await transacao.query(`UPDATE financeiro_contas_bancarias SET gerar_pix = true WHERE company_uuid = $1`, [companyUuid]);
    http.post.resolves({ data: { resultado: { nossoNumero: 222, qrCode: "000201-pix" } } });
    const comPix = await pagamento();
    await gerar(comPix);
    expect(http.post.lastCall.args[1].codigoCadastrarPIX).toBe(1);
    expect((await buscar(comPix)).pix).toBe("000201-pix");

    // Cooperativa sem liberação: o boleto sai sem Pix.
    http.post.resolves({ data: { resultado: { nossoNumero: 223, descricaoRejeicaoPix: "Modalidade não permitida" } } });
    await gerar(comPix);
    expect(await buscar(comPix)).toMatchObject({ banco_ref: "223", pix: null });

    await transacao.query(`UPDATE financeiro_contas_bancarias SET gerar_pix = false WHERE company_uuid = $1`, [companyUuid]);
    await gerar(await pagamento());
    expect(http.post.lastCall.args[1]).not.toHaveProperty("codigoCadastrarPIX");
  });

  test("erro do Sicoob vira 400 com o motivo dele", async () => {
    await conta(JSON.stringify(CREDENCIAIS));
    await endereco();
    http.post.rejects({ response: { status: 401, data: { mensagens: [{ mensagem: "Beneficiário inválido", codigo: "1" }] } } });
    await expect(gerar(await pagamento())).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining("Beneficiário inválido") });
  });

  test("credenciais incompletas são apontadas sem chamar o Sicoob", async () => {
    await endereco();
    await conta("chave-solta");
    const uuid = await pagamento();
    await expect(gerar(uuid)).rejects.toThrow("deve ser um JSON");
    await transacao.query(`UPDATE financeiro_contas_bancarias SET chave_api = '{"clientId":"x"}', ambiente = 'PROD' WHERE company_uuid = $1`, [
      companyUuid,
    ]);
    await expect(gerar(uuid)).rejects.toThrow("numeroCliente, certificado, chavePrivada");
    expect(http.post.called).toBe(false);
  });

  test("a chave do Sicoob nunca vai para o Asaas", async () => {
    await conta(JSON.stringify(CREDENCIAIS));
    await expect(new RemoverPagamentoGatewayAsaas(hub).cancelarBoleto({ companyUuid, bancoRef: "222" })).rejects.toThrow("não encontrada");
    expect(http.get.called).toBe(false);
  });

  test("o link público abre o PDF; chave errada ou boleto substituído dão 404", async () => {
    await conta(JSON.stringify(CREDENCIAIS));
    await endereco();
    const uuid = await pagamento();
    await gerar(uuid);
    const chaveDe = async () => (await buscar(uuid)).link_boleto.split("/").pop();
    const chave = await chaveDe();
    const abrir = new AbrirBoletoUsecase(repo, new GerarBoletoPagamentoGatewaySicoob(hub));
    expect((await abrir.execute({ pagamentoUuid: uuid, chave })).toString()).toBe("%PDF-teste");
    expect(http.get.lastCall.args[0]).toBe(`${SANDBOX}/boletos/segunda-via`);
    for (const errada of [randomUUID(), "%"]) {
      await expect(abrir.execute({ pagamentoUuid: uuid, chave: errada })).rejects.toMatchObject({ statusCode: 404 });
    }
    await gerar(uuid);
    await expect(abrir.execute({ pagamentoUuid: uuid, chave })).rejects.toMatchObject({ statusCode: 404 });
    expect((await abrir.execute({ pagamentoUuid: uuid, chave: await chaveDe() })).toString()).toBe("%PDF-teste");
  });
});
