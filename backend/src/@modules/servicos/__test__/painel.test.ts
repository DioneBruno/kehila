import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { criarArvore } from "./arvore.fixture";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ArquivosRepository } from "../arquivos/arquivos.repository";
import { ArquivosService } from "../arquivos/arquivos.service";
import { PainelAvaliacoesRepository } from "../avaliacoes/avaliacoes.repository";
import { PainelAvaliacoesUsecase } from "../avaliacoes/avaliacoes.usecases";
import { ConfigServicosRepository } from "../config/config.repository";
import { AparenciaUsecase, IconeAppUsecase } from "../config/aparencia.usecases";
import { ConfigServicos } from "../config/configServicos";
import { ArvoreRepository } from "../arvore/arvore.repository";
import { ArvorePublicaUsecase } from "../arvore/arvore.usecases";
import { PainelOcorrenciasRepository } from "../ocorrencias/ocorrencias.repository";
import { PainelOcorrenciasUsecase } from "../ocorrencias/ocorrencias.usecases";
import { PainelPedidosRepository } from "../pedidos/painelPedidos.repository";
import { PainelPedidosUsecase } from "../pedidos/painelPedidos.usecases";

const id = (n: number) => `b0e40000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const NOME_USER = "Usuário Servicos Painel";
const TABELAS = [
  "servico_mensagens",
  "servico_conversas",
  "servico_avaliacoes",
  "servico_ocorrencias",
  "servico_pedidos",
  "servico_prestadores",
  "servico_config",
  "servico_arquivos",
  "servico_pessoas",
  "servico_servicos",
  "servico_grupos",
  "servico_categorias",
];

async function limpar() {
  for (const t of TABELAS) {
    if (t === "servico_arquivos") await dataSource.query(`UPDATE servico_pessoas SET foto_arquivo_uuid = NULL WHERE company_uuid IN ($1, $2)`, [A, B]);
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid IN ($1, $2)`, [A, B]);
  }
}

