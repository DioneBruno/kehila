import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { criarArvore } from "../../__test__/arvore.fixture";
import { CategoriasRepository } from "../../categorias/categorias.repository";
import { DeletarCategoriaUsecase, IncluirCategoriaUsecase } from "../../categorias/categorias.usecases";
import { ArvoreRepository } from "../arvore.repository";
import {
  AlterarGrupoUsecase,
  AlterarServicoUsecase,
  ArvorePainelUsecase,
  ArvorePublicaUsecase,
  DeletarGrupoUsecase,
  DeletarServicoUsecase,
  IncluirGrupoUsecase,
  IncluirServicoUsecase,
  ItemImagemUsecase,
} from "../arvore.usecases";
import { ArquivosRepository } from "../../arquivos/arquivos.repository";
import { ArquivosService } from "../../arquivos/arquivos.service";

const A = "b0f20000-0000-4000-8000-0000000000a1";
const B = "b0f20000-0000-4000-8000-0000000000b1";
const NOME_USER = "Usuário Servicos Arvore";
/** Grupo/serviço sem imagem e fora do início, como aparecem na árvore pública e na do painel. */
const SEM_EXTRAS = { imagemUrl: null, mostrarInicio: false };
const SEM_EXTRAS_PAINEL = { ...SEM_EXTRAS, imagemArquivoUuid: null };

const TABELAS = [
  "servico_pedidos",
  "servico_prestador_servicos",
  "servico_prestadores",
  "servico_pessoas",
  "servico_servicos",
  "servico_grupos",
  "servico_categorias",
  "servico_arquivos",
];

async function limpar() {
  for (const t of TABELAS) await dataSource.query(`DELETE FROM ${t} WHERE company_uuid IN ($1, $2)`, [A, B]);
}

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

let telefone = 0;
async function pessoa(company = A) {
  const uuid = randomUUID();
  const user = randomUUID();
  await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, $2)`, [user, NOME_USER]);
  await dataSource.query(
    `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Fulano', $4)`,
    [uuid, company, user, `6599888${String(++telefone).padStart(4, "0")}`],
  );
  return uuid;
}

async function prestador(servicosUuids: string[] = [], status = "pendente", company = A) {
  const uuid = randomUUID();
  await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, $4)`, [
    uuid,
    company,
    await pessoa(company),
    status,
  ]);
  for (const servicoUuid of servicosUuids) {
    await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES ($1, $2, $3, $4)`, [
      randomUUID(),
      company,
      uuid,
      servicoUuid,
    ]);
  }
  return uuid;
}

async function servicosDoPrestador(prestadorUuid: string): Promise<string[]> {
  const linhas: { servico_uuid: string }[] = await dataSource.query(
    `SELECT servico_uuid FROM servico_prestador_servicos WHERE prestador_uuid = $1 AND deleted_at IS NULL ORDER BY servico_uuid`,
    [prestadorUuid],
  );
  return linhas.map((l) => l.servico_uuid);
}

