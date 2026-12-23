import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { criarServicosNasCategorias } from "../../__test__/arvore.fixture";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { CategoriasRepository } from "../categorias.repository";
import { ArquivosRepository } from "../../arquivos/arquivos.repository";
import { ArquivosService } from "../../arquivos/arquivos.service";
import { ConfigServicos } from "../../config/configServicos";
import { ConfigServicosRepository } from "../../config/config.repository";
import { ArvoreRepository } from "../../arvore/arvore.repository";
import { ArvorePublicaUsecase } from "../../arvore/arvore.usecases";
import { CategoriaImagemUsecase } from "../categoriaImagem.usecase";
import { AlterarCategoriaUsecase, DeletarCategoriaUsecase, IncluirCategoriaUsecase, ListarCategoriasUsecase } from "../categorias.usecases";

const A = "b0d70000-0000-4000-8000-0000000006a1";
const B = "b0d70000-0000-4000-8000-0000000006b1";

const TABELAS = [
  "servico_pedidos",
  "servico_prestador_servicos",
  "servico_prestadores",
  "servico_pessoas",
  "servico_config",
  "servico_planos",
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

async function pessoa(company: string, telefone: string) {
  const id = randomUUID();
  const user = randomUUID();
  await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Usuário Servicos Categorias') ON CONFLICT DO NOTHING`, [user]);
  await dataSource.query(
    `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Fulano', $4)`,
    [id, company, user, telefone],
  );
  return id;
}

describe("categorias (painel)", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const repo = new CategoriasRepository(hub);
  const storage: any = {
    generatePresignerPutUrl: jest.fn(async () => "https://put"),
    generatePresignerUrl: jest.fn(async (p: string) => `https://get/${p}`),
    headObject: jest.fn(async () => ({ tamanhoBytes: 1000 })),
    remover: jest.fn(async () => undefined),
    upload: jest.fn(async (p: string) => ({ path: p })),
  };
  const listar = new ListarCategoriasUsecase(repo, storage);
  const imagem = new CategoriaImagemUsecase(new ArquivosService(new ArquivosRepository(hub), storage));
  const config = new ConfigServicos(new ConfigServicosRepository(hub), storage, new ArvorePublicaUsecase(new ArvoreRepository(hub)));

  async function arquivo(company = A, confirmado = true, donoTipo = "categoria") {
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, midia, path, mime, confirmado) VALUES ($1, $2, $3, 'foto', $4, 'image/png', $5)`,
      [uuid, company, donoTipo, `servicos/${company}/${donoTipo}/${uuid}.png`, confirmado],
    );
    return uuid;
  }
  const incluir = new IncluirCategoriaUsecase(repo);
  const alterar = new AlterarCategoriaUsecase(repo);
  const deletar = new DeletarCategoriaUsecase(repo);

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [A, "test-serv-cat-a"],
      [B, "test-serv-cat-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Categorias', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = 'Usuário Servicos Categorias'`);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("inclui com padrões, apara o nome e lista inclusive inativas, ordenadas", async () => {
    const c = await incluir.execute({ companyUuid: A, nome: "  Eletricista  " });
    expect(c).toMatchObject({ nome: "Eletricista", icone: null, ordem: 0, ativa: true, mostrarNoInicio: true });
    await incluir.execute({ companyUuid: A, nome: "Pintor", icone: "format_paint", ordem: -1, ativa: false });
    const lista = await listar.execute(A);
    expect(lista.map((x) => [x.nome, x.ativa])).toEqual([
      ["Pintor", false],
      ["Eletricista", true],
    ]);
  });

  test("mostrar no início: padrão verdadeiro, alterar parcial mantém o resto, só aceita booleano", async () => {
    const c = await incluir.execute({ companyUuid: A, nome: "Diarista", ordem: 2 });
    const oculta = await incluir.execute({ companyUuid: A, nome: "Fora do início", mostrarNoInicio: false });
    expect(oculta.mostrarNoInicio).toBe(false);
    await alterar.execute({ companyUuid: A, uuid: c.uuid, mostrarNoInicio: false });
    expect((await listar.execute(A)).find((x) => x.uuid === c.uuid)).toMatchObject({
      nome: "Diarista",
      ordem: 2,
      ativa: true,
      mostrarNoInicio: false,
    });
    await alterar.execute({ companyUuid: A, uuid: c.uuid, nome: "Diarista 2" });
    expect((await listar.execute(A)).find((x) => x.uuid === c.uuid)?.mostrarNoInicio).toBe(false);
    expect((await erro(() => alterar.execute({ companyUuid: A, uuid: c.uuid, mostrarNoInicio: "sim" })))?.status).toBe(400);
    expect((await erro(() => incluir.execute({ companyUuid: A, nome: "X", mostrarNoInicio: 1 })))?.status).toBe(400);
  });

  test("valida o nome (1..80)", async () => {
    expect((await erro(() => incluir.execute({ companyUuid: A, nome: "   " })))?.status).toBe(400);
    expect((await erro(() => incluir.execute({ companyUuid: A, nome: "x".repeat(81) })))?.status).toBe(400);
    expect(await erro(() => incluir.execute({ companyUuid: A, nome: "x".repeat(80) }))).toBeNull();
  });

  test("nome duplicado na empresa, sem caixa, é 409; em outra empresa é permitido", async () => {
    await incluir.execute({ companyUuid: A, nome: "Encanador" });
    expect(await erro(() => incluir.execute({ companyUuid: A, nome: "ENCANADOR " }))).toEqual({
      status: 409,
      message: "Já existe uma categoria com este nome",
    });
    expect(await erro(() => incluir.execute({ companyUuid: B, nome: "Encanador" }))).toBeNull();
  });

  test("alterar parcial mantém o resto; renomear para nome existente é 409", async () => {
    const c = await incluir.execute({ companyUuid: A, nome: "Jardineiro", ordem: 3 });
    await incluir.execute({ companyUuid: A, nome: "Faxineira" });
    await alterar.execute({ companyUuid: A, uuid: c.uuid, ativa: false });
    expect((await listar.execute(A)).find((x) => x.uuid === c.uuid)).toMatchObject({ nome: "Jardineiro", ordem: 3, ativa: false });
    expect(await erro(() => alterar.execute({ companyUuid: A, uuid: c.uuid, nome: "faxineira" }))).toEqual({
      status: 409,
      message: "Já existe uma categoria com este nome",
    });
  });

  test("isolamento: categoria de outra empresa não é listada, alterada nem excluída (404)", async () => {
    const doB = await incluir.execute({ companyUuid: B, nome: "Só da B" });
    expect(await listar.execute(A)).toEqual([]);
    const esperado = { status: 404, message: "Categoria não encontrada" };
    expect(await erro(() => alterar.execute({ companyUuid: A, uuid: doB.uuid, nome: "Invadida" }))).toEqual(esperado);
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: doB.uuid }))).toEqual(esperado);
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: "nao-e-uuid" }))).toEqual(esperado);
    expect((await listar.execute(B))[0].nome).toBe("Só da B");
  });

  test("repositório: alterar categoria que sumiu entre a leitura e o UPDATE (outra empresa ou excluída) → 404", async () => {
    const doB = await incluir.execute({ companyUuid: B, nome: "Some" });
    const dados = { nome: "Outro", icone: null, ordem: 0, ativa: true, mostrarNoInicio: true, imagemArquivoUuid: null };
    expect(await erro(() => repo.alterar(A, doB.uuid, dados))).toEqual({ status: 404, message: "Categoria não encontrada" });
    await repo.deletar(B, doB.uuid);
    expect(await erro(() => repo.alterar(B, doB.uuid, dados))).toEqual({ status: 404, message: "Categoria não encontrada" });
  });

  test("exclui categoria sem uso (soft delete) e libera o nome", async () => {
    const c = await incluir.execute({ companyUuid: A, nome: "Chaveiro" });
    await deletar.execute({ companyUuid: A, uuid: c.uuid });
    expect(await listar.execute(A)).toEqual([]);
    expect(await erro(() => incluir.execute({ companyUuid: A, nome: "Chaveiro" }))).toBeNull();
  });

  test("não exclui categoria com grupo (409) nem com pedido (409)", async () => {
    const comGrupo = await incluir.execute({ companyUuid: A, nome: "Com grupo" });
    const comPedido = await incluir.execute({ companyUuid: A, nome: "Com pedido" });
    const servicos = await criarServicosNasCategorias([comGrupo.uuid]);
    const cliente = await pessoa(A, "65999990101");
    await dataSource.query(
      `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo) VALUES ($1, $2, $3, $4, $5, 'Faxina')`,
      [randomUUID(), A, cliente, comPedido.uuid, servicos[comGrupo.uuid]],
    );
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: comGrupo.uuid }))).toEqual({
      status: 409,
      message: "Categoria com grupos: exclua ou desative os grupos antes",
    });
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: comPedido.uuid }))).toEqual({
      status: 409,
      message: "Categoria em uso: desative em vez de excluir",
    });
    expect(await listar.execute(A)).toHaveLength(2);
  });
  describe("imagem da categoria", () => {
    test("envio pelo servidor: só JPG, PNG ou WebP (pelos bytes); vira arquivo `categoria` confirmado sem pessoa", async () => {
      const msg = { status: 400, message: "Envie a imagem em JPG, PNG ou WebP" };
      for (const buffer of [Buffer.from("GIF89a...."), Buffer.from("texto qualquer"), Buffer.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70])]) {
        expect(await erro(() => imagem.enviar(A, buffer))).toEqual(msg);
      }
      for (const buffer of [undefined, Buffer.alloc(0)]) {
        expect(await erro(() => imagem.enviar(A, buffer))).toEqual({ status: 400, message: "Envie uma imagem" });
      }
      const formatos: [Buffer, string, string][] = [
        [Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]), "image/jpeg", "jpg"],
        [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png", "png"],
        [Buffer.concat([Buffer.from("RIFF"), Buffer.from([1, 2, 3, 4]), Buffer.from("WEBPVP8 ")]), "image/webp", "webp"],
      ];
      for (const [buffer, mime, ext] of formatos) {
        storage.upload.mockClear();
        const { uuid } = await imagem.enviar(A, buffer);
        const [l] = await dataSource.query(
          `SELECT dono_tipo, enviado_por_pessoa_uuid, confirmado, mime, path, tamanho_bytes::int AS tamanho_bytes FROM servico_arquivos WHERE uuid = $1`,
          [uuid],
        );
        const path = `servicos/${A}/categoria/${uuid}.${ext}`;
        expect(l).toEqual({ dono_tipo: "categoria", enviado_por_pessoa_uuid: null, confirmado: true, mime, path, tamanho_bytes: buffer.length });
        expect(storage.upload).toHaveBeenCalledWith(path, buffer, mime);
        await incluir.execute({ companyUuid: A, nome: `Cat ${ext}`, imagemArquivoUuid: uuid });
      }
    });

    test("envio: acima do limite de foto é recusado sem gravar nada", async () => {
      const grande = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(10 * 1024 * 1024)]);
      storage.upload.mockClear();
      expect(await erro(() => imagem.enviar(A, grande))).toEqual({ status: 400, message: "Arquivo maior que o permitido (máx. 10 MB)" });
      expect(storage.upload).not.toHaveBeenCalled();
    });

    test("inclui com imagem e lista com imagemUrl; sem imagem a URL é null", async () => {
      const img = await arquivo();
      const com = await incluir.execute({ companyUuid: A, nome: "Com imagem", imagemArquivoUuid: img.toUpperCase() });
      expect(com.imagemArquivoUuid).toBe(img);
      await incluir.execute({ companyUuid: A, nome: "Sem imagem" });
      const lista = await listar.execute(A);
      expect(lista.find((c) => c.nome === "Com imagem")).toMatchObject({
        imagemArquivoUuid: img,
        imagemUrl: `https://get/servicos/${A}/categoria/${img}.png`,
      });
      expect(lista.find((c) => c.nome === "Sem imagem")).toMatchObject({ imagemArquivoUuid: null, imagemUrl: null });
    });

    test("imagem precisa ser arquivo confirmado, `categoria` e da empresa", async () => {
      const pendente = await arquivo(A, false);
      const foto = await arquivo(A, true, "foto_pessoa");
      const outra = await arquivo(B);
      const c = await incluir.execute({ companyUuid: A, nome: "Alvo" });
      for (const imagemArquivoUuid of [pendente, foto, outra, randomUUID(), "x", 7]) {
        const msg = { status: 400, message: "Imagem inválida" };
        expect(await erro(() => incluir.execute({ companyUuid: A, nome: `Nova ${String(imagemArquivoUuid)}`, imagemArquivoUuid }))).toEqual(msg);
        expect(await erro(() => alterar.execute({ companyUuid: A, uuid: c.uuid, imagemArquivoUuid }))).toEqual(msg);
      }
    });

    test("alterar sem o campo mantém a imagem; null ou vazio remove; outra imagem troca", async () => {
      const img = await arquivo();
      const outraImg = await arquivo();
      const c = await incluir.execute({ companyUuid: A, nome: "Troca", imagemArquivoUuid: img });
      await alterar.execute({ companyUuid: A, uuid: c.uuid, nome: "Troca 2" });
      expect((await listar.execute(A))[0]).toMatchObject({ nome: "Troca 2", imagemArquivoUuid: img });
      await alterar.execute({ companyUuid: A, uuid: c.uuid, imagemArquivoUuid: outraImg });
      expect((await listar.execute(A))[0].imagemArquivoUuid).toBe(outraImg);
      await alterar.execute({ companyUuid: A, uuid: c.uuid, imagemArquivoUuid: null });
      expect((await listar.execute(A))[0]).toMatchObject({ imagemArquivoUuid: null, imagemUrl: null });
      await alterar.execute({ companyUuid: A, uuid: c.uuid, imagemArquivoUuid: img });
      await alterar.execute({ companyUuid: A, uuid: c.uuid, imagemArquivoUuid: "" });
      expect((await listar.execute(A))[0].imagemArquivoUuid).toBeNull();
    });

    test("lista pública (app): árvore só com categorias ativas que têm serviço visível, com imagemUrl", async () => {
      const img = await arquivo();
      const publica = await incluir.execute({ companyUuid: A, nome: "Pública", icone: "plumbing", imagemArquivoUuid: img });
      const oculta = await incluir.execute({ companyUuid: A, nome: "Oculta", ativa: false, imagemArquivoUuid: img });
      const soIcone = await incluir.execute({ companyUuid: A, nome: "Só ícone", icone: "bolt", ordem: 1, mostrarNoInicio: false });
      await incluir.execute({ companyUuid: A, nome: "Sem serviço" });
      const servicos = await criarServicosNasCategorias([publica.uuid, oculta.uuid, soIcone.uuid]);
      const ramo = (categoriaUuid: string) => [
        {
          uuid: expect.any(String),
          nome: "Grupo",
          icone: null,
          imagemUrl: null,
          mostrarNoInicio: false,
          servicos: [
            { uuid: servicos[categoriaUuid], nome: "Servico", icone: null, imagemUrl: null, mostrarNoInicio: true, pedeTrajeto: false, aceitaMidia: true },
          ],
        },
      ];
      expect(await config.categoriasPublicas(A)).toEqual([
        {
          uuid: publica.uuid,
          nome: "Pública",
          icone: "plumbing",
          imagemUrl: `/servicos/imagens/${img}`,
          mostrarNoInicio: true,
          grupos: ramo(publica.uuid),
        },
        { uuid: soIcone.uuid, nome: "Só ícone", icone: "bolt", imagemUrl: null, mostrarNoInicio: false, grupos: ramo(soIcone.uuid) },
      ]);
    });
  });
});
