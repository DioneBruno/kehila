import dataSource from "src/@infra/database/datasource";
import { criarServicosNasCategorias } from "../../__test__/arvore.fixture";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PessoaServico } from "../../pessoas/pessoas.repository";
import { CancelarPedidoUsecase, ExpirarPedidosUsecase } from "../acoesPedido.usecases";
import { DetalharPedidoClienteUsecase, ListarMeusPedidosUsecase } from "../consultasPedido.usecases";
import { CriarPedidoUsecase } from "../criarPedido.usecase";
import { PainelPedidosRepository } from "../painelPedidos.repository";
import { PainelPedidosUsecase } from "../painelPedidos.usecases";
import { PedidosRepository } from "../pedidos.repository";
import { CidadesAtendidasRepository } from "../../cidades/cidadesAtendidas.repository";
import { LocalizarCidadeUsecase } from "../../cidades/cidadesAtendidas.usecases";

const id = (n: number) => `b0d90000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const U = { cliente: id(11), ouro: id(12), prata: id(13), basico: id(14), pendente: id(15), outraCidade: id(16), semPlano: id(17), outraCat: id(18), autoPrest: id(19), outraEmp: id(20) };
const P = { cliente: id(21), ouro: id(22), prata: id(23), basico: id(24), pendente: id(25), outraCidade: id(26), semPlano: id(27), outraCat: id(28), outraEmp: id(30), outroCliente: id(31) };
const PR = { ouro: id(42), prata: id(43), basico: id(44), pendente: id(45), outraCidade: id(46), semPlano: id(47), outraCat: id(48), clientePrest: id(49), outraEmp: id(50) };
const PLANO = { ouro: id(61), prata: id(62), basico: id(63), outraEmp: id(64) };
const CAT = id(71);
const CAT_OUTRA = id(72);
const CAT_INATIVA = id(73);
const CAT_B = id(74);
const SP = 3550308;
const CUIABA = 5103403;

const cliente = (uuid = P.cliente) => ({ uuid }) as PessoaServico;
const endereco = (extra: object = {}) => ({ bairro: "Centro", cidadeIbge: SP, ...extra });

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

async function limpar() {
  const ids = [A, B];
  await dataSource.query(`UPDATE servico_pessoas SET foto_arquivo_uuid = NULL WHERE company_uuid = ANY($1)`, [ids]);
  for (const t of ["servico_avaliacoes", "servico_mensagens", "servico_arquivos", "servico_conversas", "servico_avisos", "servico_pedidos", "servico_cidades", "servico_prestador_cidades", "servico_prestador_servicos", "servico_prestadores", "servico_planos", "servico_servicos", "servico_grupos", "servico_categorias", "servico_pessoas"]) {
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = ANY($1)`, [ids]);
  }
}

let SERVICO: Record<string, string>;

