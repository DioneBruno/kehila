import dataSource from "src/@infra/database/datasource";
import { criarServicosNasCategorias } from "../../__test__/arvore.fixture";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PessoaServico } from "../../pessoas/pessoas.repository";
import { CancelarPedidoUsecase } from "../../pedidos/acoesPedido.usecases";
import { CriarPedidoUsecase } from "../../pedidos/criarPedido.usecase";
import { PedidosRepository } from "../../pedidos/pedidos.repository";
import { ConversasRepository } from "../conversas.repository";
import { EnviarMensagemUsecase, IniciarInteresseUsecase, ListarConversasUsecase, ListarMensagensUsecase, MarcarLidasUsecase } from "../conversas.usecases";
import { EmailAgrupado } from "../emailAgrupado";
import { NotificarMensagem } from "../notificarMensagem";

const id = (n: number) => `b0dc0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const U = { cliente: id(11), ouro: id(12), prata: id(13), suspenso: id(14), terceiro: id(15), outraEmp: id(16) };
const P = { cliente: id(21), ouro: id(22), prata: id(23), suspenso: id(24), terceiro: id(25), outraEmp: id(26) };
const PR = { ouro: id(42), prata: id(43), suspenso: id(44), outraEmp: id(46) };
const PLANO = { ouro: id(61), prata: id(62), outraEmp: id(63) };
const CAT = id(71);
const CAT_B = id(72);
const SP = 3550308;
const DOMINIO = "servicos-conversas.teste.com";

const cliente = (uuid = P.cliente) => ({ uuid }) as PessoaServico;

async function erro(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

async function limpar() {
  await dataSource.query(`UPDATE servico_pessoas SET foto_arquivo_uuid = NULL WHERE company_uuid = ANY($1)`, [[A, B]]);
  await dataSource.query(`DELETE FROM auth_company_domains WHERE company_uuid = ANY($1)`, [[A, B]]);
  for (const t of ["servico_email_envios", "servico_mensagens", "servico_arquivos", "servico_conversas", "servico_avisos", "servico_pedidos", "servico_prestador_cidades", "servico_prestador_servicos", "servico_prestadores", "servico_planos", "servico_servicos", "servico_grupos", "servico_categorias", "servico_pessoas"]) {
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = ANY($1)`, [[A, B]]);
  }
}

let SERVICO: Record<string, string>;

