import dataSource from "src/@infra/database/datasource";
import { criarServicosNasCategorias } from "../../__test__/arvore.fixture";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { CriarPedidoUsecase } from "../../pedidos/criarPedido.usecase";
import { PedidosRepository } from "../../pedidos/pedidos.repository";
import { PessoaServico } from "../../pessoas/pessoas.repository";
import { AvisosRepository } from "../avisos.repository";
import { EnviarAvisosUsecase } from "../enviarAvisos.usecase";

const id = (n: number) => `b0db0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const U = { cliente: id(11), ouro: id(12), prata: id(13), clienteB: id(14), ouroB: id(15) };
const P = { cliente: id(21), ouro: id(22), prata: id(23), clienteB: id(24), ouroB: id(25) };
const PR = { ouro: id(42), prata: id(43), ouroB: id(44) };
const PLANO = { ouro: id(61), prata: id(62), ouroB: id(63) };
const CAT = id(71);
const CAT_B = id(72);
const SP = 3550308;
const DOMINIO = "avisos-teste.kehila.test";

async function limpar() {
  for (const t of ["servico_conversas", "servico_avisos", "servico_pedidos", "servico_prestador_cidades", "servico_prestador_servicos", "servico_prestadores", "servico_planos", "servico_servicos", "servico_grupos", "servico_categorias", "servico_pessoas"]) {
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = ANY($1)`, [[A, B]]);
  }
  await dataSource.query(`DELETE FROM auth_company_domains WHERE company_uuid = ANY($1)`, [[A, B]]);
}

let SERVICO: Record<string, string>;