describe("pedidos do cliente", () => {
  const storage = {
    generatePresignerUrl: jest.fn(async (path: string) => `get:${path}`),
    generatePresignerPutUrl: jest.fn(),
    headObject: jest.fn(),
    remover: jest.fn(),
    upload: jest.fn(),
    download: jest.fn(),
  };
  const notificador = { emitirParaPessoa: jest.fn(), estaOnline: jest.fn(() => false) };
  const repo = new PedidosRepository(new ConnectionHub({ database: dataSource }));
  const criar = new CriarPedidoUsecase(repo);
  const listar = new ListarMeusPedidosUsecase(repo);
  const detalhar = new DetalharPedidoClienteUsecase(repo, storage);
  const cancelar = new CancelarPedidoUsecase(repo, notificador);
  const expirar = new ExpirarPedidosUsecase(repo, notificador);

  async function arquivo(uuid: string, midia: "foto" | "audio" | "video", opcoes: { dono?: string | null; confirmado?: boolean; por?: string; company?: string; donoTipo?: string } = {}) {
    await dataSource.query(
      `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, dono_uuid, midia, path, confirmado, enviado_por_pessoa_uuid) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [uuid, opcoes.company ?? A, opcoes.donoTipo ?? "pedido", opcoes.dono ?? null, midia, `servicos/${uuid}`, opcoes.confirmado ?? true, opcoes.por ?? P.cliente],
    );
  }

  async function avisos(pedidoUuid: string) {
    return dataSource.query(
      `SELECT prestador_uuid, extract(epoch FROM (a.liberar_em - p.created_at::timestamptz)) / 60 AS minutos
         FROM servico_avisos a JOIN servico_pedidos p ON p.uuid = a.pedido_uuid WHERE a.pedido_uuid = $1`,
      [pedidoUuid],
    );
  }

  let contadorConversa = 0;
  async function pedidoComConversa(prestador = PR.ouro) {
    const { uuid } = await criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "Preciso", endereco: endereco() });
    const conversa = id(900 + ++contadorConversa);
    await dataSource.query(`INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid, status) VALUES ($1, $2, $3, $4, 'ativa')`, [conversa, A, uuid, prestador]);
    return { uuid, conversa };
  }

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [u, t] of [[A, "test-serv-ped-a"], [B, "test-serv-ped-b"]]) {
      await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Pedidos', '00000000000000') ON CONFLICT DO NOTHING`, [u, t]);
    }
    await limpar();
    let n = 0;
    for (const u of [...Object.values(U), id(31)]) {
      await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, 'Teste Servicos Pedidos', $2) ON CONFLICT DO NOTHING`, [u, `9997800${String(++n).padStart(4, "0")}`]);
    }
  });

  beforeEach(async () => {
    await limpar();
    jest.clearAllMocks();
    const pessoas: [string, string, string][] = [
      [P.cliente, U.cliente, A], [P.ouro, U.ouro, A], [P.prata, U.prata, A], [P.basico, U.basico, A], [P.pendente, U.pendente, A],
      [P.outraCidade, U.outraCidade, A], [P.semPlano, U.semPlano, A], [P.outraCat, U.outraCat, A], [P.outraEmp, U.outraEmp, B], [P.outroCliente, id(31), A],
    ];
    let n = 0;
    for (const [p, u, c] of pessoas) {
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Pessoa Ped', $4)`, [p, c, u, `9997800${String(++n).padStart(4, "0")}`]);
    }
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, ativa) VALUES ($1, $5, 'Cat Ped', true), ($2, $5, 'Outra Cat', true), ($3, $5, 'Inativa', false), ($4, $6, 'Cat B', true)`, [CAT, CAT_OUTRA, CAT_INATIVA, CAT_B, A, B]);
    SERVICO = await criarServicosNasCategorias([CAT, CAT_OUTRA, CAT_INATIVA, CAT_B]);
    await dataSource.query(
      `INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, atraso_aviso_minutos, ativo) VALUES ($1, $4, 'Ouro', 1, 0, true), ($2, $4, 'Prata', 2, 30, true), ($3, $4, 'Basico', 3, 120, true), ($5, $6, 'Ouro B', 1, 0, true)`,
      [PLANO.ouro, PLANO.prata, PLANO.basico, A, PLANO.outraEmp, B],
    );
    const prestadores: [string, string, string, string | null, string, string, number][] = [
      [PR.ouro, P.ouro, A, PLANO.ouro, "aprovado", CAT, SP],
      [PR.prata, P.prata, A, PLANO.prata, "aprovado", CAT, SP],
      [PR.basico, P.basico, A, PLANO.basico, "aprovado", CAT, SP],
      [PR.pendente, P.pendente, A, PLANO.ouro, "pendente", CAT, SP],
      [PR.outraCidade, P.outraCidade, A, PLANO.ouro, "aprovado", CAT, CUIABA],
      [PR.semPlano, P.semPlano, A, null, "aprovado", CAT, SP],
      [PR.outraCat, P.outraCat, A, PLANO.ouro, "aprovado", CAT_OUTRA, SP],
      [PR.clientePrest, P.cliente, A, PLANO.ouro, "aprovado", CAT, SP],
      [PR.outraEmp, P.outraEmp, B, PLANO.outraEmp, "aprovado", CAT_B, SP],
    ];
    for (const [pr, pessoa, c, plano, status, cat, ibge] of prestadores) {
      await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, plano_uuid) VALUES ($1, $2, $3, $4, $5)`, [pr, c, pessoa, status, plano]);
      await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES (gen_random_uuid(), $1, $2, $3)`, [c, pr, SERVICO[cat]]);
      await dataSource.query(`INSERT INTO servico_prestador_cidades (uuid, company_uuid, prestador_uuid, cidade_ibge, cidade, uf) VALUES (gen_random_uuid(), $1, $2, $3, 'X', 'XX')`, [c, pr, String(ibge)]);
    }
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [[...Object.values(U), id(31)]]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  describe("criar", () => {
    test("avisa só prestador aprovado, com plano, da categoria e cidade; ondas 0/30/120 min", async () => {
      const { uuid } = await criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "Faxina geral", endereco: endereco() });
      const linhas = await avisos(uuid);
      const porPrestador = Object.fromEntries(linhas.map((l: any) => [l.prestador_uuid, Math.round(Number(l.minutos))]));
      // O cliente é prestador aprovado nesta categoria/cidade e mesmo assim não recebe o próprio pedido.
      expect(porPrestador).toEqual({ [PR.ouro]: 0, [PR.prata]: 30, [PR.basico]: 120 });
    });

    test("grava o pedido com título padrão do serviço, expira em 30 dias e cidade/uf do IBGE", async () => {
      const { uuid } = await criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", quando: "sexta", endereco: endereco({ cep: "01001-000" }) });
      const [p] = await dataSource.query(
        `SELECT titulo, status, quando, cidade, uf, cidade_ibge, cep, round(extract(epoch FROM (expira_em - created_at::timestamptz)) / 86400) AS dias FROM servico_pedidos WHERE uuid = $1`,
        [uuid],
      );
      expect(p).toEqual({ titulo: "Servico", status: "aberto", quando: "sexta", cidade: "São Paulo", uf: "SP", cidade_ibge: "3550308", cep: "01001000", dias: "30" });
      const [gravado] = await dataSource.query(`SELECT servico_uuid, categoria_uuid FROM servico_pedidos WHERE uuid = $1`, [uuid]);
      expect(gravado).toEqual({ servico_uuid: SERVICO[CAT], categoria_uuid: CAT });
    });

    test("sem descrição e sem arquivo → 400", async () => {
      expect(await erro(() => criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], endereco: endereco() }))).toEqual({ status: 400, message: "Conte o que precisa por texto, áudio ou foto" });
    });

    test("só vídeo, sem descrição → 400 e nada é gravado; áudio sozinho basta", async () => {
      await arquivo(id(101), "video");
      expect(await erro(() => criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], arquivosUuids: [id(101)], endereco: endereco() }))).toEqual({
        status: 400,
        message: "Conte o que precisa por texto, áudio ou foto",
      });
      expect(await dataSource.query(`SELECT 1 FROM servico_pedidos WHERE company_uuid = $1`, [A])).toHaveLength(0);
      expect((await dataSource.query(`SELECT dono_uuid FROM servico_arquivos WHERE uuid = $1`, [id(101)]))[0].dono_uuid).toBeNull();

      await arquivo(id(102), "audio");
      const { uuid } = await criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], arquivosUuids: [id(102)], endereco: endereco() });
      expect((await dataSource.query(`SELECT dono_uuid FROM servico_arquivos WHERE uuid = $1`, [id(102)]))[0].dono_uuid).toBe(uuid);
    });

    test("arquivo de outro cliente, não confirmado, já associado, de outra empresa ou de outro dono → 400 e rollback", async () => {
      await arquivo(id(111), "foto", { por: P.outroCliente });
      await arquivo(id(112), "foto", { confirmado: false });
      await arquivo(id(113), "foto", { dono: id(999) });
      await arquivo(id(114), "foto", { company: B, por: P.outraEmp });
      await arquivo(id(115), "foto", { donoTipo: "portfolio" });
      for (const arq of [id(111), id(112), id(113), id(114), id(115)]) {
        expect(await erro(() => criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", arquivosUuids: [arq], endereco: endereco() }))).toEqual({ status: 400, message: "Arquivo inválido" });
      }
      // Um arquivo bom junto de um ruim: nada é associado nem criado.
      await arquivo(id(116), "foto");
      expect(await erro(() => criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", arquivosUuids: [id(116), id(111)], endereco: endereco() }))).toEqual({ status: 400, message: "Arquivo inválido" });
      expect((await dataSource.query(`SELECT dono_uuid FROM servico_arquivos WHERE uuid = $1`, [id(116)]))[0].dono_uuid).toBeNull();
      expect(await dataSource.query(`SELECT 1 FROM servico_pedidos WHERE company_uuid = $1`, [A])).toHaveLength(0);
      expect(await dataSource.query(`SELECT 1 FROM servico_avisos WHERE company_uuid = $1`, [A])).toHaveLength(0);
    });

    test("cidade inválida; serviço inativo, de grupo ou categoria inativos, de outra empresa ou uuid inválido → 400", async () => {
      expect(await erro(() => criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", endereco: endereco({ cidadeIbge: 1 }) }))).toEqual({ status: 400, message: "Cidade inválida" });
      const servicoInativo = id(150);
      const grupoInativo = id(151);
      await dataSource.query(`INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome, ativo) VALUES ($1, $2, $3, 'G inativo', false)`, [grupoInativo, A, CAT]);
      await dataSource.query(`INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome, ativo) VALUES ($1, $2, $3, 'S inativo', true)`, [servicoInativo, A, grupoInativo]);
      const desativado = id(152);
      await dataSource.query(`INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome, ativo) SELECT $1, company_uuid, grupo_uuid, 'S off', false FROM servico_servicos WHERE uuid = $2`, [desativado, SERVICO[CAT]]);
      for (const servico of [SERVICO[CAT_INATIVA], SERVICO[CAT_B], servicoInativo, desativado, "nao-uuid", undefined]) {
        expect(await erro(() => criar.execute(A, cliente(), { servicoUuid: servico, descricao: "x", endereco: endereco() }))).toEqual({ status: 400, message: "Serviço inválido" });
      }
    });

    test("painel: filtra por serviço e por categoria, e expõe o serviço", async () => {
      const painel = new PainelPedidosUsecase(new PainelPedidosRepository(new ConnectionHub({ database: dataSource })));
      const { uuid } = await criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", endereco: endereco() });
      await criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT_OUTRA], descricao: "y", endereco: endereco() });
      const porServico = await painel.listar(A, { servico: SERVICO[CAT] });
      expect(porServico.data.map((p: any) => p.uuid)).toEqual([uuid]);
      expect(porServico.data[0].servico).toEqual({ uuid: SERVICO[CAT], nome: "Servico" });
      expect((await painel.listar(A, { categoria: CAT_OUTRA })).data).toHaveLength(1);
      expect((await painel.obter(A, uuid)).servico).toEqual({ uuid: SERVICO[CAT], nome: "Servico" });
      expect(await erro(() => painel.listar(A, { servico: "x" }))).toEqual({ status: 400, message: "Serviço inválido" });
    });

    test("categoriaUuid no corpo sem servicoUuid → 400", async () => {
      expect(await erro(() => criar.execute(A, cliente(), { categoriaUuid: CAT, descricao: "x", endereco: endereco() }))).toEqual({ status: 400, message: "Serviço inválido" });
    });
  });

  describe("latitude e longitude (cidade pelo perímetro)", () => {
    const criarComMapa = new CriarPedidoUsecase(repo, new LocalizarCidadeUsecase(new CidadesAtendidasRepository(new ConnectionHub({ database: dataSource }))));
    // Quadrado em volta do ponto (-15.6, -56.1), cadastrado como Cuiabá na empresa A.
    const perimetroCuiaba = [
      { latitude: -15.5, longitude: -56.2 },
      { latitude: -15.5, longitude: -56.0 },
      { latitude: -15.7, longitude: -56.0 },
      { latitude: -15.7, longitude: -56.2 },
    ];
    const cadastrarCuiaba = () =>
      dataSource.query(`INSERT INTO servico_cidades (uuid, company_uuid, cidade_ibge, cidade, uf, poligonos) VALUES ($1, $2, $3, 'Cuiabá', 'MT', $4::jsonb)`, [
        id(81),
        A,
        String(CUIABA),
        JSON.stringify([perimetroCuiaba]),
      ]);

    test("dentro do perímetro: cidade vem do cadastro (ignora a enviada), bairro opcional, coordenadas com 6 casas; avisa quem atende a cidade", async () => {
      await cadastrarCuiaba();
      const { uuid } = await criarComMapa.execute(A, cliente(), {
        servicoUuid: SERVICO[CAT],
        descricao: "x",
        endereco: { cidadeIbge: SP, latitude: -15.6014109, longitude: "-56,0978912" },
      });
      const [p] = await dataSource.query(`SELECT cidade, uf, cidade_ibge, bairro FROM servico_pedidos WHERE uuid = $1`, [uuid]);
      expect(p).toEqual({ cidade: "Cuiabá", uf: "MT", cidade_ibge: String(CUIABA), bairro: null });
      expect((await detalhar.execute(A, P.cliente, uuid)).pedido.endereco).toMatchObject({ latitude: -15.601411, longitude: -56.097891, bairro: null });
      const avisados = (await avisos(uuid)).map((l: any) => l.prestador_uuid);
      expect(avisados).toEqual([PR.outraCidade]);
    });

    test("fora de todos os perímetros (ou sem nenhum cadastrado) → 400, sem gravar", async () => {
      const corpo = { servicoUuid: SERVICO[CAT], descricao: "x", endereco: endereco({ latitude: -10, longitude: -50 }) };
      expect(await erro(() => criarComMapa.execute(A, cliente(), corpo))).toEqual({ status: 400, message: "O local marcado fica fora da área atendida" });
      await cadastrarCuiaba();
      expect(await erro(() => criarComMapa.execute(A, cliente(), corpo))).toEqual({ status: 400, message: "O local marcado fica fora da área atendida" });
      expect(await dataSource.query(`SELECT 1 FROM servico_pedidos WHERE company_uuid = $1`, [A])).toHaveLength(0);
    });

    test("sem coordenadas: cidade e bairro continuam obrigatórios; coordenadas nulas no detalhe", async () => {
      expect(await erro(() => criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", endereco: { cidadeIbge: SP } }))).toEqual({
        status: 400,
        message: "Informe o bairro",
      });
      expect(await erro(() => criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", endereco: { bairro: "Centro" } }))).toEqual({
        status: 400,
        message: "Cidade inválida",
      });
      const { uuid } = await criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", endereco: endereco() });
      expect((await detalhar.execute(A, P.cliente, uuid)).pedido.endereco).toMatchObject({ latitude: null, longitude: null, bairro: "Centro" });
    });

    test("só uma das duas, texto inválido ou fora dos limites → 400 Localização inválida", async () => {
      for (const coords of [{ latitude: -15.6 }, { longitude: -56.1 }, { latitude: "abc", longitude: 1 }, { latitude: 91, longitude: 0 }, { latitude: 0, longitude: -181 }]) {
        expect(await erro(() => criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", endereco: endereco(coords) }))).toEqual({
          status: 400,
          message: "Localização inválida",
        });
      }
    });
  });

  describe("serviço com trajeto e/ou sem mídia", () => {
    const criarComMapa = new CriarPedidoUsecase(repo, new LocalizarCidadeUsecase(new CidadesAtendidasRepository(new ConnectionHub({ database: dataSource }))));
    // Quadrado em volta de (-15.6, -56.1), cadastrado como Cuiabá na empresa A.
    const perimetro = [
      { latitude: -15.5, longitude: -56.2 },
      { latitude: -15.5, longitude: -56.0 },
      { latitude: -15.7, longitude: -56.0 },
      { latitude: -15.7, longitude: -56.2 },
    ];
    const partida = { latitude: -15.6, longitude: -56.1 };
    const chegadaNaArea = { latitude: -15.65, longitude: -56.05 };
    // Fora da área (Várzea Grande-ish, mais a oeste).
    const chegadaFora = { latitude: -15.6, longitude: -56.4 };

    async function parametrizar(pedeTrajeto: boolean, aceitaMidia: boolean) {
      await dataSource.query(`UPDATE servico_servicos SET pede_trajeto = $2, aceita_midia = $3 WHERE uuid = $1`, [SERVICO[CAT], pedeTrajeto, aceitaMidia]);
      await dataSource.query(`INSERT INTO servico_cidades (uuid, company_uuid, cidade_ibge, cidade, uf, poligonos) VALUES ($1, $2, $3, 'Cuiabá', 'MT', $4::jsonb)`, [
        id(82),
        A,
        String(CUIABA),
        JSON.stringify([perimetro]),
      ]);
    }

    test("passageiro (trajeto, sem mídia): grava partida, chegada e km em linha reta; descrição opcional; avisa pela cidade da partida", async () => {
      await parametrizar(true, false);
      const { uuid } = await criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], endereco: partida, destino: chegadaNaArea });
      const [p] = await dataSource.query(
        `SELECT cidade, latitude, longitude, destino_latitude, destino_longitude, destino_cidade, destino_uf, distancia_km, descricao FROM servico_pedidos WHERE uuid = $1`,
        [uuid],
      );
      expect(p).toEqual({
        cidade: "Cuiabá",
        latitude: "-15.600000",
        longitude: "-56.100000",
        destino_latitude: "-15.650000",
        destino_longitude: "-56.050000",
        destino_cidade: "Cuiabá",
        destino_uf: "MT",
        distancia_km: "7.7",
        descricao: null,
      });
      expect((await avisos(uuid)).map((l: any) => l.prestador_uuid)).toEqual([PR.outraCidade]);
      expect((await detalhar.execute(A, P.cliente, uuid)).pedido.trajeto).toEqual({
        distanciaKm: 7.7,
        destino: { cidade: "Cuiabá", uf: "MT", latitude: -15.65, longitude: -56.05 },
      });
      expect((await listar.execute(A, P.cliente))[0].trajeto).toEqual({ distanciaKm: 7.7, destino: { cidade: "Cuiabá", uf: "MT" } });
    });

    test("chegada fora da área é aceita, sem cidade; partida fora da área é recusada", async () => {
      await parametrizar(true, false);
      const { uuid } = await criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], endereco: partida, destino: chegadaFora });
      const [p] = await dataSource.query(`SELECT destino_cidade, destino_uf, distancia_km FROM servico_pedidos WHERE uuid = $1`, [uuid]);
      expect(p).toEqual({ destino_cidade: null, destino_uf: null, distancia_km: "32.1" });
      expect(await erro(() => criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], endereco: chegadaFora, destino: partida }))).toEqual({
        status: 400,
        message: "O local de partida fica fora da área atendida",
      });
    });

    test("trajeto exige partida e chegada no mapa", async () => {
      await parametrizar(true, true);
      expect(await erro(() => criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], endereco: endereco(), destino: chegadaNaArea }))).toEqual({
        status: 400,
        message: "Marque o local de partida no mapa",
      });
      for (const destino of [undefined, {}, { latitude: -15.6 }]) {
        expect(await erro(() => criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], endereco: partida, destino }))).toEqual({
          status: 400,
          message: destino && "latitude" in destino ? "Localização inválida" : "Marque o local de chegada no mapa",
        });
      }
      expect(await dataSource.query(`SELECT 1 FROM servico_pedidos WHERE company_uuid = $1`, [A])).toHaveLength(0);
    });

    test("mudança (trajeto com mídia): aceita foto e áudio junto do trajeto", async () => {
      await parametrizar(true, true);
      await arquivo(id(301), "foto");
      const { uuid } = await criarComMapa.execute(A, cliente(), { servicoUuid: SERVICO[CAT], endereco: partida, destino: chegadaNaArea, arquivosUuids: [id(301)] });
      expect((await dataSource.query(`SELECT dono_uuid FROM servico_arquivos WHERE uuid = $1`, [id(301)]))[0].dono_uuid).toBe(uuid);
    });

    test("sem mídia: recusa arquivos; sem trajeto e sem mídia, a descrição é obrigatória", async () => {
      await parametrizar(false, false);
      await arquivo(id(302), "foto");
      expect(await erro(() => criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", arquivosUuids: [id(302)], endereco: endereco() }))).toEqual({
        status: 400,
        message: "Este serviço não aceita áudio, fotos ou vídeos",
      });
      expect(await erro(() => criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], endereco: endereco() }))).toEqual({
        status: 400,
        message: "Descreva o que você precisa",
      });
    });

    test("serviço sem trajeto ignora destino enviado; trajeto nulo nas consultas", async () => {
      const { uuid } = await criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: "x", endereco: endereco(), destino: chegadaNaArea });
      const [p] = await dataSource.query(`SELECT destino_latitude, distancia_km FROM servico_pedidos WHERE uuid = $1`, [uuid]);
      expect(p).toEqual({ destino_latitude: null, distancia_km: null });
      expect((await detalhar.execute(A, P.cliente, uuid)).pedido.trajeto).toBeNull();
    });
  });

  describe("listar e detalhar", () => {
    test("meus: só do cliente, com conversas e não lidas (só mensagens de prestador, não sistema)", async () => {
      const { uuid, conversa } = await pedidoComConversa();
      await criar.execute(A, cliente(P.outroCliente), { servicoUuid: SERVICO[CAT], descricao: "de outro", endereco: endereco() });
      await dataSource.query(
        `INSERT INTO servico_mensagens (uuid, company_uuid, conversa_uuid, autor_pessoa_uuid, texto, sistema, lida_em) VALUES
         ($1, $5, $6, $2, 'oi', false, NULL), ($3, $5, $6, $2, 'oi 2', false, NULL), ($4, $5, $6, $2, 'lida', false, now()), ($7, $5, $6, $8, 'do cliente', false, NULL), ($9, $5, $6, $8, 'sistema', true, NULL)`,
        [id(201), P.ouro, id(202), id(203), A, conversa, id(204), P.cliente, id(205)],
      );
      const lista = await listar.execute(A, P.cliente);
      expect(lista).toHaveLength(1);
      expect(lista[0]).toMatchObject({ uuid, status: "aberto", conversasQtd: 1, naoLidas: 2 });
    });

    test("detalhe: interessados com foto assinada, nota e conversa; outro cliente → 404", async () => {
      const { uuid, conversa } = await pedidoComConversa();
      await arquivo(id(301), "foto", { por: P.ouro, donoTipo: "foto_pessoa", dono: P.ouro });
      await dataSource.query(`UPDATE servico_pessoas SET foto_arquivo_uuid = $1, nome = 'Maria' WHERE uuid = $2`, [id(301), P.ouro]);
      await dataSource.query(`UPDATE servico_prestadores SET nota_media = 4.80, avaliacoes_qtd = 5 WHERE uuid = $1`, [PR.ouro]);
      const d = await detalhar.execute(A, P.cliente, uuid);
      expect(d.pedido).toMatchObject({ uuid, status: "aberto", descricao: "Preciso", endereco: { bairro: "Centro", cidade: "São Paulo" } });
      expect(d.interessados).toEqual([{ prestadorUuid: PR.ouro, nome: "Maria", fotoUrl: `get:servicos/${id(301)}`, notaMedia: 4.8, avaliacoesQtd: 5, conversaUuid: conversa, descricao: null, portfolioUuids: [], comentarios: [] }]);
      expect(await erro(() => detalhar.execute(A, P.outroCliente, uuid))).toEqual({ status: 404, message: "Pedido não encontrado" });
      expect(await erro(() => detalhar.execute(B, P.cliente, uuid))).toEqual({ status: 404, message: "Pedido não encontrado" });
    });
  });

  describe("detalhe: dados do cartão do prestador", () => {
    test("descrição, portfólio (sem excluído/não confirmado) e até 3 comentários (sem oculto, vazio ou excluído)", async () => {
      const { uuid } = await pedidoComConversa();
      await dataSource.query(`UPDATE servico_prestadores SET descricao = 'Faço de tudo' WHERE uuid = $1`, [PR.ouro]);
      await arquivo(id(401), "foto", { por: P.ouro, donoTipo: "portfolio", dono: PR.ouro });
      await arquivo(id(402), "foto", { por: P.ouro, donoTipo: "portfolio", dono: PR.ouro });
      await arquivo(id(403), "foto", { por: P.ouro, donoTipo: "portfolio", dono: PR.ouro });
      await arquivo(id(404), "foto", { por: P.ouro, donoTipo: "portfolio", dono: PR.ouro, confirmado: false });
      await dataSource.query(`UPDATE servico_arquivos SET deleted_at = now() WHERE uuid = $1`, [id(403)]);
      // 6 avaliações: 1 oculta, 1 sem comentário, 1 excluída, 4 válidas (a mais antiga fica de fora pelo limite de 3).
      const aval = [
        { n: 1, nota: 5, texto: "mais antiga", oculto: false, vazio: false, excluida: false, dias: 10 },
        { n: 2, nota: 4, texto: "b", oculto: false, vazio: false, excluida: false, dias: 4 },
        { n: 3, nota: 3, texto: "c", oculto: false, vazio: false, excluida: false, dias: 3 },
        { n: 4, nota: 2, texto: "d", oculto: false, vazio: false, excluida: false, dias: 2 },
        { n: 5, nota: 1, texto: "oculto", oculto: true, vazio: false, excluida: false, dias: 1 },
        { n: 6, nota: 5, texto: "  ", oculto: false, vazio: true, excluida: false, dias: 1 },
        { n: 7, nota: 5, texto: "excluida", oculto: false, vazio: false, excluida: true, dias: 1 },
      ];
      for (const a of aval) {
        const ped = (await criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: `p${a.n}`, endereco: endereco() })).uuid;
        await dataSource.query(
          `INSERT INTO servico_avaliacoes (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, nota, comentario, comentario_oculto, created_at, deleted_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now() - ($9 || ' days')::interval, CASE WHEN $10 THEN now() END)`,
          [id(500 + a.n), A, ped, PR.ouro, P.cliente, a.nota, a.texto, a.oculto, String(a.dias), a.excluida],
        );
      }
      const [i] = (await detalhar.execute(A, P.cliente, uuid)).interessados;
      expect(i.descricao).toBe("Faço de tudo");
      expect(i.portfolioUuids.sort()).toEqual([id(401), id(402)]);
      expect(i.comentarios.map((c: any) => c.comentario)).toEqual(["d", "c", "b"]);
      expect(i.comentarios[0]).toMatchObject({ nota: 2 });
      expect(i.comentarios[0].criadaEm).toBeInstanceOf(Date);
    });
  });

  describe("cancelar e expirar", () => {
    test("cancelar: conversas somente leitura + mensagem de sistema do cliente + evento por prestador", async () => {
      const { uuid, conversa } = await pedidoComConversa(PR.ouro);
      expect(await cancelar.execute(A, P.cliente, uuid)).toEqual({ status: "cancelado" });
      const [p] = await dataSource.query(`SELECT status, cancelado_em FROM servico_pedidos WHERE uuid = $1`, [uuid]);
      expect(p.status).toBe("cancelado");
      expect(p.cancelado_em).not.toBeNull();
      expect((await dataSource.query(`SELECT status FROM servico_conversas WHERE uuid = $1`, [conversa]))[0].status).toBe("somente_leitura");
      const msgs = await dataSource.query(`SELECT texto, sistema, autor_pessoa_uuid FROM servico_mensagens WHERE conversa_uuid = $1`, [conversa]);
      expect(msgs).toEqual([{ texto: "O cliente cancelou o pedido", sistema: true, autor_pessoa_uuid: P.cliente }]);
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.ouro, "pedido:atualizado", { pedidoUuid: uuid, status: "cancelado" });
    });

    test("cancelar: só o dono (404) e só aberto (409)", async () => {
      const { uuid } = await pedidoComConversa();
      expect(await erro(() => cancelar.execute(A, P.outroCliente, uuid))).toEqual({ status: 404, message: "Pedido não encontrado" });
      await cancelar.execute(A, P.cliente, uuid);
      expect(await erro(() => cancelar.execute(A, P.cliente, uuid))).toEqual({ status: 409, message: "Pedido não está mais aberto" });
      const { uuid: contratado } = await pedidoComConversa();
      await dataSource.query(`UPDATE servico_pedidos SET status = 'contratado', contratado_em = now() WHERE uuid = $1`, [contratado]);
      expect(await erro(() => cancelar.execute(A, P.cliente, contratado))).toEqual({ status: 409, message: "Pedido não está mais aberto" });
    });

    test("expirar: só aberto vencido; mesmo efeito do cancelamento com a mensagem 'O pedido expirou'", async () => {
      const vencido = await pedidoComConversa(PR.ouro);
      const novo = await pedidoComConversa(PR.prata);
      const vencidoContratado = await pedidoComConversa(PR.basico);
      await dataSource.query(`UPDATE servico_pedidos SET expira_em = now() - interval '1 day' WHERE uuid = ANY($1)`, [[vencido.uuid, vencidoContratado.uuid]]);
      await dataSource.query(`UPDATE servico_pedidos SET status = 'contratado' WHERE uuid = $1`, [vencidoContratado.uuid]);

      await expirar.execute([A, B]);

      const status = async (u: string) => (await dataSource.query(`SELECT status FROM servico_pedidos WHERE uuid = $1`, [u]))[0].status;
      expect(await status(vencido.uuid)).toBe("expirado");
      expect(await status(novo.uuid)).toBe("aberto");
      expect(await status(vencidoContratado.uuid)).toBe("contratado");
      expect((await dataSource.query(`SELECT status FROM servico_conversas WHERE uuid = $1`, [vencido.conversa]))[0].status).toBe("somente_leitura");
      expect((await dataSource.query(`SELECT status FROM servico_conversas WHERE uuid = $1`, [novo.conversa]))[0].status).toBe("ativa");
      const msgs = await dataSource.query(`SELECT texto, sistema, autor_pessoa_uuid FROM servico_mensagens WHERE conversa_uuid = $1`, [vencido.conversa]);
      expect(msgs).toEqual([{ texto: "O pedido expirou", sistema: true, autor_pessoa_uuid: P.cliente }]);
      expect(notificador.emitirParaPessoa).toHaveBeenCalledTimes(1);
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.ouro, "pedido:atualizado", { pedidoUuid: vencido.uuid, status: "expirado" });
    });

    test("expirar: erro inesperado num pedido é logado, os outros expiram e os eventos deles saem", async () => {
      const quebra = await pedidoComConversa(PR.ouro);
      const ok = await pedidoComConversa(PR.prata);
      await dataSource.query(`UPDATE servico_pedidos SET expira_em = now() - interval '1 day' WHERE uuid = $1`, [quebra.uuid]);
      await dataSource.query(`UPDATE servico_pedidos SET expira_em = now() - interval '1 day' WHERE uuid = $1`, [ok.uuid]);
      // A primeira transação de expiração falha com erro que não é 409.
      let chamadas = 0;
      const banco = new Proxy(dataSource, {
        get(alvo, prop) {
          if (prop === "transaction") {
            return (fn: any) => (++chamadas === 1 ? Promise.reject(new Error("banco caiu")) : alvo.transaction(fn));
          }
          const v = (alvo as any)[prop];
          return typeof v === "function" ? v.bind(alvo) : v;
        },
      });
      const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
      try {
        await new ExpirarPedidosUsecase(new PedidosRepository(new ConnectionHub({ database: banco })), notificador).execute([A]);
        expect(log).toHaveBeenCalledWith(expect.stringContaining("falha ao expirar o pedido"), "banco caiu");
      } finally {
        log.mockRestore();
      }
      const status = async (u: string) => (await dataSource.query(`SELECT status FROM servico_pedidos WHERE uuid = $1`, [u]))[0].status;
      expect(chamadas).toBe(2);
      expect([await status(quebra.uuid), await status(ok.uuid)].sort()).toEqual(["aberto", "expirado"]);
      expect(notificador.emitirParaPessoa).toHaveBeenCalledTimes(1);
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, expect.any(String), "pedido:atualizado", expect.objectContaining({ status: "expirado" }));
    });
  });
});