describe("árvore de serviços (categoria → grupo → serviço)", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const repo = new ArvoreRepository(hub);
  const storage: any = { generatePresignerUrl: jest.fn((p: string) => Promise.resolve(`https://get/${p}`)) };
  const categorias = new CategoriasRepository(hub);
  const incluirCategoria = new IncluirCategoriaUsecase(categorias);
  const deletarCategoria = new DeletarCategoriaUsecase(categorias);
  const painel = new ArvorePainelUsecase(repo, storage);
  const publica = new ArvorePublicaUsecase(repo, storage);
  const incluirGrupo = new IncluirGrupoUsecase(repo);
  const alterarGrupo = new AlterarGrupoUsecase(repo);
  const deletarGrupo = new DeletarGrupoUsecase(repo);
  const incluirServico = new IncluirServicoUsecase(repo);
  const alterarServico = new AlterarServicoUsecase(repo);
  const deletarServico = new DeletarServicoUsecase(repo);

  async function categoria(nome: string, extra: { ordem?: number; ativa?: boolean; imagemArquivoUuid?: string; company?: string } = {}) {
    const { company = A, ...resto } = extra;
    return (await incluirCategoria.execute({ companyUuid: company, nome, ...resto })).uuid;
  }

  async function grupo(categoriaUuid: string, nome: string, extra: { ordem?: number; ativo?: boolean } = {}) {
    return (await incluirGrupo.execute({ companyUuid: A, categoriaUuid, nome, ...extra })).uuid;
  }

  async function servico(grupoUuid: string, nome: string, extra: { ordem?: number; ativo?: boolean } = {}) {
    return (await incluirServico.execute({ companyUuid: A, grupoUuid, nome, ...extra })).uuid;
  }

  async function imagem(dono = "categoria", extra: { company?: string; confirmado?: boolean } = {}) {
    const { company = A, confirmado = true } = extra;
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, midia, path, mime, confirmado) VALUES ($1, $2, $3, 'foto', $4, 'image/png', $5)`,
      [uuid, company, dono, `servicos/${company}/${dono}/${uuid}.png`, confirmado],
    );
    return uuid;
  }

  /** Casa (ordem 0, com imagem): Hidráulica (ordem 0) e Elétrica (ordem 1) visíveis, Oculto inativo; Vazia sem serviço visível; Inativa desativada. */
  async function montarArvore() {
    const img = await imagem();
    const casa = await categoria("Casa", { imagemArquivoUuid: img });
    const vazia = await categoria("Vazia", { ordem: -1 });
    const inativa = await categoria("Inativa", { ativa: false });
    await categoria("Da B", { company: B });
    const eletrica = await grupo(casa, "Elétrica", { ordem: 1 });
    const hidraulica = await grupo(casa, "Hidráulica");
    const oculto = await grupo(casa, "Oculto", { ativo: false });
    const tomada = await servico(eletrica, "Tomada");
    const vazamento = await servico(hidraulica, "Vazamento");
    const caixa = await servico(hidraulica, "Caixa d'água");
    const desligado = await servico(hidraulica, "Desligado", { ativo: false });
    const primeiro = await servico(hidraulica, "Zelador", { ordem: -5 });
    const noOculto = await servico(oculto, "No oculto");
    const grupoVazia = await grupo(vazia, "Grupo da vazia");
    const soInativo = await servico(grupoVazia, "Só inativo", { ativo: false });
    const grupoInativa = await grupo(inativa, "Grupo da inativa");
    const daInativa = await servico(grupoInativa, "Da inativa");
    return {
      img,
      casa,
      vazia,
      inativa,
      eletrica,
      hidraulica,
      oculto,
      tomada,
      vazamento,
      caixa,
      desligado,
      primeiro,
      noOculto,
      grupoVazia,
      soInativo,
      grupoInativa,
      daInativa,
    };
  }

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [A, "test-serv-arvore-a"],
      [B, "test-serv-arvore-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Arvore', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = $1`, [NOME_USER]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("árvore pública: só visíveis, sem categoria ou grupo vazio, ordenada por ordem e nome em cada nível", async () => {
    const t = await montarArvore();
    expect(await publica.execute(A)).toEqual([
      {
        uuid: t.casa,
        nome: "Casa",
        icone: null,
        imagemUrl: `https://get/servicos/${A}/categoria/${t.img}.png`,
        grupos: [
          {
            uuid: t.hidraulica,
            nome: "Hidráulica",
            ...SEM_EXTRAS,
            servicos: [
              { uuid: t.primeiro, nome: "Zelador", ...SEM_EXTRAS },
              { uuid: t.caixa, nome: "Caixa d'água", ...SEM_EXTRAS },
              { uuid: t.vazamento, nome: "Vazamento", ...SEM_EXTRAS },
            ],
          },
          { uuid: t.eletrica, nome: "Elétrica", ...SEM_EXTRAS, servicos: [{ uuid: t.tomada, nome: "Tomada", ...SEM_EXTRAS }] },
        ],
      },
    ]);
    expect(await publica.execute(B)).toEqual([]);
  });

  test("árvore do painel traz inativos e vazios, com ordem e ativo", async () => {
    const t = await montarArvore();
    const arvore = await painel.execute(A);
    expect(arvore.map((c) => [c.nome, c.ativa, c.grupos.length])).toEqual([
      ["Vazia", true, 1],
      ["Casa", true, 3],
      ["Inativa", false, 1],
    ]);
    const casa = arvore[1];
    expect(casa).toMatchObject({ uuid: t.casa, imagemArquivoUuid: t.img, imagemUrl: `https://get/servicos/${A}/categoria/${t.img}.png` });
    expect(casa.grupos.map((g) => [g.nome, g.ordem, g.ativo])).toEqual([
      ["Hidráulica", 0, true],
      ["Oculto", 0, false],
      ["Elétrica", 1, true],
    ]);
    expect(casa.grupos[0].servicos).toEqual([
      { uuid: t.primeiro, nome: "Zelador", ordem: -5, ativo: true, ...SEM_EXTRAS_PAINEL },
      { uuid: t.caixa, nome: "Caixa d'água", ordem: 0, ativo: true, ...SEM_EXTRAS_PAINEL },
      { uuid: t.desligado, nome: "Desligado", ordem: 0, ativo: false, ...SEM_EXTRAS_PAINEL },
      { uuid: t.vazamento, nome: "Vazamento", ordem: 0, ativo: true, ...SEM_EXTRAS_PAINEL },
    ]);
    expect(await painel.execute(B)).toEqual([expect.objectContaining({ nome: "Da B", grupos: [] })]);
  });

  test("grupo: valida nome, recusa duplicado na mesma categoria (sem caixa) e aceita em outra categoria", async () => {
    const casa = await categoria("Casa");
    const jardim = await categoria("Jardim");
    const msgNome = { status: 400, message: "Nome do grupo deve ter entre 1 e 80 caracteres" };
    expect(await erro(() => incluirGrupo.execute({ companyUuid: A, categoriaUuid: casa, nome: "  " }))).toEqual(msgNome);
    expect(await erro(() => incluirGrupo.execute({ companyUuid: A, categoriaUuid: casa, nome: "x".repeat(81) }))).toEqual(msgNome);
    const criado = await incluirGrupo.execute({ companyUuid: A, categoriaUuid: casa, nome: "  Elétrica  " });
    expect(criado).toEqual({ uuid: expect.any(String), nome: "Elétrica", ordem: 0, ativo: true, imagemArquivoUuid: null, mostrarInicio: false });
    expect(await erro(() => incluirGrupo.execute({ companyUuid: A, categoriaUuid: casa, nome: "ELÉTRICA" }))).toEqual({
      status: 409,
      message: "Já existe um grupo com este nome",
    });
    expect(await erro(() => incluirGrupo.execute({ companyUuid: A, categoriaUuid: jardim, nome: "Elétrica" }))).toBeNull();
  });

  test("grupo: categoria de outra empresa, excluída ou inválida → 404", async () => {
    const daB = await categoria("Da B", { company: B });
    const excluida = await categoria("Excluída");
    await deletarCategoria.execute({ companyUuid: A, uuid: excluida });
    const esperado = { status: 404, message: "Categoria não encontrada" };
    for (const categoriaUuid of [daB, excluida, randomUUID(), "x", undefined]) {
      expect(await erro(() => incluirGrupo.execute({ companyUuid: A, categoriaUuid, nome: "Grupo" }))).toEqual(esperado);
    }
  });

  test("grupo: alterar parcial mantém o resto; renomear para nome existente é 409; de outra empresa é 404", async () => {
    const casa = await categoria("Casa");
    const uuid = await grupo(casa, "Elétrica", { ordem: 3 });
    await grupo(casa, "Pintura");
    await alterarGrupo.execute({ companyUuid: A, uuid, ativo: false });
    const [{ grupos }] = await painel.execute(A);
    expect(grupos.find((g) => g.uuid === uuid)).toMatchObject({ nome: "Elétrica", ordem: 3, ativo: false });
    expect(await erro(() => alterarGrupo.execute({ companyUuid: A, uuid, nome: "pintura" }))).toEqual({
      status: 409,
      message: "Já existe um grupo com este nome",
    });
    expect(await erro(() => alterarGrupo.execute({ companyUuid: B, uuid, nome: "Invadido" }))).toEqual({
      status: 404,
      message: "Grupo não encontrado",
    });
    expect(await erro(() => alterarGrupo.execute({ companyUuid: A, uuid, ordem: 1.5 }))).toEqual({ status: 400, message: "Ordem inválida" });
    expect((await erro(() => alterarGrupo.execute({ companyUuid: A, uuid, ativo: "sim" })))?.status).toBe(400);
  });

  test("serviço: valida nome, recusa duplicado no mesmo grupo e grupo de outra empresa", async () => {
    const { grupoUuid } = await criarArvore(A, { servicos: 0 });
    const outro = (await criarArvore(A, { servicos: 0 })).grupoUuid;
    const daB = (await criarArvore(B, { servicos: 0 })).grupoUuid;
    const msgNome = { status: 400, message: "Nome do serviço deve ter entre 1 e 80 caracteres" };
    expect(await erro(() => incluirServico.execute({ companyUuid: A, grupoUuid, nome: "x".repeat(81) }))).toEqual(msgNome);
    expect(await erro(() => incluirServico.execute({ companyUuid: A, grupoUuid, nome: "" }))).toEqual(msgNome);
    expect(await incluirServico.execute({ companyUuid: A, grupoUuid, nome: " Tomada ", ordem: 2 })).toEqual({
      uuid: expect.any(String),
      nome: "Tomada",
      ordem: 2,
      ativo: true,
      imagemArquivoUuid: null,
      mostrarInicio: false,
      ligados: 0,
    });
    expect(await erro(() => incluirServico.execute({ companyUuid: A, grupoUuid, nome: "tomada" }))).toEqual({
      status: 409,
      message: "Já existe um serviço com este nome",
    });
    expect(await erro(() => incluirServico.execute({ companyUuid: A, grupoUuid: outro, nome: "Tomada" }))).toBeNull();
    expect(await erro(() => incluirServico.execute({ companyUuid: A, grupoUuid: daB, nome: "Tomada" }))).toEqual({
      status: 404,
      message: "Grupo não encontrado",
    });
  });

  test("serviço: alterar parcial e de outra empresa", async () => {
    const { servicosUuids } = await criarArvore(A, { servicos: 2 });
    const [uuid, outro] = servicosUuids;
    await alterarServico.execute({ companyUuid: A, uuid, nome: "Novo nome", ativo: false });
    const [linha] = await dataSource.query(`SELECT nome, ordem, ativo FROM servico_servicos WHERE uuid = $1`, [uuid]);
    expect(linha).toEqual({ nome: "Novo nome", ordem: 0, ativo: false });
    const [{ nome: nomeOutro }] = await dataSource.query(`SELECT nome FROM servico_servicos WHERE uuid = $1`, [outro]);
    expect(await erro(() => alterarServico.execute({ companyUuid: A, uuid, nome: nomeOutro.toUpperCase() }))).toEqual({
      status: 409,
      message: "Já existe um serviço com este nome",
    });
    expect(await erro(() => alterarServico.execute({ companyUuid: B, uuid, nome: "X" }))).toEqual({ status: 404, message: "Serviço não encontrado" });
  });

  test("exclusões: categoria com grupo e grupo com serviço são recusados; vazios são excluídos", async () => {
    const { categoriaUuid, grupoUuid, servicosUuids } = await criarArvore(A);
    expect(await erro(() => deletarCategoria.execute({ companyUuid: A, uuid: categoriaUuid }))).toEqual({
      status: 409,
      message: "Categoria com grupos: exclua ou desative os grupos antes",
    });
    expect(await erro(() => deletarGrupo.execute({ companyUuid: A, uuid: grupoUuid }))).toEqual({
      status: 409,
      message: "Grupo com serviços: exclua ou desative os serviços antes",
    });
    expect(await erro(() => deletarServico.execute({ companyUuid: B, uuid: servicosUuids[0] }))).toEqual({
      status: 404,
      message: "Serviço não encontrado",
    });
    expect(await erro(() => deletarGrupo.execute({ companyUuid: B, uuid: grupoUuid }))).toEqual({ status: 404, message: "Grupo não encontrado" });
    await deletarServico.execute({ companyUuid: A, uuid: servicosUuids[0] });
    await deletarGrupo.execute({ companyUuid: A, uuid: grupoUuid });
    await deletarCategoria.execute({ companyUuid: A, uuid: categoriaUuid });
    expect(await painel.execute(A)).toEqual([]);
    const [linha] = await dataSource.query(`SELECT deleted_at IS NOT NULL AS excluido FROM servico_grupos WHERE uuid = $1`, [grupoUuid]);
    expect(linha.excluido).toBe(true);
  });

  test("exclusão de serviço com pedido ou prestador ligado → 409", async () => {
    const { categoriaUuid, servicosUuids } = await criarArvore(A, { servicos: 2 });
    const [comPedido, comPrestador] = servicosUuids;
    await dataSource.query(
      `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo) VALUES ($1, $2, $3, $4, $5, 'Faxina')`,
      [randomUUID(), A, await pessoa(), categoriaUuid, comPedido],
    );
    await prestador([comPrestador]);
    const esperado = { status: 409, message: "Serviço em uso: desative em vez de excluir" };
    expect(await erro(() => deletarServico.execute({ companyUuid: A, uuid: comPedido }))).toEqual(esperado);
    expect(await erro(() => deletarServico.execute({ companyUuid: A, uuid: comPrestador }))).toEqual(esperado);
  });

  describe("imagem e destaque no início (grupo e serviço)", () => {
    test("inclui com imagem e mostrarInicio; painel e pública trazem a URL assinada e o destaque", async () => {
      const casa = await categoria("Casa");
      const imgGrupo = await imagem("grupo");
      const imgServico = await imagem("servico");
      const g = await incluirGrupo.execute({ companyUuid: A, categoriaUuid: casa, nome: "Limpeza", imagemArquivoUuid: imgGrupo.toUpperCase(), mostrarInicio: true });
      expect(g).toMatchObject({ imagemArquivoUuid: imgGrupo, mostrarInicio: true });
      const s = await incluirServico.execute({ companyUuid: A, grupoUuid: g.uuid, nome: "Faxina", imagemArquivoUuid: imgServico, mostrarInicio: true });
      await incluirServico.execute({ companyUuid: A, grupoUuid: g.uuid, nome: "Passar roupa" });

      const [{ grupos }] = await painel.execute(A);
      expect(grupos[0]).toMatchObject({
        imagemArquivoUuid: imgGrupo,
        imagemUrl: `https://get/servicos/${A}/grupo/${imgGrupo}.png`,
        mostrarInicio: true,
      });
      expect(grupos[0].servicos.find((x) => x.uuid === s.uuid)).toMatchObject({
        imagemArquivoUuid: imgServico,
        imagemUrl: `https://get/servicos/${A}/servico/${imgServico}.png`,
        mostrarInicio: true,
      });
      const [publicaCasa] = await publica.execute(A);
      expect(publicaCasa.grupos[0]).toEqual({
        uuid: g.uuid,
        nome: "Limpeza",
        imagemUrl: `https://get/servicos/${A}/grupo/${imgGrupo}.png`,
        mostrarInicio: true,
        servicos: [
          { uuid: s.uuid, nome: "Faxina", imagemUrl: `https://get/servicos/${A}/servico/${imgServico}.png`, mostrarInicio: true },
          { uuid: expect.any(String), nome: "Passar roupa", imagemUrl: null, mostrarInicio: false },
        ],
      });
    });

    test("alterar sem os campos mantém; null remove a imagem; mostrarInicio liga e desliga", async () => {
      const casa = await categoria("Casa");
      const img = await imagem("grupo");
      const uuid = await grupo(casa, "Limpeza");
      await alterarGrupo.execute({ companyUuid: A, uuid, imagemArquivoUuid: img, mostrarInicio: true });
      await alterarGrupo.execute({ companyUuid: A, uuid, nome: "Limpeza 2" });
      expect((await painel.execute(A))[0].grupos[0]).toMatchObject({ nome: "Limpeza 2", imagemArquivoUuid: img, mostrarInicio: true });
      await alterarGrupo.execute({ companyUuid: A, uuid, imagemArquivoUuid: null, mostrarInicio: false });
      expect((await painel.execute(A))[0].grupos[0]).toMatchObject({ imagemArquivoUuid: null, imagemUrl: null, mostrarInicio: false });

      const { servicosUuids } = await criarArvore(A, { servicos: 1 });
      const imgS = await imagem("servico");
      await alterarServico.execute({ companyUuid: A, uuid: servicosUuids[0], imagemArquivoUuid: imgS, mostrarInicio: true });
      await alterarServico.execute({ companyUuid: A, uuid: servicosUuids[0], ordem: 4 });
      const [linha] = await dataSource.query(`SELECT imagem_arquivo_uuid, mostrar_inicio, ordem FROM servico_servicos WHERE uuid = $1`, [servicosUuids[0]]);
      expect(linha).toEqual({ imagem_arquivo_uuid: imgS, mostrar_inicio: true, ordem: 4 });
    });

    test("imagem precisa ser do tipo certo, confirmada e da empresa; mostrarInicio precisa ser booleano", async () => {
      const casa = await categoria("Casa");
      const uuid = await grupo(casa, "Limpeza");
      const { servicosUuids } = await criarArvore(A, { servicos: 1 });
      const invalidasGrupo = [await imagem("categoria"), await imagem("servico"), await imagem("grupo", { confirmado: false }), await imagem("grupo", { company: B }), randomUUID(), "x", 7];
      const msg = { status: 400, message: "Imagem inválida" };
      for (const imagemArquivoUuid of invalidasGrupo) {
        expect(await erro(() => alterarGrupo.execute({ companyUuid: A, uuid, imagemArquivoUuid }))).toEqual(msg);
        expect(await erro(() => incluirGrupo.execute({ companyUuid: A, categoriaUuid: casa, nome: `G ${String(imagemArquivoUuid)}`, imagemArquivoUuid }))).toEqual(msg);
      }
      expect(await erro(() => alterarServico.execute({ companyUuid: A, uuid: servicosUuids[0], imagemArquivoUuid: await imagem("grupo") }))).toEqual(msg);
      expect(await erro(() => alterarGrupo.execute({ companyUuid: A, uuid, mostrarInicio: "sim" }))).toEqual({
        status: 400,
        message: "Campo mostrarInicio deve ser verdadeiro ou falso",
      });
    });

    test("envio da imagem grava arquivo `grupo`/`servico` confirmado e recusa formato inválido", async () => {
      const upload = jest.fn(() => Promise.resolve());
      const enviarImagem = new ItemImagemUsecase(new ArquivosService(new ArquivosRepository(hub), { ...storage, upload } as any));
      const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
      for (const tipo of ["grupo", "servico"] as const) {
        const { uuid } = await enviarImagem.enviar(A, tipo, png);
        const [linha] = await dataSource.query(`SELECT dono_tipo, confirmado, path FROM servico_arquivos WHERE uuid = $1`, [uuid]);
        expect(linha).toEqual({ dono_tipo: tipo, confirmado: true, path: `servicos/${A}/${tipo}/${uuid}.png` });
      }
      expect(await erro(() => enviarImagem.enviar(A, "grupo", Buffer.from("texto")))).toEqual({ status: 400, message: "Envie a imagem em JPG, PNG ou WebP" });
    });
  });

  describe("auto-ligação ao incluir serviço", () => {
    test("liga só quem tinha todos os serviços visíveis do grupo, qualquer que seja o status", async () => {
      const { grupoUuid, servicosUuids } = await criarArvore(A, { servicos: 2 });
      const p1 = await prestador(servicosUuids, "pendente");
      const p2 = await prestador([servicosUuids[0]], "aprovado");
      const p3 = await prestador([], "aprovado");
      const novo = await incluirServico.execute({ companyUuid: A, grupoUuid, nome: "Novo" });
      expect(novo.ligados).toBe(1);
      expect(await servicosDoPrestador(p1)).toEqual([...servicosUuids, novo.uuid].sort());
      expect(await servicosDoPrestador(p2)).toEqual([servicosUuids[0]]);
      expect(await servicosDoPrestador(p3)).toEqual([]);
    });

    test("grupo sem serviços visíveis não liga ninguém", async () => {
      const { grupoUuid, servicosUuids } = await criarArvore(A, { servicos: 1 });
      await alterarServico.execute({ companyUuid: A, uuid: servicosUuids[0], ativo: false });
      const p1 = await prestador(servicosUuids);
      await prestador();
      const vazio = (await criarArvore(A, { servicos: 0 })).grupoUuid;
      expect((await incluirServico.execute({ companyUuid: A, grupoUuid, nome: "Novo" })).ligados).toBe(0);
      expect((await incluirServico.execute({ companyUuid: A, grupoUuid: vazio, nome: "Novo" })).ligados).toBe(0);
      expect(await servicosDoPrestador(p1)).toEqual(servicosUuids);
    });

    test("serviço oculto do grupo não conta: quem tem os visíveis é ligado", async () => {
      const { grupoUuid, servicosUuids } = await criarArvore(A, { servicos: 3 });
      const [s1, s2, oculto] = servicosUuids;
      await alterarServico.execute({ companyUuid: A, uuid: oculto, ativo: false });
      const p1 = await prestador([s1, s2]);
      const p2 = await prestador([s1, oculto]);
      const novo = await incluirServico.execute({ companyUuid: A, grupoUuid, nome: "Novo" });
      expect(novo.ligados).toBe(1);
      expect(await servicosDoPrestador(p1)).toContain(novo.uuid);
      expect(await servicosDoPrestador(p2)).not.toContain(novo.uuid);
    });

    test("não liga quem já tem 300 serviços visíveis; marcações ocultas não contam no limite", async () => {
      const alvo = await criarArvore(A, { servicos: 2 });
      const outros = await criarArvore(A, { servicos: 298 });
      const oculto = await criarArvore(A, { servicos: 1 });
      await alterarGrupo.execute({ companyUuid: A, uuid: oculto.grupoUuid, ativo: false });
      const cheio = await prestador([...alvo.servicosUuids, ...outros.servicosUuids]);
      const quase = await prestador([...alvo.servicosUuids, ...outros.servicosUuids.slice(1), ...oculto.servicosUuids]);
      const novo = await incluirServico.execute({ companyUuid: A, grupoUuid: alvo.grupoUuid, nome: "Novo" });
      expect(novo.ligados).toBe(1);
      expect(await servicosDoPrestador(cheio)).not.toContain(novo.uuid);
      expect(await servicosDoPrestador(quase)).toContain(novo.uuid);
    });
  });

  describe("consultas de visibilidade", () => {
    test("servicoVisivel e contarVisiveis só consideram serviço, grupo e categoria ativos da empresa", async () => {
      const t = await montarArvore();
      expect(await repo.servicoVisivel(A, t.vazamento)).toEqual({ nome: "Vazamento", categoriaUuid: t.casa });
      for (const uuid of [t.desligado, t.noOculto, t.daInativa, randomUUID()]) expect(await repo.servicoVisivel(A, uuid)).toBeNull();
      expect(await repo.servicoVisivel(B, t.vazamento)).toBeNull();
      expect(await repo.contarVisiveis(A, [t.vazamento, t.vazamento, t.tomada, t.desligado, t.noOculto, t.daInativa])).toBe(2);
      expect(await repo.contarVisiveis(B, [t.vazamento])).toBe(0);
      expect(await repo.contarVisiveis(A, [])).toBe(0);
    });
  });
});