async function erro(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

describe("painel da empresa: operação", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const storage: any = {
    generatePresignerPutUrl: jest.fn(async () => "https://put"),
    generatePresignerUrl: jest.fn(async (p: string) => `https://get/${p}`),
    headObject: jest.fn(async () => ({ tamanhoBytes: 1000 })),
    remover: jest.fn(async () => undefined),
    upload: jest.fn(async (p: string) => ({ path: p })),
  };
  const configRepo = new ConfigServicosRepository(hub);
  const config = new ConfigServicos(configRepo, storage, new ArvorePublicaUsecase(new ArvoreRepository(hub), storage));
  const aparencia = new AparenciaUsecase(configRepo, config);
  const icone = new IconeAppUsecase(new ArquivosService(new ArquivosRepository(hub), storage));
  const pedidos = new PainelPedidosUsecase(new PainelPedidosRepository(hub));
  const ocorrencias = new PainelOcorrenciasUsecase(new PainelOcorrenciasRepository(hub));
  const avaliacoes = new PainelAvaliacoesUsecase(new PainelAvaliacoesRepository(hub));
  let n = 0;
  const servicoDaCategoria = new Map<string, string>();

  async function pessoa(company = A, nome = "Pessoa") {
    const user = randomUUID();
    const uuid = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, $2)`, [user, NOME_USER]);
    await dataSource.query(
      `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, email, eh_cliente, eh_prestador) VALUES ($1, $2, $3, 'PF', $4, $5, 'p@teste.com', true, true)`,
      [uuid, company, user, nome, `1197700${String(++n).padStart(4, "0")}`],
    );
    return { uuid, user };
  }
  async function categoria(company = A) {
    const { categoriaUuid, servicosUuids } = await criarArvore(company);
    servicoDaCategoria.set(categoriaUuid, servicosUuids[0]);
    return categoriaUuid;
  }
  async function prestador(company = A, nome = "Prestador") {
    const p = await pessoa(company, nome);
    const uuid = randomUUID();
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado')`, [uuid, company, p.uuid]);
    return { uuid, pessoa: p.uuid };
  }
  async function pedido(company: string, cliente: string, cat: string, extra: { status?: string; contratado?: string; created?: string; ibge?: string; titulo?: string } = {}) {
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo, descricao, logradouro, numero, cidade, uf, cidade_ibge, status, prestador_contratado_uuid, contratado_em, created_at)
       VALUES ($1, $2, $3, $4, $10, $5, 'Descrição', 'Rua A', '10', 'São Paulo', 'SP', $6, $7, $8, now(), COALESCE($9::timestamp, now()))`,
      [uuid, company, cliente, cat, extra.titulo ?? "Trocar chuveiro", extra.ibge ?? "3550308", extra.status ?? "aberto", extra.contratado ?? null, extra.created ?? null, servicoDaCategoria.get(cat)],
    );
    return uuid;
  }
  async function conversa(company: string, pedidoUuid: string, prestadorUuid: string, status = "ativa") {
    const uuid = randomUUID();
    await dataSource.query(`INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid, status) VALUES ($1, $2, $3, $4, $5)`, [uuid, company, pedidoUuid, prestadorUuid, status]);
    return uuid;
  }
  async function mensagem(company: string, conversaUuid: string, autor: string, texto: string, createdAt: string) {
    await dataSource.query(
      `INSERT INTO servico_mensagens (uuid, company_uuid, conversa_uuid, autor_pessoa_uuid, texto, created_at) VALUES ($1, $2, $3, $4, $5, $6::timestamp)`,
      [randomUUID(), company, conversaUuid, autor, texto, createdAt],
    );
  }
  async function ocorrencia(company: string, pedidoUuid: string, prestadorUuid: string, clienteUuid: string) {
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_ocorrencias (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, relato) VALUES ($1, $2, $3, $4, $5, 'Não apareceu')`,
      [uuid, company, pedidoUuid, prestadorUuid, clienteUuid],
    );
    return uuid;
  }
  async function avaliacao(company: string, pedidoUuid: string, prestadorUuid: string, clienteUuid: string, nota: number, comentario = "Ótimo") {
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_avaliacoes (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, nota, comentario) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [uuid, company, pedidoUuid, prestadorUuid, clienteUuid, nota, comentario],
    );
    return uuid;
  }
  async function arquivoIcone(company = A, confirmado = true, donoTipo = "icone_app") {
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, midia, path, mime, confirmado) VALUES ($1, $2, $3, 'foto', $4, 'image/png', $5)`,
      [uuid, company, donoTipo, `servicos/${uuid}.png`, confirmado],
    );
    return uuid;
  }

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [uuid, tenant] of [
      [A, "test-serv-painel-a"],
      [B, "test-serv-painel-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Painel', '00000000000000') ON CONFLICT DO NOTHING`,
        [uuid, tenant],
      );
    }
  });
  afterEach(async () => {
    jest.clearAllMocks();
    await limpar();
  });
  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = $1`, [NOME_USER]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  describe("pedidos", () => {
    test("detalhe traz endereço, cliente, arquivos, interessados e contratado; nunca mensagens", async () => {
      const cliente = await pessoa(A, "Cliente Maria");
      const p1 = await prestador(A, "Prest Um");
      const p2 = await prestador(A, "Prest Dois");
      const cat = await categoria();
      const ped = await pedido(A, cliente.uuid, cat, { status: "contratado", contratado: p1.uuid });
      const c1 = await conversa(A, ped, p1.uuid);
      await conversa(A, ped, p2.uuid, "somente_leitura");
      await mensagem(A, c1, p1.pessoa, "segredo", "2026-01-01 10:00:00");
      await dataSource.query(`INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, dono_uuid, midia, path, confirmado) VALUES ($1, $2, 'pedido', $3, 'foto', 'x.jpg', true)`, [
        randomUUID(),
        A,
        ped,
      ]);

      const d: any = await pedidos.obter(A, ped);
      expect(d.endereco).toMatchObject({ logradouro: "Rua A", numero: "10", cidade: "São Paulo" });
      expect(d.cliente).toMatchObject({ nome: "Cliente Maria", email: "p@teste.com" });
      expect(d.contratado).toMatchObject({ uuid: p1.uuid, nome: "Prest Um" });
      expect(d.arquivos).toHaveLength(1);
      expect(d.interessados.map((i: any) => [i.nome, i.conversaStatus]).sort()).toEqual([
        ["Prest Dois", "somente_leitura"],
        ["Prest Um", "ativa"],
      ]);
      expect(Object.keys(d)).not.toContain("mensagens");
      expect(JSON.stringify(d)).not.toContain("segredo");
    });

    test("lista com filtros, paginação e meta.total", async () => {
      const cliente = await pessoa();
      const cat = await categoria();
      const cat2 = await categoria();
      await pedido(A, cliente.uuid, cat, { created: "2026-03-10 12:00:00", titulo: "P1" });
      await pedido(A, cliente.uuid, cat, { created: "2026-03-20 12:00:00", titulo: "P2", status: "cancelado" });
      await pedido(A, cliente.uuid, cat2, { created: "2026-04-01 12:00:00", titulo: "P3", ibge: "5103403" });

      let r = await pedidos.listar(A, {});
      expect(r.meta.total).toBe(3);
      expect(r.data.map((x: any) => x.titulo)).toEqual(["P3", "P2", "P1"]);
      r = await pedidos.listar(A, { porPagina: "2", pagina: "2" });
      expect(r.data.map((x: any) => x.titulo)).toEqual(["P1"]);
      expect(r.meta.total).toBe(3);
      expect((await pedidos.listar(A, { status: "cancelado" })).data.map((x: any) => x.titulo)).toEqual(["P2"]);
      expect((await pedidos.listar(A, { categoria: cat2 })).data.map((x: any) => x.titulo)).toEqual(["P3"]);
      expect((await pedidos.listar(A, { cidadeIbge: "5103403" })).data.map((x: any) => x.titulo)).toEqual(["P3"]);
      expect((await pedidos.listar(A, { de: "2026-03-15", ate: "2026-03-20" })).data.map((x: any) => x.titulo)).toEqual(["P2"]);
      expect((await pedidos.listar(A, { porPagina: "1000" })).data).toHaveLength(3);
    });

    test("filtros inválidos → 400", async () => {
      expect(await erro(() => pedidos.listar(A, { status: "x" }))).toMatchObject({ status: 400 });
      expect(await erro(() => pedidos.listar(A, { categoria: "x" }))).toMatchObject({ status: 400 });
      expect(await erro(() => pedidos.listar(A, { de: "ontem" }))).toMatchObject({ status: 400 });
      expect(await erro(() => pedidos.listar(A, { ate: "2026-13-45" }))).toMatchObject({ status: 400 });
      expect(await erro(() => pedidos.listar(A, { de: "2026-02-30" }))).toMatchObject({ status: 400 });
      expect(await erro(() => pedidos.listar(A, { ate: "2026-02-30T10:00:00Z" }))).toMatchObject({ status: 400 });
      expect(await erro(() => pedidos.listar(A, { pagina: "100001" }))).toMatchObject({ status: 400 });
      await pedidos.listar(A, { pagina: "100000" });
    });

    test("de/ate com instante respeitam o fuso informado", async () => {
      const cliente = await pessoa();
      const cat = await categoria();
      const [{ agora }] = await dataSource.query(`SELECT to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS') AS agora`);
      await pedido(A, cliente.uuid, cat, { created: agora });
      // o instante local da sessão vale exatamente uma hora antes/depois conforme o deslocamento declarado
      const [{ off }] = await dataSource.query(`SELECT to_char(now(), 'OF') AS off`);
      const [h, m] = off.slice(1).split(":");
      const sinal = off[0];
      const iso = (extra: number) => {
        const ms = Date.parse(`${agora}${sinal}${h.padStart(2, "0")}:${(m ?? "00").padStart(2, "0")}`) + extra;
        return new Date(ms).toISOString();
      };
      expect((await pedidos.listar(A, { de: iso(-60000), ate: iso(60000) })).meta.total).toBe(1);
      expect((await pedidos.listar(A, { de: iso(3600000) })).meta.total).toBe(0);
      expect((await pedidos.listar(A, { ate: iso(-3600000) })).meta.total).toBe(0);
    });

    test("registro com categoria, cliente ou prestador apagados continua na lista, total e detalhe", async () => {
      const cliente = await pessoa(A, "Cliente");
      const pr = await prestador(A, "Prest");
      const cat = await categoria();
      const ped = await pedido(A, cliente.uuid, cat, { status: "contratado", contratado: pr.uuid });
      await conversa(A, ped, pr.uuid);
      await dataSource.query(`UPDATE servico_categorias SET deleted_at = now() WHERE uuid = $1`, [cat]);
      await dataSource.query(`UPDATE servico_prestadores SET deleted_at = now() WHERE uuid = $1`, [pr.uuid]);
      await dataSource.query(`UPDATE servico_pessoas SET deleted_at = now() WHERE uuid = $1`, [cliente.uuid]);
      const r = await pedidos.listar(A, {});
      expect(r.meta.total).toBe(1);
      expect(r.data[0]).toMatchObject({ uuid: ped, categoriaNome: null, clienteNome: null });
      const d: any = await pedidos.obter(A, ped);
      expect(d.categoria.nome).toBeNull();
      expect(d.cliente.nome).toBeNull();
      expect(d.contratado).toMatchObject({ uuid: pr.uuid, nome: null });
      expect(d.interessados).toEqual([{ uuid: pr.uuid, nome: null, conversaStatus: "ativa" }]);
    });

    test("outra empresa: lista não vaza e detalhe → 404", async () => {
      const clienteB = await pessoa(B);
      const catB = await categoria(B);
      const pedB = await pedido(B, clienteB.uuid, catB);
      expect((await pedidos.listar(A, {})).meta.total).toBe(0);
      expect(await erro(() => pedidos.obter(A, pedB))).toMatchObject({ status: 404 });
      expect(await erro(() => pedidos.obter(A, "x"))).toMatchObject({ status: 404 });
    });
  });

  describe("ocorrências", () => {
    async function cenario() {
      const cliente = await pessoa(A, "Cliente");
      const p1 = await prestador(A, "Contratado");
      const p2 = await prestador(A, "Outro");
      const cat = await categoria();
      const ped = await pedido(A, cliente.uuid, cat, { status: "nao_realizado", contratado: p1.uuid });
      const c1 = await conversa(A, ped, p1.uuid);
      const c2 = await conversa(A, ped, p2.uuid);
      await mensagem(A, c2, p2.pessoa, "do outro prestador", "2026-01-01 09:00:00");
      const oc = await ocorrencia(A, ped, p1.uuid, cliente.uuid);
      return { cliente, p1, ped, c1, oc };
    }

    test("detalhe traz só mensagens do contratado, em ordem cronológica", async () => {
      const { p1, c1, oc } = await cenario();
      await mensagem(A, c1, p1.pessoa, "terceira", "2026-01-01 12:00:00");
      await mensagem(A, c1, p1.pessoa, "primeira", "2026-01-01 10:00:00");
      await mensagem(A, c1, p1.pessoa, "segunda", "2026-01-01 11:00:00");
      const d: any = await ocorrencias.obter(A, oc);
      expect(d.mensagens.map((m: any) => m.texto)).toEqual(["primeira", "segunda", "terceira"]);
      expect(d).toMatchObject({ status: "aberta", relato: "Não apareceu", prestador: { nome: "Contratado" }, cliente: { nome: "Cliente" } });
    });

    test("limita às 500 mais recentes", async () => {
      const { p1, c1, oc } = await cenario();
      await dataSource.query(
        `INSERT INTO servico_mensagens (uuid, company_uuid, conversa_uuid, autor_pessoa_uuid, texto, created_at)
         SELECT gen_random_uuid(), $1, $2, $3, 'm' || g, timestamp '2026-02-01' + g * interval '1 minute' FROM generate_series(1, 510) g`,
        [A, c1, p1.pessoa],
      );
      const d: any = await ocorrencias.obter(A, oc);
      expect(d.mensagens).toHaveLength(500);
      expect(d.mensagens[0].texto).toBe("m11");
      expect(d.mensagens[499].texto).toBe("m510");
    });

    test("lista filtra por status e valida", async () => {
      const { oc } = await cenario();
      expect((await ocorrencias.listar(A, { status: "aberta" })).data.map((o: any) => o.uuid)).toEqual([oc]);
      expect((await ocorrencias.listar(A, { status: "resolvida" })).meta.total).toBe(0);
      expect(await erro(() => ocorrencias.listar(A, { status: "x" }))).toMatchObject({ status: 400 });
    });

    test("resolver grava observação e quem resolveu; segunda vez → 409", async () => {
      const { oc } = await cenario();
      const usuario = (await pessoa()).user;
      await ocorrencias.resolver(A, oc, usuario, { observacao: "  Falei com ambos  " });
      const [l] = await dataSource.query(`SELECT status, observacao_empresa, resolvida_por_uuid, resolvida_em FROM servico_ocorrencias WHERE uuid = $1`, [oc]);
      expect(l).toMatchObject({ status: "resolvida", observacao_empresa: "Falei com ambos", resolvida_por_uuid: usuario });
      expect(l.resolvida_em).not.toBeNull();
      expect(await erro(() => ocorrencias.resolver(A, oc, usuario, { observacao: "de novo" }))).toEqual({ status: 409, message: "Ocorrência já resolvida" });
    });

    test("observação obrigatória, 1 a 2000 caracteres", async () => {
      const { oc } = await cenario();
      for (const observacao of [undefined, "", "   ", "x".repeat(2001)]) {
        expect(await erro(() => ocorrencias.resolver(A, oc, null, { observacao }))).toMatchObject({ status: 400 });
      }
      await ocorrencias.resolver(A, oc, null, { observacao: "x".repeat(2000) });
    });

    test("com prestador, cliente e pedido apagados a ocorrência continua na lista e pode ser resolvida", async () => {
      const { oc, p1, cliente, ped } = await cenario();
      await dataSource.query(`UPDATE servico_prestadores SET deleted_at = now() WHERE uuid = $1`, [p1.uuid]);
      await dataSource.query(`UPDATE servico_pessoas SET deleted_at = now() WHERE uuid = $1`, [cliente.uuid]);
      await dataSource.query(`UPDATE servico_pedidos SET deleted_at = now() WHERE uuid = $1`, [ped]);
      const r = await ocorrencias.listar(A, {});
      expect(r.meta.total).toBe(1);
      expect(r.data[0]).toMatchObject({ uuid: oc, clienteNome: null, prestadorNome: null });
      expect(((await ocorrencias.obter(A, oc)) as any).prestador.nome).toBeNull();
      await ocorrencias.resolver(A, oc, null, { observacao: "ok" });
    });

    test("outra empresa → 404", async () => {
      const { oc } = await cenario();
      expect(await erro(() => ocorrencias.obter(B, oc))).toMatchObject({ status: 404 });
      expect(await erro(() => ocorrencias.resolver(B, oc, null, { observacao: "x" }))).toMatchObject({ status: 404 });
      expect((await ocorrencias.listar(B, {})).meta.total).toBe(0);
    });
  });

  describe("avaliações", () => {
    test("ocultar e exibir são idempotentes e não mudam a nota média", async () => {
      const cliente = await pessoa();
      const pr = await prestador();
      const cat = await categoria();
      const av1 = await avaliacao(A, await pedido(A, cliente.uuid, cat, { status: "avaliado" }), pr.uuid, cliente.uuid, 5);
      await avaliacao(A, await pedido(A, cliente.uuid, cat, { status: "avaliado" }), pr.uuid, cliente.uuid, 3);
      await dataSource.query(`UPDATE servico_prestadores SET nota_media = 4.00, avaliacoes_qtd = 2 WHERE uuid = $1`, [pr.uuid]);
      const media = async () => (await dataSource.query(`SELECT nota_media, avaliacoes_qtd FROM servico_prestadores WHERE uuid = $1`, [pr.uuid]))[0];
      const oculto = async () => (await dataSource.query(`SELECT comentario_oculto FROM servico_avaliacoes WHERE uuid = $1`, [av1]))[0].comentario_oculto;

      await avaliacoes.ocultarComentario(A, av1);
      await avaliacoes.ocultarComentario(A, av1);
      expect(await oculto()).toBe(true);
      expect(Number((await media()).nota_media)).toBe(4);
      await avaliacoes.exibirComentario(A, av1);
      await avaliacoes.exibirComentario(A, av1);
      expect(await oculto()).toBe(false);
      expect(await media()).toMatchObject({ avaliacoes_qtd: 2 });
      expect(Number((await media()).nota_media)).toBe(4);
    });

    test("lista com filtro de prestador, paginação e comentário oculto visível ao painel", async () => {
      const cliente = await pessoa();
      const pr1 = await prestador();
      const pr2 = await prestador();
      const cat = await categoria();
      const av = await avaliacao(A, await pedido(A, cliente.uuid, cat), pr1.uuid, cliente.uuid, 5, "Secreto");
      await avaliacao(A, await pedido(A, cliente.uuid, cat), pr2.uuid, cliente.uuid, 2);
      await avaliacoes.ocultarComentario(A, av);
      const r = await avaliacoes.listar(A, { prestador: pr1.uuid });
      expect(r.meta.total).toBe(1);
      expect(r.data[0]).toMatchObject({ uuid: av, nota: 5, comentario: "Secreto", comentarioOculto: true });
      expect((await avaliacoes.listar(A, { porPagina: "1", pagina: "2" })).data).toHaveLength(1);
      expect((await avaliacoes.listar(A, {})).meta.total).toBe(2);
      expect(await erro(() => avaliacoes.listar(A, { prestador: "x" }))).toMatchObject({ status: 400 });
    });

    test("avaliação com prestador e cliente apagados continua na lista", async () => {
      const cliente = await pessoa();
      const pr = await prestador();
      const av = await avaliacao(A, await pedido(A, cliente.uuid, await categoria()), pr.uuid, cliente.uuid, 4);
      await dataSource.query(`UPDATE servico_prestadores SET deleted_at = now() WHERE uuid = $1`, [pr.uuid]);
      await dataSource.query(`UPDATE servico_pessoas SET deleted_at = now() WHERE uuid = $1`, [cliente.uuid]);
      const r = await avaliacoes.listar(A, {});
      expect(r.meta.total).toBe(1);
      expect(r.data[0]).toMatchObject({ uuid: av, clienteNome: null, prestador: { nome: null } });
    });

    test("outra empresa → 404 e não altera", async () => {
      const cliente = await pessoa();
      const pr = await prestador();
      const av = await avaliacao(A, await pedido(A, cliente.uuid, await categoria()), pr.uuid, cliente.uuid, 4);
      expect(await erro(() => avaliacoes.ocultarComentario(B, av))).toMatchObject({ status: 404 });
      expect(await erro(() => avaliacoes.exibirComentario(A, "x"))).toMatchObject({ status: 404 });
      expect((await dataSource.query(`SELECT comentario_oculto FROM servico_avaliacoes WHERE uuid = $1`, [av]))[0].comentario_oculto).toBe(false);
      expect((await avaliacoes.listar(B, {})).meta.total).toBe(0);
    });
  });

  describe("aparência", () => {
    test("sem configuração: devolve o nome da empresa e a cor padrão", async () => {
      expect(await aparencia.obter(A)).toEqual({ nomeApp: "Empresa Teste Servicos Painel", corPrimaria: "#1976d2", iconeArquivoUuid: null, iconeUrl: null, googleClientId: null, googleMapsKey: null });
    });

    test("salva e o layout e o manifest já refletem (sem cache)", async () => {
      const ic = await arquivoIcone();
      const r = await aparencia.salvar(A, { nomeApp: "  Meu Trampo  ", corPrimaria: "#AABBCC", iconeArquivoUuid: ic });
      expect(r).toMatchObject({ nomeApp: "Meu Trampo", corPrimaria: "#AABBCC", iconeArquivoUuid: ic });
      expect(await config.layout(A)).toMatchObject({ nomeApp: "Meu Trampo", corPrimaria: "#AABBCC", iconeUrl: `https://get/servicos/${ic}.png` });
      const manifest = await config.manifest(A);
      expect(manifest).toMatchObject({ name: "Meu Trampo", theme_color: "#AABBCC" });
      expect(manifest.icons.map((i: any) => i.sizes)).toEqual(["192x192", "512x512"]);
      await aparencia.salvar(A, { nomeApp: "Meu Trampo 2", corPrimaria: "#AABBCC" });
      expect((await aparencia.obter(A)).iconeArquivoUuid).toBe(ic);
      await aparencia.salvar(A, { nomeApp: "Meu Trampo 2", corPrimaria: "#AABBCC", iconeArquivoUuid: null });
      expect((await aparencia.obter(A)).iconeUrl).toBeNull();
    });

    test("Client ID do Google: grava, devolve no layout, vazio vira null e inválido é 400", async () => {
      const id = "123-abc.apps.googleusercontent.com";
      const r = await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleClientId: `  ${id} ` });
      expect(r.googleClientId).toBe(id);
      expect((await config.layout(A)).googleClientId).toBe(id);
      expect(await config.googleClientId(A)).toBe(id);
      for (const vazio of ["", "   ", null]) {
        await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleClientId: vazio });
        expect((await aparencia.obter(A)).googleClientId).toBeNull();
      }
      await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleClientId: id });
      await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233" });
      expect((await aparencia.obter(A)).googleClientId).toBeNull();
      for (const invalido of ["x", "abc.apps.googleusercontent.com", `1-a.apps.googleusercontent.com.evil`, `1-${"a".repeat(200)}.apps.googleusercontent.com`, 5]) {
        expect(await erro(() => aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleClientId: invalido }))).toEqual({
          status: 400,
          message: "Client ID do Google inválido",
        });
      }
    });

    test("chave do Google Maps: grava, devolve no layout, vazio vira null e inválida é 400", async () => {
      const chave = `AIza${"a1B_-".repeat(7)}`;
      const r = await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleMapsKey: `  ${chave} ` });
      expect(r.googleMapsKey).toBe(chave);
      expect((await config.layout(A)).googleMapsKey).toBe(chave);
      for (const vazio of ["", "   ", null]) {
        await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleMapsKey: vazio });
        expect((await aparencia.obter(A)).googleMapsKey).toBeNull();
      }
      await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleMapsKey: chave });
      await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233" });
      expect((await aparencia.obter(A)).googleMapsKey).toBeNull();
      for (const invalida of ["x", `AIza${"a".repeat(34)}`, `AIza${"a".repeat(36)}`, `BIza${"a".repeat(35)}`, `AIza${"a".repeat(34)}"`, 5]) {
        expect(await erro(() => aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleMapsKey: invalida }))).toEqual({
          status: 400,
          message: "Chave do Google Maps inválida",
        });
      }
    });

    test("sem chave do Google Maps na empresa, o layout usa SERVICOS_GOOGLE_MAPS_KEY; sem nenhuma, null", async () => {
      const anterior = process.env.SERVICOS_GOOGLE_MAPS_KEY;
      const daEmpresa = `AIza${"e".repeat(35)}`;
      try {
        process.env.SERVICOS_GOOGLE_MAPS_KEY = "chave-do-ambiente";
        await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233" });
        expect((await config.layout(A)).googleMapsKey).toBe("chave-do-ambiente");
        await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleMapsKey: daEmpresa });
        expect((await config.layout(A)).googleMapsKey).toBe(daEmpresa);
        delete process.env.SERVICOS_GOOGLE_MAPS_KEY;
        await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233" });
        expect((await config.layout(A)).googleMapsKey).toBeNull();
      } finally {
        if (anterior === undefined) delete process.env.SERVICOS_GOOGLE_MAPS_KEY;
        else process.env.SERVICOS_GOOGLE_MAPS_KEY = anterior;
      }
    });

    test("sem Client ID na empresa, o layout usa SERVICOS_GOOGLE_CLIENT_ID; sem nenhum, null", async () => {
      const anterior = process.env.SERVICOS_GOOGLE_CLIENT_ID;
      try {
        process.env.SERVICOS_GOOGLE_CLIENT_ID = "999-env.apps.googleusercontent.com";
        expect((await config.layout(A)).googleClientId).toBe("999-env.apps.googleusercontent.com");
        expect(await config.googleClientId(A)).toBe("999-env.apps.googleusercontent.com");
        await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", googleClientId: "123-abc.apps.googleusercontent.com" });
        expect(await config.googleClientId(A)).toBe("123-abc.apps.googleusercontent.com");
        delete process.env.SERVICOS_GOOGLE_CLIENT_ID;
        await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233" });
        expect((await config.layout(A)).googleClientId).toBeNull();
      } finally {
        if (anterior === undefined) delete process.env.SERVICOS_GOOGLE_CLIENT_ID;
        else process.env.SERVICOS_GOOGLE_CLIENT_ID = anterior;
      }
    });

    test("validações de nome e cor", async () => {
      const msgNome = "Informe o nome do app (até 60 caracteres)";
      for (const nomeApp of [undefined, "", "   ", "x".repeat(61), 5]) {
        expect(await erro(() => aparencia.salvar(A, { nomeApp, corPrimaria: "#112233" }))).toEqual({ status: 400, message: msgNome });
      }
      await aparencia.salvar(A, { nomeApp: "x".repeat(60), corPrimaria: "#112233" });
      for (const corPrimaria of ["azul", "#12345", "#1234567", "123456", undefined]) {
        expect(await erro(() => aparencia.salvar(A, { nomeApp: "Ok", corPrimaria }))).toEqual({ status: 400, message: "Cor inválida. Use #RRGGBB" });
      }
    });

    test("ícone precisa ser arquivo confirmado, icone_app e da empresa", async () => {
      const pendente = await arquivoIcone(A, false);
      const foto = await arquivoIcone(A, true, "foto_pessoa");
      const outra = await arquivoIcone(B);
      for (const iconeArquivoUuid of [pendente, foto, outra, randomUUID(), "x", 7]) {
        expect(await erro(() => aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", iconeArquivoUuid }))).toEqual({ status: 400, message: "Arquivo inválido" });
      }
    });

    test("envio do ícone pelo servidor: só PNG (conferido pelos bytes), vira icone_app confirmado sem pessoa", async () => {
      const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
      for (const buffer of [jpeg, Buffer.from("GIF89a....")]) {
        expect(await erro(() => icone.enviar(A, buffer))).toEqual({ status: 400, message: "Envie o ícone em PNG" });
      }
      for (const buffer of [undefined, Buffer.alloc(0)]) {
        expect(await erro(() => icone.enviar(A, buffer))).toEqual({ status: 400, message: "Envie uma imagem" });
      }
      storage.upload.mockClear();
      const { uuid } = await icone.enviar(A, PNG);
      const [l] = await dataSource.query(`SELECT dono_tipo, enviado_por_pessoa_uuid, confirmado, tamanho_bytes::int AS tamanho_bytes, mime, path FROM servico_arquivos WHERE uuid = $1`, [uuid]);
      expect(l).toEqual({
        dono_tipo: "icone_app",
        enviado_por_pessoa_uuid: null,
        confirmado: true,
        tamanho_bytes: PNG.length,
        mime: "image/png",
        path: `servicos/${A}/icone_app/${uuid}.png`,
      });
      expect(storage.upload).toHaveBeenCalledWith(`servicos/${A}/icone_app/${uuid}.png`, PNG, "image/png");
      await aparencia.salvar(A, { nomeApp: "Ok", corPrimaria: "#112233", iconeArquivoUuid: uuid });
    });

    test("envio do ícone: acima do limite de foto é recusado e nada é gravado", async () => {
      const grande = Buffer.concat([PNG, Buffer.alloc(10 * 1024 * 1024)]);
      storage.upload.mockClear();
      expect(await erro(() => icone.enviar(A, grande))).toEqual({ status: 400, message: "Arquivo maior que o permitido (máx. 10 MB)" });
      expect(storage.upload).not.toHaveBeenCalled();
    });

    test("envio do ícone: falha no storage não deixa registro do arquivo", async () => {
      storage.upload.mockRejectedValueOnce(new Error("s3 fora"));
      const antes = await dataSource.query(`SELECT count(*)::int AS n FROM servico_arquivos WHERE company_uuid = $1 AND deleted_at IS NULL`, [A]);
      expect(await erro(() => icone.enviar(A, PNG))).not.toBeNull();
      const depois = await dataSource.query(`SELECT count(*)::int AS n FROM servico_arquivos WHERE company_uuid = $1 AND deleted_at IS NULL`, [A]);
      expect(depois[0].n).toBe(antes[0].n);
    });
  });
});