describe("envio dos avisos em ondas", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const criar = new CriarPedidoUsecase(new PedidosRepository(hub));
  const notificador = { emitirParaPessoa: jest.fn(), estaOnline: jest.fn(() => false) };
  const config = { layout: jest.fn(async (_c: string) => ({ nomeApp: "App Teste" })) };
  let sms: { execute: jest.Mock };
  let email: { execute: jest.Mock };
  let usecase: EnviarAvisosUsecase;

  const cliente = { uuid: P.cliente } as PessoaServico;
  const avisoDe = async (pedido: string, prestador: string) => (await dataSource.query(`SELECT * FROM servico_avisos WHERE pedido_uuid = $1 AND prestador_uuid = $2`, [pedido, prestador]))[0];
  const novoPedido = async () => (await criar.execute(A, cliente, { servicoUuid: SERVICO[CAT], descricao: "Preciso", endereco: { bairro: "Centro", cidadeIbge: SP } })).uuid;
  const daquiA = (min: number) => new Date(Date.now() + min * 60_000);

  beforeAll(async () => {
    await dataSource.initialize();
    await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, 'test-serv-av-a', 'Empresa Teste Servicos Avisos', '00000000000000'), ($2, 'test-serv-av-b', 'Empresa Teste Servicos Avisos B', '00000000000000') ON CONFLICT DO NOTHING`, [A, B]);
    await limpar();
    let n = 0;
    for (const u of Object.values(U)) {
      await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, 'Teste Servicos Avisos', $2) ON CONFLICT DO NOTHING`, [u, `9998000${String(++n).padStart(4, "0")}`]);
    }
  });

  beforeEach(async () => {
    await limpar();
    jest.clearAllMocks();
    config.layout.mockImplementation(async () => ({ nomeApp: "App Teste" }));
    sms = { execute: jest.fn(async () => undefined) };
    email = { execute: jest.fn(async () => undefined) };
    usecase = new EnviarAvisosUsecase(new AvisosRepository(hub), sms, email, config, notificador);
    await dataSource.query(`INSERT INTO auth_company_domains (uuid, company_uuid, domain, active) VALUES (gen_random_uuid(), $1, $2, true)`, [A, DOMINIO]);
    const pessoas: [string, string, string | null][] = [[P.cliente, U.cliente, null], [P.ouro, U.ouro, "ouro@teste.com"], [P.prata, U.prata, null]];
    let n = 0;
    for (const [p, u, e] of pessoas) {
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, email) VALUES ($1, $2, $3, 'PF', 'Pessoa Av', $4, $5)`, [p, A, u, `9998000${String(++n).padStart(4, "0")}`, e]);
    }
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, ativa) VALUES ($1, $2, 'Eletricista', true), ($3, $4, 'Eletricista B', true)`, [CAT, A, CAT_B, B]);
    SERVICO = await criarServicosNasCategorias([CAT, CAT_B]);
    await dataSource.query(`UPDATE servico_servicos SET nome = 'Geladeira' WHERE uuid = $1`, [SERVICO[CAT]]);
    await dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, atraso_aviso_minutos, ativo) VALUES ($1, $3, 'Ouro', 1, 0, true), ($2, $3, 'Prata', 2, 30, true)`, [PLANO.ouro, PLANO.prata, A]);
    for (const [pr, pessoa, plano] of [[PR.ouro, P.ouro, PLANO.ouro], [PR.prata, P.prata, PLANO.prata]]) {
      await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, plano_uuid) VALUES ($1, $2, $3, 'aprovado', $4)`, [pr, A, pessoa, plano]);
      await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES (gen_random_uuid(), $1, $2, $3)`, [A, pr, SERVICO[CAT]]);
      await dataSource.query(`INSERT INTO servico_prestador_cidades (uuid, company_uuid, prestador_uuid, cidade_ibge, cidade, uf) VALUES (gen_random_uuid(), $1, $2, $3, 'X', 'XX')`, [A, pr, String(SP)]);
    }
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [Object.values(U)]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("envia só os vencidos, com SMS no formato do brief e e-mail, e não reenvia", async () => {
    const pedido = await novoPedido();

    expect(await usecase.execute({ empresas: [A] })).toBe(1);
    expect(sms.execute).toHaveBeenCalledTimes(1);
    expect(sms.execute).toHaveBeenCalledWith({
      companyUuid: A,
      destinatario: expect.stringMatching(/^\d{10,11}$/),
      mensagem: `App Teste: novo pedido de Geladeira em Centro. Veja: https://${DOMINIO}/pedidos/${pedido}`,
    });
    expect(email.execute).toHaveBeenCalledTimes(1);
    expect(email.execute).toHaveBeenCalledWith(expect.objectContaining({ destinatario: "ouro@teste.com", nomeAmigavel: "App Teste" }));
    expect(await avisoDe(pedido, PR.ouro)).toMatchObject({ canal: "sms", erro: null, enviado_em: expect.any(Date) });
    expect((await avisoDe(pedido, PR.prata)).enviado_em).toBeNull();
    expect(notificador.emitirParaPessoa).toHaveBeenCalledTimes(1);
    expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.ouro, "pedido:liberado", { pedidoUuid: pedido });

    expect(await usecase.execute({ empresas: [A] })).toBe(0);
    expect(sms.execute).toHaveBeenCalledTimes(1);

    // chega a onda da prata (30 min): só ela sai agora
    expect(await usecase.execute({ agora: daquiA(31), empresas: [A] })).toBe(1);
    expect(sms.execute).toHaveBeenCalledTimes(2);
    expect((await avisoDe(pedido, PR.prata)).canal).toBe("sms");
  });

  test("prestador com outro serviço do mesmo grupo não recebe aviso", async () => {
    const irmao = id(240);
    await dataSource.query(`INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome) SELECT $1, company_uuid, grupo_uuid, 'Fogao' FROM servico_servicos WHERE uuid = $2`, [irmao, SERVICO[CAT]]);
    await dataSource.query(`UPDATE servico_prestador_servicos SET servico_uuid = $1 WHERE prestador_uuid = $2`, [irmao, PR.prata]);
    const pedido = await novoPedido();
    expect(await avisoDe(pedido, PR.ouro)).toBeDefined();
    expect(await avisoDe(pedido, PR.prata)).toBeUndefined();
  });

  test("descarta o aviso de pedido que não está mais aberto", async () => {
    const pedido = await novoPedido();
    await dataSource.query(`UPDATE servico_pedidos SET status = 'cancelado' WHERE uuid = $1`, [pedido]);
    const agora = daquiA(31);
    expect(await usecase.execute({ agora, empresas: [A] })).toBe(0);
    expect(sms.execute).not.toHaveBeenCalled();
    expect(email.execute).not.toHaveBeenCalled();
    expect(notificador.emitirParaPessoa).not.toHaveBeenCalled();
    for (const pr of [PR.ouro, PR.prata]) {
      expect(await avisoDe(pedido, pr)).toMatchObject({ canal: null, enviado_em: expect.any(Date) });
    }
  });

  test("SMS falha e há e-mail: canal email com o erro registrado; falha nos dois: sem canal, com erro, e não repete", async () => {
    const pedido = await novoPedido();
    sms.execute.mockRejectedValue(new Error("gateway fora"));
    expect(await usecase.execute({ empresas: [A] })).toBe(1);
    expect(await avisoDe(pedido, PR.ouro)).toMatchObject({ canal: "email", erro: expect.stringContaining("gateway fora") });

    await dataSource.query(`UPDATE servico_avisos SET enviado_em = NULL, canal = NULL, erro = NULL WHERE pedido_uuid = $1`, [pedido]);
    email.execute.mockRejectedValue(new Error("smtp fora"));
    jest.clearAllMocks();
    config.layout.mockImplementation(async () => ({ nomeApp: "App Teste" }));
    expect(await usecase.execute({ empresas: [A] })).toBe(0);
    expect(await avisoDe(pedido, PR.ouro)).toMatchObject({ canal: null, erro: expect.stringContaining("smtp fora"), enviado_em: expect.any(Date) });
    // O pedido foi liberado para a pessoa mesmo sem aviso entregue.
    expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.ouro, "pedido:liberado", { pedidoUuid: pedido });
    expect(await usecase.execute({ empresas: [A] })).toBe(0);
    expect(sms.execute).toHaveBeenCalledTimes(1);
  });

  test("layout() lançando numa empresa não trava as outras; aviso fica com erro e não é reenviado", async () => {
    await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $3, $4, 'PF', 'Cliente B', '99980009001'), ($2, $3, $5, 'PF', 'Ouro B', '99980009002')`, [P.clienteB, P.ouroB, B, U.clienteB, U.ouroB]);
    await dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, atraso_aviso_minutos, ativo) VALUES ($1, $2, 'Ouro B', 1, 0, true)`, [PLANO.ouroB, B]);
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, plano_uuid) VALUES ($1, $2, $3, 'aprovado', $4)`, [PR.ouroB, B, P.ouroB, PLANO.ouroB]);
    await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES (gen_random_uuid(), $1, $2, $3)`, [B, PR.ouroB, SERVICO[CAT_B]]);
    await dataSource.query(`INSERT INTO servico_prestador_cidades (uuid, company_uuid, prestador_uuid, cidade_ibge, cidade, uf) VALUES (gen_random_uuid(), $1, $2, $3, 'X', 'XX')`, [B, PR.ouroB, String(SP)]);
    const pedidoA = await novoPedido();
    const pedidoB = (await criar.execute(B, { uuid: P.clienteB } as PessoaServico, { servicoUuid: SERVICO[CAT_B], descricao: "Preciso", endereco: { bairro: "Centro", cidadeIbge: SP } })).uuid;
    config.layout.mockImplementation(async (c: string) => {
      if (c === A) throw new Error("config quebrada");
      return { nomeApp: "App B" };
    });

    expect(await usecase.execute({ empresas: [A, B] })).toBeGreaterThanOrEqual(1);
    expect(await avisoDe(pedidoB, PR.ouroB)).toMatchObject({ canal: "sms", erro: null });
    expect(await avisoDe(pedidoA, PR.ouro)).toMatchObject({ canal: null, erro: expect.stringContaining("config quebrada"), enviado_em: expect.any(Date) });

    const enviadosA = sms.execute.mock.calls.filter(([i]: any) => i.companyUuid === A).length;
    expect(enviadosA).toBe(0);
    const total = sms.execute.mock.calls.length;
    await usecase.execute({ empresas: [A, B] });
    expect(sms.execute).toHaveBeenCalledTimes(total);
  });

  test("SERVICOS_AVISO_SMS=false: nenhum SMS de aviso, e-mail sai e pedido:liberado é emitido para todos", async () => {
    const original = process.env.SERVICOS_AVISO_SMS;
    process.env.SERVICOS_AVISO_SMS = "false";
    try {
      const pedido = await novoPedido();
      expect(await usecase.execute({ agora: daquiA(31), empresas: [A] })).toBe(1); // só a ouro tem e-mail
      expect(sms.execute).not.toHaveBeenCalled();
      expect(email.execute).toHaveBeenCalledTimes(1);
      expect(await avisoDe(pedido, PR.ouro)).toMatchObject({ canal: "email", erro: null });
      expect(await avisoDe(pedido, PR.prata)).toMatchObject({ canal: null, erro: null, enviado_em: expect.any(Date) });
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.ouro, "pedido:liberado", { pedidoUuid: pedido });
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.prata, "pedido:liberado", { pedidoUuid: pedido });
    } finally {
      if (original === undefined) delete process.env.SERVICOS_AVISO_SMS;
      else process.env.SERVICOS_AVISO_SMS = original;
    }
  });

  test("sem instante informado usa o now() do banco: libera o vencido e não o futuro", async () => {
    const pedido = await novoPedido();
    await dataSource.query(`UPDATE servico_avisos SET liberar_em = now() + interval '10 minutes' WHERE pedido_uuid = $1 AND prestador_uuid = $2`, [pedido, PR.prata]);
    await dataSource.query(`UPDATE servico_avisos SET liberar_em = now() - interval '1 second' WHERE pedido_uuid = $1 AND prestador_uuid = $2`, [pedido, PR.ouro]);
    expect(await usecase.execute({ empresas: [A] })).toBe(1);
    const [ouro] = await dataSource.query(`SELECT enviado_em <= now() AND enviado_em > now() - interval '1 minute' AS agora FROM servico_avisos WHERE pedido_uuid = $1 AND prestador_uuid = $2`, [pedido, PR.ouro]);
    expect(ouro.agora).toBe(true);
    expect((await avisoDe(pedido, PR.prata)).enviado_em).toBeNull();
  });

  test("sem e-mail cadastrado, só SMS", async () => {
    await novoPedido();
    await usecase.execute({ agora: daquiA(31), empresas: [A] });
    expect(sms.execute).toHaveBeenCalledTimes(2);
    expect(email.execute).toHaveBeenCalledTimes(1); // só a ouro tem e-mail
  });

  test("duas execuções concorrentes (conexões reais) não enviam em dobro", async () => {
    const pedido = await novoPedido();
    const chamadas = new Map<string, number>();
    const lento = { execute: jest.fn(async (i: any) => {
      chamadas.set(i.destinatario, (chamadas.get(i.destinatario) ?? 0) + 1);
      await new Promise((r) => setTimeout(r, 200));
    }) };
    const novo = () => new EnviarAvisosUsecase(new AvisosRepository(hub), lento, email, config, notificador);
    const agora = daquiA(31);
    const [a, b] = await Promise.all([novo().execute({ agora, empresas: [A] }), novo().execute({ agora, empresas: [A] })]);

    expect(a + b).toBe(2);
    expect(lento.execute).toHaveBeenCalledTimes(2);
    expect([...chamadas.values()]).toEqual([1, 1]);
    expect(email.execute).toHaveBeenCalledTimes(1);
    expect((await avisoDe(pedido, PR.ouro)).enviado_em).not.toBeNull();
    expect((await avisoDe(pedido, PR.prata)).enviado_em).not.toBeNull();
  });
});
