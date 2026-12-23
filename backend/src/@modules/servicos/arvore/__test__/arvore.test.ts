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
import { ImagemPublicaUsecase } from "../../categorias/imagemPublica.usecase";

const A = "b0f20000-0000-4000-8000-0000000000a1";
const B = "b0f20000-0000-4000-8000-0000000000b1";
const NOME_USER = "Usuário Servicos Arvore";
/** Sem imagem: grupo fora do início e serviço dentro (os padrões ao incluir). */
const GRUPO_PUBLICO = { imagemUrl: null, mostrarNoInicio: false };
const SERVICO_PUBLICO = { imagemUrl: null, mostrarNoInicio: true };
const SERVICO_PAINEL = { ...SERVICO_PUBLICO, imagemArquivoUuid: null };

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
  const publica = new ArvorePublicaUsecase(repo);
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
        imagemUrl: `/servicos/imagens/${t.img}`,
        mostrarNoInicio: true,
        grupos: [
          {
            uuid: t.hidraulica,
            nome: "Hidráulica",
            icone: null,
            ...GRUPO_PUBLICO,
            servicos: [
              { uuid: t.primeiro, nome: "Zelador", icone: null, ...SERVICO_PUBLICO, pedeTrajeto: false, aceitaMidia: true },
              { uuid: t.caixa, nome: "Caixa d'água", icone: null, ...SERVICO_PUBLICO, pedeTrajeto: false, aceitaMidia: true },
              { uuid: t.vazamento, nome: "Vazamento", icone: null, ...SERVICO_PUBLICO, pedeTrajeto: false, aceitaMidia: true },
            ],
          },
          {
            uuid: t.eletrica,
            nome: "Elétrica",
            icone: null,
            ...GRUPO_PUBLICO,
            servicos: [{ uuid: t.tomada, nome: "Tomada", icone: null, ...SERVICO_PUBLICO, pedeTrajeto: false, aceitaMidia: true }],
          },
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
      { uuid: t.primeiro, nome: "Zelador", icone: null, ordem: -5, ativo: true, ...SERVICO_PAINEL, pedeTrajeto: false, aceitaMidia: true },
      { uuid: t.caixa, nome: "Caixa d'água", icone: null, ordem: 0, ativo: true, ...SERVICO_PAINEL, pedeTrajeto: false, aceitaMidia: true },
      { uuid: t.desligado, nome: "Desligado", icone: null, ordem: 0, ativo: false, ...SERVICO_PAINEL, pedeTrajeto: false, aceitaMidia: true },
      { uuid: t.vazamento, nome: "Vazamento", icone: null, ordem: 0, ativo: true, ...SERVICO_PAINEL, pedeTrajeto: false, aceitaMidia: true },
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
    expect(criado).toEqual({ uuid: expect.any(String), nome: "Elétrica", icone: null, ordem: 0, ativo: true, imagemArquivoUuid: null, mostrarNoInicio: false });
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
      icone: null,
      ordem: 2,
      ativo: true,
      imagemArquivoUuid: null,
      mostrarNoInicio: true,
      pedeTrajeto: false,
      aceitaMidia: true,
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

  test("ícone de grupo e serviço: inclui, alterar parcial mantém, vazio remove, sai na árvore pública e tem no máximo 60", async () => {
    const casa = await categoria("Casa");
    const grupo = await incluirGrupo.execute({ companyUuid: A, categoriaUuid: casa, nome: "Hidráulica", icone: " plumbing " });
    expect(grupo.icone).toBe("plumbing");
    const servico = await incluirServico.execute({ companyUuid: A, grupoUuid: grupo.uuid, nome: "Vazamento", icone: "water_drop" });
    const semIcone = await incluirServico.execute({ companyUuid: A, grupoUuid: grupo.uuid, nome: "Torneira" });
    expect([servico.icone, semIcone.icone]).toEqual(["water_drop", null]);
    await alterarServico.execute({ companyUuid: A, uuid: servico.uuid, nome: "Vazamento na pia" });
    await alterarGrupo.execute({ companyUuid: A, uuid: grupo.uuid, ordem: 3 });
    const [g] = (await publica.execute(A))[0].grupos;
    expect(g.icone).toBe("plumbing");
    expect(g.servicos.map((s) => [s.nome, s.icone])).toEqual([
      ["Torneira", null],
      ["Vazamento na pia", "water_drop"],
    ]);
    await alterarServico.execute({ companyUuid: A, uuid: servico.uuid, icone: "" });
    await alterarGrupo.execute({ companyUuid: A, uuid: grupo.uuid, icone: null });
    const [depois] = (await painel.execute(A))[0].grupos;
    expect([depois.icone, depois.servicos.map((s) => s.icone)]).toEqual([null, [null, null]]);
    const msg = { status: 400, message: "Ícone deve ter no máximo 60 caracteres" };
    expect(await erro(() => alterarGrupo.execute({ companyUuid: A, uuid: grupo.uuid, icone: "x".repeat(61) }))).toEqual(msg);
    expect(await erro(() => incluirServico.execute({ companyUuid: A, grupoUuid: grupo.uuid, nome: "X", icone: 5 }))).toEqual(msg);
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

  test("serviço: parâmetros de trajeto e mídia ao incluir, alterar (parcial) e na árvore pública", async () => {
    const { grupoUuid } = await criarArvore(A, { servicos: 0 });
    const mudanca = await incluirServico.execute({ companyUuid: A, grupoUuid, nome: "Mudança", pedeTrajeto: true });
    expect(mudanca).toMatchObject({ pedeTrajeto: true, aceitaMidia: true });
    const passageiro = (await incluirServico.execute({ companyUuid: A, grupoUuid, nome: "Passageiro", pedeTrajeto: true, aceitaMidia: false })).uuid;
    for (const corpo of [{ pedeTrajeto: "sim" }, { aceitaMidia: 1 }]) {
      expect(await erro(() => incluirServico.execute({ companyUuid: A, grupoUuid, nome: "X", ...corpo }))).toEqual({
        status: 400,
        message: expect.stringMatching(/deve ser verdadeiro ou falso/),
      });
      expect(await erro(() => alterarServico.execute({ companyUuid: A, uuid: passageiro, ...corpo }))).toMatchObject({ status: 400 });
    }
    // Alterar só o nome mantém os parâmetros; alterar um parâmetro mantém o outro.
    await alterarServico.execute({ companyUuid: A, uuid: passageiro, nome: "Transporte de passageiro" });
    await alterarServico.execute({ companyUuid: A, uuid: mudanca.uuid, aceitaMidia: false });
    const linhas = await dataSource.query(`SELECT nome, pede_trajeto, aceita_midia FROM servico_servicos WHERE grupo_uuid = $1 ORDER BY nome`, [
      grupoUuid,
    ]);
    expect(linhas).toEqual([
      { nome: "Mudança", pede_trajeto: true, aceita_midia: false },
      { nome: "Transporte de passageiro", pede_trajeto: true, aceita_midia: false },
    ]);
    const servicos = (await publica.execute(A)).flatMap((c) => c.grupos.flatMap((g) => g.servicos));
    expect(servicos).toContainEqual({
      uuid: passageiro,
      nome: "Transporte de passageiro",
      icone: null,
      ...SERVICO_PUBLICO,
      pedeTrajeto: true,
      aceitaMidia: false,
    });
    expect(await repo.servicoVisivel(A, passageiro)).toMatchObject({ pedeTrajeto: true, aceitaMidia: false });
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
    test("inclui com imagem e mostrarNoInicio; painel traz URL assinada e a pública o endereço fixo", async () => {
      const casa = await categoria("Casa");
      const imgGrupo = await imagem("grupo");
      const imgServico = await imagem("servico");
      const g = await incluirGrupo.execute({
        companyUuid: A,
        categoriaUuid: casa,
        nome: "Limpeza",
        imagemArquivoUuid: imgGrupo.toUpperCase(),
        mostrarNoInicio: true,
      });
      expect(g).toMatchObject({ imagemArquivoUuid: imgGrupo, mostrarNoInicio: true });
      const s = await incluirServico.execute({ companyUuid: A, grupoUuid: g.uuid, nome: "Faxina", imagemArquivoUuid: imgServico });
      const fora = await incluirServico.execute({ companyUuid: A, grupoUuid: g.uuid, nome: "Passar roupa", mostrarNoInicio: false });

      const [{ grupos }] = await painel.execute(A);
      expect(grupos[0]).toMatchObject({
        imagemArquivoUuid: imgGrupo,
        imagemUrl: `https://get/servicos/${A}/grupo/${imgGrupo}.png`,
        mostrarNoInicio: true,
      });
      expect(grupos[0].servicos.find((x) => x.uuid === s.uuid)).toMatchObject({
        imagemArquivoUuid: imgServico,
        imagemUrl: `https://get/servicos/${A}/servico/${imgServico}.png`,
        mostrarNoInicio: true,
      });
      const [publicaCasa] = await publica.execute(A);
      expect(publicaCasa.grupos[0]).toMatchObject({ uuid: g.uuid, imagemUrl: `/servicos/imagens/${imgGrupo}`, mostrarNoInicio: true });
      expect(publicaCasa.grupos[0].servicos.map((x) => [x.uuid, x.imagemUrl, x.mostrarNoInicio])).toEqual([
        [s.uuid, `/servicos/imagens/${imgServico}`, true],
        [fora.uuid, null, false],
      ]);
    });

    test("alterar sem os campos mantém; null remove a imagem; mostrarNoInicio liga e desliga", async () => {
      const casa = await categoria("Casa");
      const img = await imagem("grupo");
      const uuid = await grupo(casa, "Limpeza");
      await alterarGrupo.execute({ companyUuid: A, uuid, imagemArquivoUuid: img, mostrarNoInicio: true });
      await alterarGrupo.execute({ companyUuid: A, uuid, nome: "Limpeza 2" });
      expect((await painel.execute(A))[0].grupos[0]).toMatchObject({ nome: "Limpeza 2", imagemArquivoUuid: img, mostrarNoInicio: true });
      await alterarGrupo.execute({ companyUuid: A, uuid, imagemArquivoUuid: null, mostrarNoInicio: false });
      expect((await painel.execute(A))[0].grupos[0]).toMatchObject({ imagemArquivoUuid: null, imagemUrl: null, mostrarNoInicio: false });

      const { servicosUuids } = await criarArvore(A, { servicos: 1 });
      const imgS = await imagem("servico");
      await alterarServico.execute({ companyUuid: A, uuid: servicosUuids[0], imagemArquivoUuid: imgS, mostrarNoInicio: false });
      await alterarServico.execute({ companyUuid: A, uuid: servicosUuids[0], ordem: 4 });
      const [linha] = await dataSource.query(`SELECT imagem_arquivo_uuid, mostrar_no_inicio, ordem FROM servico_servicos WHERE uuid = $1`, [
        servicosUuids[0],
      ]);
      expect(linha).toEqual({ imagem_arquivo_uuid: imgS, mostrar_no_inicio: false, ordem: 4 });
    });

    test("imagem precisa ser do tipo certo, confirmada e da empresa; mostrarNoInicio precisa ser booleano", async () => {
      const casa = await categoria("Casa");
      const uuid = await grupo(casa, "Limpeza");
      const { servicosUuids } = await criarArvore(A, { servicos: 1 });
      const invalidas = [
        await imagem("categoria"),
        await imagem("servico"),
        await imagem("grupo", { confirmado: false }),
        await imagem("grupo", { company: B }),
        randomUUID(),
        "x",
        7,
      ];
      const msg = { status: 400, message: "Imagem inválida" };
      for (const imagemArquivoUuid of invalidas) {
        expect(await erro(() => alterarGrupo.execute({ companyUuid: A, uuid, imagemArquivoUuid }))).toEqual(msg);
        expect(
          await erro(() => incluirGrupo.execute({ companyUuid: A, categoriaUuid: casa, nome: `G ${String(imagemArquivoUuid)}`, imagemArquivoUuid })),
        ).toEqual(msg);
      }
      const doGrupo = await imagem("grupo");
      expect(await erro(() => alterarServico.execute({ companyUuid: A, uuid: servicosUuids[0], imagemArquivoUuid: doGrupo }))).toEqual(msg);
      expect(await erro(() => alterarGrupo.execute({ companyUuid: A, uuid, mostrarNoInicio: "sim" }))).toEqual({
        status: 400,
        message: "Campo mostrarNoInicio deve ser verdadeiro ou falso",
      });
    });

    test("envio da imagem grava arquivo `grupo`/`servico` confirmado; recusa formato inválido", async () => {
      const upload = jest.fn(() => Promise.resolve());
      const enviarImagem = new ItemImagemUsecase(new ArquivosService(new ArquivosRepository(hub), { ...storage, upload } as any));
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      for (const tipo of ["grupo", "servico"] as const) {
        const { uuid } = await enviarImagem.enviar(A, tipo, png);
        const [linha] = await dataSource.query(`SELECT dono_tipo, confirmado, path FROM servico_arquivos WHERE uuid = $1`, [uuid]);
        expect(linha).toEqual({ dono_tipo: tipo, confirmado: true, path: `servicos/${A}/${tipo}/${uuid}.png` });
      }
      expect(await erro(() => enviarImagem.enviar(A, "grupo", Buffer.from("texto")))).toEqual({
        status: 400,
        message: "Envie a imagem em JPG, PNG ou WebP",
      });
    });

    test("endereço fixo serve imagem em uso por grupo ou serviço; solta ou de item excluído não", async () => {
      const download = jest.fn(() => Promise.resolve("conteudo" as any));
      const imagens = new ImagemPublicaUsecase(hub, { download } as any);
      const casa = await categoria("Casa");
      const imgGrupo = await imagem("grupo");
      const imgServico = await imagem("servico");
      const solta = await imagem("grupo");
      const g = await incluirGrupo.execute({ companyUuid: A, categoriaUuid: casa, nome: "Limpeza", imagemArquivoUuid: imgGrupo });
      const s = await incluirServico.execute({ companyUuid: A, grupoUuid: g.uuid, nome: "Faxina", imagemArquivoUuid: imgServico });
      expect(await imagens.abrir(imgGrupo)).toEqual({ mime: "image/png", conteudo: "conteudo" });
      expect(await imagens.abrir(imgServico)).toEqual({ mime: "image/png", conteudo: "conteudo" });
      expect(await imagens.abrir(solta)).toBeNull();
      await deletarServico.execute({ companyUuid: A, uuid: s.uuid });
      expect(await imagens.abrir(imgServico)).toBeNull();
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
      expect(await repo.servicoVisivel(A, t.vazamento)).toEqual({ nome: "Vazamento", categoriaUuid: t.casa, pedeTrajeto: false, aceitaMidia: true });
      for (const uuid of [t.desligado, t.noOculto, t.daInativa, randomUUID()]) expect(await repo.servicoVisivel(A, uuid)).toBeNull();
      expect(await repo.servicoVisivel(B, t.vazamento)).toBeNull();
      expect(await repo.contarVisiveis(A, [t.vazamento, t.vazamento, t.tomada, t.desligado, t.noOculto, t.daInativa])).toBe(2);
      expect(await repo.contarVisiveis(B, [t.vazamento])).toBe(0);
      expect(await repo.contarVisiveis(A, [])).toBe(0);
    });
  });
});