describe("conversas e mensagens", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const pedidos = new PedidosRepository(hub);
  const criarPedido = new CriarPedidoUsecase(pedidos);
  let notificador: { emitirParaPessoa: jest.Mock; estaOnline: jest.Mock };
  let email: { execute: jest.Mock };
  let interesse: IniciarInteresseUsecase;
  let enviar: EnviarMensagemUsecase;
  let mensagens: ListarMensagensUsecase;
  let lidas: MarcarLidasUsecase;
  let conversas: ListarConversasUsecase;
  let cancelar: CancelarPedidoUsecase;

  async function pedidoHa(minutos: number, titulo = "Pia entupida") {
    const { uuid } = await criarPedido.execute(A, cliente(), { servicoUuid: SERVICO[CAT], titulo, descricao: "Preciso de ajuda", endereco: { bairro: "Centro", cidadeIbge: SP } });
    await dataSource.query(`UPDATE servico_pedidos SET created_at = now() - $2 * interval '1 minute' WHERE uuid = $1`, [uuid, minutos]);
    await dataSource.query(`UPDATE servico_avisos a SET liberar_em = p.created_at + pl.atraso_aviso_minutos * interval '1 minute'
        FROM servico_pedidos p, servico_prestadores pr, servico_planos pl
       WHERE a.pedido_uuid = p.uuid AND p.uuid = $1 AND pr.uuid = a.prestador_uuid AND pl.uuid = pr.plano_uuid`, [uuid]);
    return uuid;
  }

  /** Conversa ouro/cliente já aberta, com a mensagem de interesse. */
  async function conversaAberta() {
    const pedido = await pedidoHa(5);
    const { conversaUuid } = await interesse.execute(A, P.ouro, pedido, { texto: "Posso ajudar" });
    return { pedido, conversaUuid };
  }

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [u, t] of [[A, "test-serv-cv-a"], [B, "test-serv-cv-b"]]) {
      await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos CV', '00000000000000') ON CONFLICT DO NOTHING`, [u, t]);
    }
    await limpar();
    let n = 0;
    for (const u of Object.values(U)) {
      await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, 'Teste Servicos CV', $2) ON CONFLICT DO NOTHING`, [u, `9997911${String(++n).padStart(4, "0")}`]);
    }
  });

  beforeEach(async () => {
    await limpar();
    notificador = { emitirParaPessoa: jest.fn(), estaOnline: jest.fn(() => false) };
    email = { execute: jest.fn(async () => undefined) };
    const repo = new ConversasRepository(hub);
    const notificar = new NotificarMensagem(notificador, new EmailAgrupado(hub, email, { layout: async () => ({ nomeApp: "App Teste" }) }));
    interesse = new IniciarInteresseUsecase(repo, notificar);
    enviar = new EnviarMensagemUsecase(repo, notificar);
    mensagens = new ListarMensagensUsecase(repo);
    lidas = new MarcarLidasUsecase(repo, notificador);
    conversas = new ListarConversasUsecase(repo, { generatePresignerUrl: async (p: string) => `https://s3/${p}` } as any);
    cancelar = new CancelarPedidoUsecase(pedidos, notificador);

    let n = 0;
    for (const [k, p] of Object.entries(P)) {
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, email) VALUES ($1, $2, $3, 'PF', $4, $5, $6)`, [p, k === "outraEmp" ? B : A, (U as any)[k], `Pessoa ${k}`, `9997911${String(++n).padStart(4, "0")}`, `${k}@teste.com`]);
    }
    await dataSource.query(`INSERT INTO auth_company_domains (uuid, company_uuid, domain, active) VALUES (gen_random_uuid(), $1, $2, true)`, [A, DOMINIO]);
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, ativa) VALUES ($1, $3, 'Cat CV', true), ($2, $4, 'Cat B', true)`, [CAT, CAT_B, A, B]);
    SERVICO = await criarServicosNasCategorias([CAT, CAT_B]);
    await dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, atraso_aviso_minutos, ativo) VALUES ($1, $4, 'Ouro', 1, 0, true), ($2, $4, 'Prata', 2, 30, true), ($3, $5, 'Ouro B', 1, 0, true)`, [PLANO.ouro, PLANO.prata, PLANO.outraEmp, A, B]);
    const prestadores: [string, string, string, string, string, string][] = [
      [PR.ouro, P.ouro, A, PLANO.ouro, "aprovado", CAT],
      [PR.prata, P.prata, A, PLANO.prata, "aprovado", CAT],
      [PR.suspenso, P.suspenso, A, PLANO.ouro, "aprovado", CAT],
      [PR.outraEmp, P.outraEmp, B, PLANO.outraEmp, "aprovado", CAT_B],
    ];
    for (const [pr, pessoa, c, plano, status, cat] of prestadores) {
      await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, plano_uuid, nota_media) VALUES ($1, $2, $3, $4, $5, 4.5)`, [pr, c, pessoa, status, plano]);
      await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES (gen_random_uuid(), $1, $2, $3)`, [c, pr, SERVICO[cat]]);
      await dataSource.query(`INSERT INTO servico_prestador_cidades (uuid, company_uuid, prestador_uuid, cidade_ibge, cidade, uf) VALUES (gen_random_uuid(), $1, $2, $3, 'São Paulo', 'SP')`, [c, pr, String(SP)]);
    }
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [Object.values(U)]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  describe("interesse", () => {
    test("cria a conversa e a primeira mensagem, avisa o cliente", async () => {
      const pedido = await pedidoHa(5);
      const { conversaUuid } = await interesse.execute(A, P.ouro, pedido, { texto: "  Posso ajudar  " });
      const [conv] = await dataSource.query(`SELECT * FROM servico_conversas WHERE uuid = $1`, [conversaUuid]);
      expect(conv).toMatchObject({ pedido_uuid: pedido, prestador_uuid: PR.ouro, status: "ativa" });
      expect(conv.ultima_mensagem_em).not.toBeNull();
      const msgs = await dataSource.query(`SELECT texto, autor_pessoa_uuid, sistema FROM servico_mensagens WHERE conversa_uuid = $1`, [conversaUuid]);
      expect(msgs).toEqual([{ texto: "Posso ajudar", autor_pessoa_uuid: P.ouro, sistema: false }]);
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.cliente, "mensagem:nova", { conversaUuid, mensagemUuid: expect.any(String) });
    });

    test("antes da onda, prestador não aprovado, pedido não aberto, o próprio cliente e outra empresa: 404", async () => {
      const aos10 = await pedidoHa(10);
      expect(await erro(() => interesse.execute(A, P.prata, aos10, { texto: "oi" }))).toEqual({ status: 404, message: "Pedido não encontrado" });

      const aberto = await pedidoHa(60);
      await dataSource.query(`UPDATE servico_prestadores SET status = 'suspenso' WHERE uuid = $1`, [PR.suspenso]);
      expect(await erro(() => interesse.execute(A, P.suspenso, aberto, { texto: "oi" }))).toEqual({ status: 404, message: "Pedido não encontrado" });
      expect(await erro(() => interesse.execute(B, P.outraEmp, aberto, { texto: "oi" }))).toMatchObject({ status: 404 });
      expect(await erro(() => interesse.execute(A, P.terceiro, aberto, { texto: "oi" }))).toMatchObject({ status: 404 });

      await dataSource.query(`UPDATE servico_pedidos SET status = 'cancelado' WHERE uuid = $1`, [aberto]);
      expect(await erro(() => interesse.execute(A, P.ouro, aberto, { texto: "oi" }))).toMatchObject({ status: 404 });
      expect(await erro(() => interesse.execute(A, P.ouro, "nao-e-uuid", { texto: "oi" }))).toMatchObject({ status: 404 });
      expect(await dataSource.query(`SELECT 1 FROM servico_conversas WHERE company_uuid = $1`, [A])).toEqual([]);
    });

    test("aos 30 min o prestador de prata já pode (limite da onda)", async () => {
      const pedido = await pedidoHa(30);
      await expect(interesse.execute(A, P.prata, pedido, { texto: "oi" })).resolves.toHaveProperty("conversaUuid");
    });

    test("texto obrigatório, de 1 a 2000 caracteres", async () => {
      const pedido = await pedidoHa(5);
      for (const texto of [undefined, "", "   ", 5]) {
        expect(await erro(() => interesse.execute(A, P.ouro, pedido, { texto }))).toMatchObject({ status: 400 });
      }
      expect(await erro(() => interesse.execute(A, P.ouro, pedido, { texto: "a".repeat(2001) }))).toMatchObject({ status: 400 });
      await expect(interesse.execute(A, P.ouro, pedido, { texto: "a".repeat(2000) })).resolves.toBeDefined();
    });

    test("duas vezes: mesma conversa, duas mensagens", async () => {
      const pedido = await pedidoHa(5);
      const a = await interesse.execute(A, P.ouro, pedido, { texto: "um" });
      const b = await interesse.execute(A, P.ouro, pedido, { texto: "dois" });
      expect(b.conversaUuid).toBe(a.conversaUuid);
      const [c] = await dataSource.query(`SELECT count(*)::int AS n FROM servico_conversas WHERE pedido_uuid = $1`, [pedido]);
      const [m] = await dataSource.query(`SELECT count(*)::int AS n FROM servico_mensagens WHERE conversa_uuid = $1`, [a.conversaUuid]);
      expect([c.n, m.n]).toEqual([1, 2]);
    });

    test("simultâneos: uma conversa só", async () => {
      const pedido = await pedidoHa(5);
      const r = await Promise.all([1, 2, 3].map((i) => interesse.execute(A, P.ouro, pedido, { texto: `m${i}` })));
      expect(new Set(r.map((x) => x.conversaUuid)).size).toBe(1);
    });
  });

  describe("participantes e mensagens", () => {
    test("terceiro, outra empresa e uuid malformado não leem, não escrevem, não marcam lidas: 404", async () => {
      const { conversaUuid } = await conversaAberta();
      const nao = { status: 404, message: "Conversa não encontrada" };
      for (const quem of [[A, P.terceiro], [A, P.prata], [B, P.outraEmp]] as const) {
        expect(await erro(() => mensagens.execute(quem[0], quem[1], conversaUuid))).toEqual(nao);
        expect(await erro(() => enviar.execute(quem[0], quem[1], conversaUuid, { texto: "oi" }))).toEqual(nao);
        expect(await erro(() => lidas.execute(quem[0], quem[1], conversaUuid))).toEqual(nao);
      }
      expect(await erro(() => mensagens.execute(A, P.cliente, "xx"))).toEqual(nao);
    });

    test("cliente e prestador conversam; ultima_mensagem_em avança; o outro é avisado", async () => {
      const { conversaUuid } = await conversaAberta();
      await dataSource.query(`UPDATE servico_conversas SET ultima_mensagem_em = now() - interval '1 hour' WHERE uuid = $1`, [conversaUuid]);
      notificador.emitirParaPessoa.mockClear();
      const { uuid } = await enviar.execute(A, P.cliente, conversaUuid, { texto: "Pode vir amanhã?" });
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.ouro, "mensagem:nova", { conversaUuid, mensagemUuid: uuid });
      const [c] = await dataSource.query(`SELECT ultima_mensagem_em > now() - interval '1 minute' AS recente FROM servico_conversas WHERE uuid = $1`, [conversaUuid]);
      expect(c.recente).toBe(true);
      const { mensagens: lista } = await mensagens.execute(A, P.ouro, conversaUuid);
      expect(lista.map((m) => [m.texto, m.minha])).toEqual([["Posso ajudar", true], ["Pode vir amanhã?", false]]);
    });

    test("mensagem vazia, longa demais ou arquivoUuid malformado: 400", async () => {
      const { conversaUuid } = await conversaAberta();
      expect(await erro(() => enviar.execute(A, P.cliente, conversaUuid, {}))).toMatchObject({ status: 400 });
      expect(await erro(() => enviar.execute(A, P.cliente, conversaUuid, { texto: "  " }))).toMatchObject({ status: 400 });
      expect(await erro(() => enviar.execute(A, P.cliente, conversaUuid, { texto: "a".repeat(2001) }))).toMatchObject({ status: 400 });
      expect(await erro(() => enviar.execute(A, P.cliente, conversaUuid, { arquivoUuid: "x" }))).toEqual({ status: 400, message: "Arquivo inválido" });
    });

    test("conversa somente_leitura: 409 ao enviar; cancelar o pedido encerra a conversa", async () => {
      const { pedido, conversaUuid } = await conversaAberta();
      await cancelar.execute(A, P.cliente, pedido);
      expect(await erro(() => enviar.execute(A, P.ouro, conversaUuid, { texto: "oi" }))).toEqual({ status: 409, message: "Conversa encerrada" });
      expect(await erro(() => enviar.execute(A, P.cliente, conversaUuid, { texto: "oi" }))).toEqual({ status: 409, message: "Conversa encerrada" });
      // ainda dá para ler
      const { mensagens: lista } = await mensagens.execute(A, P.ouro, conversaUuid);
      expect(lista.at(-1)).toMatchObject({ sistema: true, texto: "O cliente cancelou o pedido", minha: false });
    });

    test("suspenso responde conversa ativa, mas não inicia nova", async () => {
      const antigo = await pedidoHa(5, "Antigo");
      const { conversaUuid } = await interesse.execute(A, P.suspenso, antigo, { texto: "oi" });
      await dataSource.query(`UPDATE servico_prestadores SET status = 'suspenso' WHERE uuid = $1`, [PR.suspenso]);
      await expect(enviar.execute(A, P.suspenso, conversaUuid, { texto: "ainda aqui" })).resolves.toHaveProperty("uuid");
      const novo = await pedidoHa(5, "Novo");
      expect(await erro(() => interesse.execute(A, P.suspenso, novo, { texto: "oi" }))).toEqual({ status: 404, message: "Pedido não encontrado" });
    });
  });

  describe("arquivo na mensagem", () => {
    async function arquivo(extra: { dono?: string | null; autor?: string; confirmado?: boolean; midia?: string; donoTipo?: string } = {}, conversa?: string) {
      const uuid = id(800 + Math.floor(Math.random() * 100000));
      await dataSource.query(
        `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, dono_uuid, midia, path, confirmado, enviado_por_pessoa_uuid) VALUES ($1, $2, $3, $4, $5, 'p', $6, $7)`,
        [uuid, A, extra.donoTipo ?? "mensagem", extra.dono === undefined ? conversa : extra.dono, extra.midia ?? "foto", extra.confirmado ?? true, extra.autor ?? P.cliente],
      );
      return uuid;
    }

    test("arquivo confirmado, desta conversa e do autor: ok (com ou sem texto)", async () => {
      const { conversaUuid } = await conversaAberta();
      const foto = await arquivo({}, conversaUuid);
      const audio = await arquivo({ midia: "audio" }, conversaUuid);
      await expect(enviar.execute(A, P.cliente, conversaUuid, { arquivoUuid: foto })).resolves.toBeDefined();
      await expect(enviar.execute(A, P.cliente, conversaUuid, { arquivoUuid: audio, texto: "ouça" })).resolves.toBeDefined();
      const { mensagens: lista } = await mensagens.execute(A, P.ouro, conversaUuid);
      expect(lista.at(-2)!.arquivo).toMatchObject({ uuid: foto, midia: "foto" });
      expect(lista.at(-1)).toMatchObject({ texto: "ouça", arquivo: { uuid: audio, midia: "audio" } });
    });

    test("arquivo de outro autor, de outra conversa, não confirmado, de outro tipo, vídeo, inexistente ou já usado: 400", async () => {
      const { conversaUuid, pedido } = await conversaAberta();
      const { conversaUuid: outra } = await interesse.execute(A, P.prata, await pedidoHa(40), { texto: "oi" });
      const ruins = [
        await arquivo({ autor: P.ouro }, conversaUuid),
        await arquivo({}, outra),
        await arquivo({ confirmado: false }, conversaUuid),
        await arquivo({ donoTipo: "pedido", dono: pedido }, conversaUuid),
        await arquivo({ dono: null }, conversaUuid),
        await arquivo({ midia: "video" }, conversaUuid),
        id(999999),
      ];
      for (const arquivoUuid of ruins) {
        expect(await erro(() => enviar.execute(A, P.cliente, conversaUuid, { texto: "x", arquivoUuid }))).toEqual({ status: 400, message: "Arquivo inválido" });
      }
      const usado = await arquivo({}, conversaUuid);
      await enviar.execute(A, P.cliente, conversaUuid, { arquivoUuid: usado });
      expect(await erro(() => enviar.execute(A, P.cliente, conversaUuid, { arquivoUuid: usado }))).toEqual({ status: 400, message: "Arquivo inválido" });
    });
  });

  describe("paginação e lidas", () => {
    test("50 por página, das mais novas; resposta cronológica; antesDe pagina sem repetir", async () => {
      const { conversaUuid } = await conversaAberta();
      for (let i = 2; i <= 120; i++) {
        await dataSource.query(
          `INSERT INTO servico_mensagens (uuid, company_uuid, conversa_uuid, autor_pessoa_uuid, texto, created_at) VALUES ($1, $2, $3, $4, $5, now() + $6 * interval '1 second')`,
          [id(10000 + i), A, conversaUuid, P.cliente, `m${i}`, i],
        );
      }
      const p1 = await mensagens.execute(A, P.ouro, conversaUuid);
      expect(p1.mensagens).toHaveLength(50);
      expect(p1.temMais).toBe(true);
      expect([p1.mensagens[0].texto, p1.mensagens[49].texto]).toEqual(["m71", "m120"]);
      const p2 = await mensagens.execute(A, P.ouro, conversaUuid, p1.mensagens[0].uuid);
      expect([p2.mensagens[0].texto, p2.mensagens[49].texto, p2.temMais]).toEqual(["m21", "m70", true]);
      const p3 = await mensagens.execute(A, P.ouro, conversaUuid, p2.mensagens[0].uuid);
      expect(p3.mensagens.map((m) => m.texto)).toEqual(["Posso ajudar", ...Array.from({ length: 19 }, (_, i) => `m${i + 2}`)]);
      expect(p3.temMais).toBe(false);
    });

    test("antesDe malformado ou de outra conversa: 400", async () => {
      const { conversaUuid } = await conversaAberta();
      const { conversaUuid: outra } = await interesse.execute(A, P.prata, await pedidoHa(40), { texto: "oi" });
      const [m] = await dataSource.query(`SELECT uuid FROM servico_mensagens WHERE conversa_uuid = $1`, [outra]);
      expect(await erro(() => mensagens.execute(A, P.ouro, conversaUuid, "abc"))).toMatchObject({ status: 400 });
      expect(await erro(() => mensagens.execute(A, P.ouro, conversaUuid, m.uuid))).toMatchObject({ status: 400 });
    });

    test("marcar lidas: só as do outro lado, avisa o outro; sem novidade não avisa", async () => {
      const { conversaUuid } = await conversaAberta();
      await enviar.execute(A, P.cliente, conversaUuid, { texto: "resposta" });
      notificador.emitirParaPessoa.mockClear();

      expect(await lidas.execute(A, P.cliente, conversaUuid)).toEqual({ marcadas: 1 });
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.ouro, "conversa:atualizada", { conversaUuid });
      const { mensagens: lista } = await mensagens.execute(A, P.cliente, conversaUuid);
      expect(lista.map((m) => [m.texto, m.lidaEm !== null])).toEqual([["Posso ajudar", true], ["resposta", false]]);

      notificador.emitirParaPessoa.mockClear();
      expect(await lidas.execute(A, P.cliente, conversaUuid)).toEqual({ marcadas: 0 });
      expect(notificador.emitirParaPessoa).not.toHaveBeenCalled();
    });
  });

  describe("lista de conversas", () => {
    test("traz pedido, outro participante, última mensagem e não lidas; nota só para o cliente", async () => {
      const { pedido, conversaUuid } = await conversaAberta();
      await dataSource.query(`INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, dono_uuid, midia, path, confirmado) VALUES ($1, $2, 'foto_pessoa', $3, 'foto', 'fotos/ouro.jpg', true)`, [id(700), A, P.ouro]);
      await dataSource.query(`UPDATE servico_pessoas SET foto_arquivo_uuid = $2 WHERE uuid = $1`, [P.ouro, id(700)]);
      await enviar.execute(A, P.cliente, conversaUuid, { texto: "Ótimo" });

      const doCliente = await conversas.execute(A, P.cliente);
      expect(doCliente).toEqual([
        {
          uuid: conversaUuid,
          pedido: { uuid: pedido, titulo: "Pia entupida", status: "aberto" },
          outro: { nome: "Pessoa ouro", fotoUrl: "https://s3/fotos/ouro.jpg", notaMedia: 4.5 },
          prestadorUuid: PR.ouro,
          ultimaMensagem: { texto: "Ótimo", temArquivo: false, sistema: false, minha: true, criadoEm: expect.any(Date) },
          naoLidas: 1,
          status: "ativa",
        },
      ]);
      const doPrestador = await conversas.execute(A, P.ouro);
      expect(doPrestador[0]).toMatchObject({ outro: { nome: "Pessoa cliente", fotoUrl: null }, naoLidas: 1, ultimaMensagem: { minha: false } });
      expect(doPrestador[0].outro).not.toHaveProperty("notaMedia");
      expect(doPrestador[0]).not.toHaveProperty("prestadorUuid");
      expect(await conversas.execute(A, P.terceiro)).toEqual([]);
      expect(await conversas.execute(B, P.outraEmp)).toEqual([]);
    });

    test("mensagem de sistema não conta como não lida; ordena pela atividade mais recente", async () => {
      const { pedido, conversaUuid } = await conversaAberta();
      const { conversaUuid: segunda } = await interesse.execute(A, P.prata, await pedidoHa(40, "Outro"), { texto: "oi" });
      expect((await conversas.execute(A, P.cliente)).map((c) => c.uuid)).toEqual([segunda, conversaUuid]);
      await cancelar.execute(A, P.cliente, pedido);
      const lista = await conversas.execute(A, P.cliente);
      expect(lista.map((c) => c.uuid)).toEqual([conversaUuid, segunda]);
      expect(lista[0]).toMatchObject({ status: "somente_leitura", naoLidas: 1, ultimaMensagem: { sistema: true, minha: false }, pedido: { status: "cancelado" } });
      expect((await conversas.execute(A, P.ouro))[0].naoLidas).toBe(0);
    });
  });

  describe("e-mail agrupado", () => {
    const envios = (conversa: string) => dataSource.query(`SELECT enviado_em FROM servico_email_envios WHERE conversa_uuid = $1`, [conversa]);

    test("3 mensagens em 10 min: 1 e-mail, com título e link; aos 16 min o 2º", async () => {
      const pedido = await pedidoHa(5, "Pia <entupida>");
      const { conversaUuid } = await interesse.execute(A, P.ouro, pedido, { texto: "oi" });
      expect(email.execute).toHaveBeenCalledTimes(1);
      expect(email.execute).toHaveBeenCalledWith({
        companyUuid: A,
        destinatario: "cliente@teste.com",
        titulo: "Nova mensagem sobre Pia <entupida>",
        mensagem: expect.stringContaining(`href="https://${DOMINIO}/conversas/${conversaUuid}"`),
        nomeAmigavel: "App Teste",
      });
      expect(email.execute.mock.calls[0][0].mensagem).toContain("Pia &lt;entupida&gt;");

      await dataSource.query(`UPDATE servico_email_envios SET enviado_em = now() - interval '10 minutes' WHERE company_uuid = $1`, [A]);
      await enviar.execute(A, P.ouro, conversaUuid, { texto: "segunda" });
      await enviar.execute(A, P.ouro, conversaUuid, { texto: "terceira" });
      expect(email.execute).toHaveBeenCalledTimes(1);

      await dataSource.query(`UPDATE servico_email_envios SET enviado_em = now() - interval '16 minutes' WHERE company_uuid = $1`, [A]);
      await enviar.execute(A, P.ouro, conversaUuid, { texto: "quarta" });
      expect(email.execute).toHaveBeenCalledTimes(2);
      expect(await envios(conversaUuid)).toHaveLength(1);
    });

    test("cada destinatário tem a sua janela", async () => {
      const { conversaUuid } = await conversaAberta();
      await enviar.execute(A, P.cliente, conversaUuid, { texto: "resposta" });
      expect(email.execute.mock.calls.map((c) => c[0].destinatario)).toEqual(["cliente@teste.com", "ouro@teste.com"]);
    });

    test("mensagens simultâneas: um e-mail só", async () => {
      const { conversaUuid } = await conversaAberta();
      await dataSource.query(`DELETE FROM servico_email_envios WHERE company_uuid = ANY($1)`, [[A, B]]);
      email.execute.mockClear();
      await Promise.all([1, 2, 3, 4, 5].map((i) => enviar.execute(A, P.ouro, conversaUuid, { texto: `m${i}` })));
      expect(email.execute).toHaveBeenCalledTimes(1);
    });

    test("destinatário online, sem e-mail ou com falha no envio: sem e-mail / não derruba a mensagem", async () => {
      const { conversaUuid } = await conversaAberta();
      await dataSource.query(`DELETE FROM servico_email_envios WHERE company_uuid = ANY($1)`, [[A, B]]);
      email.execute.mockClear();

      notificador.estaOnline.mockReturnValue(true);
      await enviar.execute(A, P.ouro, conversaUuid, { texto: "online" });
      expect(email.execute).not.toHaveBeenCalled();
      expect(await envios(conversaUuid)).toEqual([]);
      notificador.estaOnline.mockReturnValue(false);

      await dataSource.query(`UPDATE servico_pessoas SET email = NULL WHERE uuid = $1`, [P.cliente]);
      await enviar.execute(A, P.ouro, conversaUuid, { texto: "sem email" });
      expect(email.execute).not.toHaveBeenCalled();

      await dataSource.query(`UPDATE servico_pessoas SET email = 'cliente@teste.com' WHERE uuid = $1`, [P.cliente]);
      email.execute.mockRejectedValueOnce(new Error("smtp fora"));
      const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
      await expect(enviar.execute(A, P.ouro, conversaUuid, { texto: "falha" })).resolves.toHaveProperty("uuid");
      expect(log).toHaveBeenCalled();
      log.mockRestore();
      const [{ n }] = await dataSource.query(`SELECT count(*)::int AS n FROM servico_mensagens WHERE conversa_uuid = $1 AND texto = 'falha'`, [conversaUuid]);
      expect(n).toBe(1);
    });
  });
});
