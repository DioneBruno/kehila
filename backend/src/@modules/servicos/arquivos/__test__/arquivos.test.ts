import dataSource from "src/@infra/database/datasource";
import { criarServicosNasCategorias } from "../../__test__/arvore.fixture";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ArquivosRepository } from "../arquivos.repository";
import { ArquivosService } from "../arquivos.service";

const A = "b0d70000-0000-4000-8000-000000000901";
const B = "b0d70000-0000-4000-8000-000000000902";
const U_CLIENTE = "b0d70000-0000-4000-8000-0000000009a1";
const U_PREST_OK = "b0d70000-0000-4000-8000-0000000009a2";
const U_PREST_SEM = "b0d70000-0000-4000-8000-0000000009a3";
const U_OUTRA = "b0d70000-0000-4000-8000-0000000009a4";
const P_CLIENTE = "b0d70000-0000-4000-8000-0000000009b1";
const P_OK = "b0d70000-0000-4000-8000-0000000009b2";
const P_SEM = "b0d70000-0000-4000-8000-0000000009b3";
const P_OUTRA = "b0d70000-0000-4000-8000-0000000009b4";
const PRESTADOR_OK = "b0d70000-0000-4000-8000-0000000009c2";
const PRESTADOR_SEM = "b0d70000-0000-4000-8000-0000000009c3";
const CATEGORIA = "b0d70000-0000-4000-8000-0000000009d1";
const PEDIDO = "b0d70000-0000-4000-8000-0000000009e1";
const CONVERSA = "b0d70000-0000-4000-8000-0000000009f1";
const AVISO_SEM = "b0d70000-0000-4000-8000-0000000009f3";

const ctx = (companyUuid: string, pessoaUuid: string | null, interno = false) => ({ companyUuid, pessoaUuid, interno });
const MB = 1024 * 1024;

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
  await dataSource.query(`DELETE FROM servico_mensagens WHERE company_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_arquivos WHERE company_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_conversas WHERE company_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_avisos WHERE company_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_pedidos WHERE company_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_prestadores WHERE company_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_servicos WHERE company_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_grupos WHERE company_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_categorias WHERE company_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_pessoas WHERE company_uuid = ANY($1)`, [ids]);
}

describe("arquivos (mídia): limites e acesso", () => {
  const storage = {
    generatePresignerUrl: jest.fn(async (path: string) => `get:${path}`),
    generatePresignerPutUrl: jest.fn(async (path: string, mime: string) => `put:${path}:${mime}`),
    headObject: jest.fn(async (_path: string): Promise<{ tamanhoBytes: number } | null> => ({ tamanhoBytes: 1000 })),
    remover: jest.fn(async (_path: string) => undefined),
    upload: jest.fn(),
    download: jest.fn(),
  };
  const repo = new ArquivosRepository(new ConnectionHub({ database: dataSource }));
  const service = new ArquivosService(repo, storage);

  const pedidoFoto = (extra: object = {}) => ({ donoTipo: "pedido" as const, midia: "foto" as const, mime: "image/jpeg", tamanhoBytes: 1000, ...extra });

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [A, "test-serv-arq-a"],
      [B, "test-serv-arq-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Arquivos', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await limpar();
    for (const [u, tel] of [
      [U_CLIENTE, "99977007001"],
      [U_PREST_OK, "99977007002"],
      [U_PREST_SEM, "99977007003"],
      [U_OUTRA, "99977007004"],
    ]) {
      await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, 'Teste Servicos Arquivos', $2) ON CONFLICT DO NOTHING`, [u, tel]);
    }
  });

  beforeEach(async () => {
    await limpar();
    jest.clearAllMocks();
    storage.headObject.mockImplementation(async () => ({ tamanhoBytes: 1000 }));
    for (const [p, u, tel, company] of [
      [P_CLIENTE, U_CLIENTE, "99977007001", A],
      [P_OK, U_PREST_OK, "99977007002", A],
      [P_SEM, U_PREST_SEM, "99977007003", A],
      [P_OUTRA, U_OUTRA, "99977007004", B],
    ]) {
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Pessoa Arq', $4)`, [p, company, u, tel]);
    }
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome) VALUES ($1, $2, 'Cat Arq')`, [CATEGORIA, A]);
    const servicos = await criarServicosNasCategorias([CATEGORIA]);
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado'), ($4, $2, $5, 'aprovado')`, [
      PRESTADOR_OK,
      A,
      P_OK,
      PRESTADOR_SEM,
      P_SEM,
    ]);
    await dataSource.query(`INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo) VALUES ($1, $2, $3, $4, $5, 'Pedido Arq')`, [
      PEDIDO,
      A,
      P_CLIENTE,
      CATEGORIA,
      servicos[CATEGORIA],
    ]);
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [[U_CLIENTE, U_PREST_OK, U_PREST_SEM, U_OUTRA]]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  async function arquivoConfirmado(donoUuid: string | null = PEDIDO) {
    const { uuid } = await service.solicitar(ctx(A, P_CLIENTE), pedidoFoto({ donoUuid }));
    await service.confirmar(ctx(A, P_CLIENTE), uuid);
    return uuid;
  }

  describe("solicitar", () => {
    test("cria registro não confirmado e devolve PUT pré-assinado com chave por empresa/dono/uuid.ext", async () => {
      const saida = await service.solicitar(ctx(A, P_CLIENTE), pedidoFoto({ mime: "image/heic" }));
      expect(saida.uploadUrl).toBe(`put:servicos/${A}/pedido/${saida.uuid}.heic:image/heic`);
      expect(storage.generatePresignerPutUrl).toHaveBeenCalledWith(`servicos/${A}/pedido/${saida.uuid}.heic`, "image/heic", 900);
      const [linha] = await dataSource.query(`SELECT confirmado, dono_uuid, enviado_por_pessoa_uuid, mime FROM servico_arquivos WHERE uuid = $1`, [saida.uuid]);
      expect(linha).toEqual({ confirmado: false, dono_uuid: null, enviado_por_pessoa_uuid: P_CLIENTE, mime: "image/heic" });
    });

    test("foto de 11 MB → 400", async () => {
      const e = await erro(() => service.solicitar(ctx(A, P_CLIENTE), pedidoFoto({ tamanhoBytes: 11 * MB })));
      expect(e).toEqual({ status: 400, message: "Arquivo maior que o permitido (máx. 10 MB)" });
    });

    test("vídeo de 61 s → 400; de 60 s passa", async () => {
      const video = { donoTipo: "pedido" as const, midia: "video" as const, mime: "video/mp4", tamanhoBytes: 5 * MB };
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), { ...video, duracaoSegundos: 61 }))).toEqual({ status: 400, message: "Vídeo maior que 60 segundos" });
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), { ...video, duracaoSegundos: 60 }))).toBeNull();
    });

    test("formato não aceito → 400", async () => {
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), pedidoFoto({ mime: "image/gif" })))).toEqual({ status: 400, message: "Formato não aceito" });
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), pedidoFoto({ midia: "video", mime: "image/jpeg" })))).toEqual({ status: 400, message: "Formato não aceito" });
    });

    test("11ª foto do pedido → 400 (pendentes sem pedido contam; pendente de mais de 24 h não)", async () => {
      for (let i = 0; i < 10; i++) await service.solicitar(ctx(A, P_CLIENTE), pedidoFoto());
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), pedidoFoto()))).toEqual({ status: 400, message: "Limite de 10 fotos por pedido" });
      // Outra pessoa tem a própria cota.
      expect(await erro(() => service.solicitar(ctx(A, P_OK), pedidoFoto()))).toBeNull();
      // Pendente antigo (> 24 h) não conta mais.
      await dataSource.query(
        `UPDATE servico_arquivos SET created_at = now() - interval '25 hours' WHERE uuid = (SELECT uuid FROM servico_arquivos WHERE company_uuid = $1 AND enviado_por_pessoa_uuid = $2 LIMIT 1)`,
        [A, P_CLIENTE],
      );
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), pedidoFoto()))).toBeNull();
    });

    test("cota do pedido: pendente não confirmado só conta nos primeiros 15 min; confirmado conta", async () => {
      for (let i = 0; i < 10; i++) await service.solicitar(ctx(A, P_CLIENTE), pedidoFoto());
      expect((await erro(() => service.solicitar(ctx(A, P_CLIENTE), pedidoFoto())))?.status).toBe(400);
      // Uploads abandonados há 16 min (nunca confirmados) liberam a cota...
      await dataSource.query(`UPDATE servico_arquivos SET created_at = now() - interval '16 minutes' WHERE company_uuid = $1 AND enviado_por_pessoa_uuid = $2`, [A, P_CLIENTE]);
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), pedidoFoto()))).toBeNull();
      // ...mas os confirmados (ainda sem pedido) continuam contando.
      await dataSource.query(`UPDATE servico_arquivos SET confirmado = true, created_at = now() - interval '16 minutes' WHERE company_uuid = $1 AND enviado_por_pessoa_uuid = $2`, [A, P_CLIENTE]);
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), pedidoFoto()))).toEqual({ status: 400, message: "Limite de 10 fotos por pedido" });
    });

    test("limites de vídeos (2) e áudios (3) por pedido", async () => {
      const video = { donoTipo: "pedido" as const, midia: "video" as const, mime: "video/webm", tamanhoBytes: MB, duracaoSegundos: 10 };
      await service.solicitar(ctx(A, P_CLIENTE), video);
      await service.solicitar(ctx(A, P_CLIENTE), video);
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), video))).toEqual({ status: 400, message: "Limite de 2 vídeos por pedido" });
      const audio = { donoTipo: "pedido" as const, midia: "audio" as const, mime: "audio/webm", tamanhoBytes: MB, duracaoSegundos: 30 };
      for (let i = 0; i < 3; i++) await service.solicitar(ctx(A, P_CLIENTE), audio);
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), audio))).toEqual({ status: 400, message: "Limite de 3 áudios por pedido" });
    });

    test("pedido existente: conta os já associados; só o cliente do pedido pode anexar", async () => {
      for (let i = 0; i < 10; i++) await arquivoConfirmado();
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), pedidoFoto({ donoUuid: PEDIDO })))).toEqual({ status: 400, message: "Limite de 10 fotos por pedido" });
      expect(await erro(() => service.solicitar(ctx(A, P_OK), pedidoFoto({ donoUuid: PEDIDO })))).toEqual({ status: 404, message: "Pedido não encontrado" });
    });

    test("portfólio: só prestador, só foto, até 20", async () => {
      const portfolio = { donoTipo: "portfolio" as const, midia: "foto" as const, mime: "image/png", tamanhoBytes: 1000 };
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), portfolio))).toEqual({ status: 403, message: "Apenas prestadores têm portfólio" });
      expect(await erro(() => service.solicitar(ctx(A, P_OK), { ...portfolio, midia: "video", mime: "video/mp4", duracaoSegundos: 5 }))).toEqual({
        status: 400,
        message: "O portfólio aceita apenas fotos",
      });
      for (let i = 0; i < 20; i++) await service.solicitar(ctx(A, P_OK), portfolio);
      expect(await erro(() => service.solicitar(ctx(A, P_OK), portfolio))).toEqual({ status: 400, message: "Limite de 20 fotos no portfólio" });
      const [linha] = await dataSource.query(`SELECT dono_uuid FROM servico_arquivos WHERE company_uuid = $1 AND dono_tipo = 'portfolio' LIMIT 1`, [A]);
      expect(linha.dono_uuid).toBe(PRESTADOR_OK);
    });

    test("icone_app e categoria não usam URL assinada (vão pelo servidor): 400 em qualquer rota", async () => {
      for (const donoTipo of ["icone_app", "categoria"] as const) {
        const entrada = { donoTipo, midia: "foto" as const, mime: "image/png", tamanhoBytes: 1000 };
        for (const c of [ctx(A, P_CLIENTE), ctx(A, null, true)]) {
          expect(await erro(() => service.solicitar(c, entrada))).toEqual({ status: 400, message: "Tipo de arquivo inválido" });
        }
      }
    });

    test("foto_pessoa: só foto; dono é a própria pessoa; confirmar a nova não apaga a anterior", async () => {
      const foto = { donoTipo: "foto_pessoa" as const, midia: "foto" as const, mime: "image/jpeg", tamanhoBytes: 1000 };
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), { ...foto, midia: "audio", mime: "audio/webm" }))).toEqual({ status: 400, message: "A foto de perfil aceita apenas imagem" });
      const primeira = await service.solicitar(ctx(A, P_CLIENTE), { ...foto, donoUuid: PEDIDO });
      await service.confirmar(ctx(A, P_CLIENTE), primeira.uuid);
      const [linha] = await dataSource.query(`SELECT dono_uuid FROM servico_arquivos WHERE uuid = $1`, [primeira.uuid]);
      expect(linha.dono_uuid).toBe(P_CLIENTE);
      const segunda = await service.solicitar(ctx(A, P_CLIENTE), foto);
      await service.confirmar(ctx(A, P_CLIENTE), segunda.uuid);
      const ativos = await dataSource.query(`SELECT uuid FROM servico_arquivos WHERE company_uuid = $1 AND dono_tipo = 'foto_pessoa' AND deleted_at IS NULL`, [A]);
      expect(ativos.map((l: any) => l.uuid).sort()).toEqual([primeira.uuid, segunda.uuid].sort());
      expect(storage.remover).not.toHaveBeenCalled();
      expect(await service.urlLeitura(ctx(A, P_CLIENTE), primeira.uuid)).toEqual({ url: expect.stringContaining(primeira.uuid) });
    });

    test("mensagem: só foto/áudio e só participantes da conversa", async () => {
      await dataSource.query(`INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid) VALUES ($1, $2, $3, $4)`, [CONVERSA, A, PEDIDO, PRESTADOR_OK]);
      const msg = { donoTipo: "mensagem" as const, donoUuid: CONVERSA, midia: "audio" as const, mime: "audio/ogg", tamanhoBytes: 1000, duracaoSegundos: 20 };
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), msg))).toBeNull();
      expect(await erro(() => service.solicitar(ctx(A, P_OK), { ...msg, midia: "foto", mime: "image/webp" }))).toBeNull();
      expect(await erro(() => service.solicitar(ctx(A, P_OK), { ...msg, midia: "video", mime: "video/mp4" }))).toEqual({
        status: 400,
        message: "A mensagem aceita apenas foto ou áudio",
      });
      expect(await erro(() => service.solicitar(ctx(A, P_SEM), msg))).toEqual({ status: 404, message: "Conversa não encontrada" });
      expect(await erro(() => service.solicitar(ctx(A, P_CLIENTE), { ...msg, donoUuid: undefined }))).toEqual({ status: 404, message: "Conversa não encontrada" });
    });
  });

  describe("confirmar", () => {
    test("marca confirmado e grava o tamanho real", async () => {
      const { uuid } = await service.solicitar(ctx(A, P_CLIENTE), pedidoFoto({ tamanhoBytes: 2000 }));
      storage.headObject.mockResolvedValueOnce({ tamanhoBytes: 1500 });
      await service.confirmar(ctx(A, P_CLIENTE), uuid);
      const [linha] = await dataSource.query(`SELECT confirmado, tamanho_bytes FROM servico_arquivos WHERE uuid = $1`, [uuid]);
      expect(linha.confirmado).toBe(true);
      expect(Number(linha.tamanho_bytes)).toBe(1500);
    });

    test("objeto maior que o declarado → 400, removido do storage e do banco", async () => {
      const { uuid } = await service.solicitar(ctx(A, P_CLIENTE), pedidoFoto({ tamanhoBytes: 1000 }));
      storage.headObject.mockResolvedValueOnce({ tamanhoBytes: 5000 });
      const e = await erro(() => service.confirmar(ctx(A, P_CLIENTE), uuid));
      expect(e).toEqual({ status: 400, message: "Arquivo maior que o permitido (máx. 10 MB)" });
      expect(storage.remover).toHaveBeenCalledWith(`servicos/${A}/pedido/${uuid}.jpg`);
      const [linha] = await dataSource.query(`SELECT deleted_at, confirmado FROM servico_arquivos WHERE uuid = $1`, [uuid]);
      expect(linha.deleted_at).not.toBeNull();
      expect(linha.confirmado).toBe(false);
    });

    test("objeto inexistente → 400; outra pessoa ou outra empresa → 404", async () => {
      const { uuid } = await service.solicitar(ctx(A, P_CLIENTE), pedidoFoto());
      storage.headObject.mockResolvedValueOnce(null);
      expect(await erro(() => service.confirmar(ctx(A, P_CLIENTE), uuid))).toEqual({ status: 400, message: "Arquivo ainda não enviado" });
      expect((await erro(() => service.confirmar(ctx(A, P_OK), uuid)))?.status).toBe(404);
      expect((await erro(() => service.confirmar(ctx(B, P_OUTRA), uuid)))?.status).toBe(404);
    });
  });

  describe("url de leitura", () => {
    test("cliente do pedido vê; foto sem pedido associado só o autor", async () => {
      const uuid = await arquivoConfirmado();
      const { url } = await service.urlLeitura(ctx(A, P_CLIENTE), uuid);
      expect(url).toMatch(/^get:servicos\//);
      expect(storage.generatePresignerUrl).toHaveBeenCalledWith(expect.any(String), 600);
      const solta = await arquivoConfirmado(null);
      expect(await erro(() => service.urlLeitura(ctx(A, P_CLIENTE), solta))).toBeNull();
      expect((await erro(() => service.urlLeitura(ctx(A, P_OK), solta)))?.status).toBe(404);
    });

    test("prestador sem aviso liberado → 404; aviso futuro → 404; aviso liberado → url; com conversa → url", async () => {
      const uuid = await arquivoConfirmado();
      expect(await erro(() => service.urlLeitura(ctx(A, P_OK), uuid))).toEqual({ status: 404, message: "Arquivo não encontrado" });
      await dataSource.query(`INSERT INTO servico_avisos (uuid, company_uuid, pedido_uuid, prestador_uuid, liberar_em) VALUES ($1, $2, $3, $4, now() + interval '1 hour')`, [
        AVISO_SEM,
        A,
        PEDIDO,
        PRESTADOR_OK,
      ]);
      expect((await erro(() => service.urlLeitura(ctx(A, P_OK), uuid)))?.status).toBe(404);
      await dataSource.query(`UPDATE servico_avisos SET liberar_em = now() - interval '1 minute' WHERE uuid = $1`, [AVISO_SEM]);
      expect((await service.urlLeitura(ctx(A, P_OK), uuid)).url).toMatch(/^get:/);

      // Prestador sem aviso, mas com conversa.
      expect((await erro(() => service.urlLeitura(ctx(A, P_SEM), uuid)))?.status).toBe(404);
      await dataSource.query(`INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid) VALUES ($1, $2, $3, $4)`, [CONVERSA, A, PEDIDO, PRESTADOR_SEM]);
      expect((await service.urlLeitura(ctx(A, P_SEM), uuid)).url).toMatch(/^get:/);
    });

    test("prestador suspenso: aviso liberado não dá acesso (404); conversa em andamento continua dando", async () => {
      const uuid = await arquivoConfirmado();
      await dataSource.query(`UPDATE servico_prestadores SET status = 'suspenso' WHERE uuid = $1`, [PRESTADOR_OK]);
      await dataSource.query(`INSERT INTO servico_avisos (uuid, company_uuid, pedido_uuid, prestador_uuid, liberar_em) VALUES ($1, $2, $3, $4, now() - interval '1 hour')`, [
        AVISO_SEM,
        A,
        PEDIDO,
        PRESTADOR_OK,
      ]);
      expect((await erro(() => service.urlLeitura(ctx(A, P_OK), uuid)))?.status).toBe(404);
      await dataSource.query(`INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid) VALUES ($1, $2, $3, $4)`, [CONVERSA, A, PEDIDO, PRESTADOR_OK]);
      expect((await service.urlLeitura(ctx(A, P_OK), uuid)).url).toMatch(/^get:/);
    });

    test("mensagem: só participantes; portfólio: qualquer pessoa da empresa; interno: sempre", async () => {
      await dataSource.query(`INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid) VALUES ($1, $2, $3, $4)`, [CONVERSA, A, PEDIDO, PRESTADOR_OK]);
      const msg = await service.solicitar(ctx(A, P_OK), { donoTipo: "mensagem", donoUuid: CONVERSA, midia: "foto", mime: "image/jpeg", tamanhoBytes: 1000 });
      await service.confirmar(ctx(A, P_OK), msg.uuid);
      expect(await erro(() => service.urlLeitura(ctx(A, P_CLIENTE), msg.uuid))).toBeNull();
      expect(await erro(() => service.urlLeitura(ctx(A, P_OK), msg.uuid))).toBeNull();
      expect((await erro(() => service.urlLeitura(ctx(A, P_SEM), msg.uuid)))?.status).toBe(404);
      expect(await erro(() => service.urlLeitura(ctx(A, null, true), msg.uuid))).toBeNull();

      const port = await service.solicitar(ctx(A, P_OK), { donoTipo: "portfolio", midia: "foto", mime: "image/jpeg", tamanhoBytes: 1000 });
      await service.confirmar(ctx(A, P_OK), port.uuid);
      expect(await erro(() => service.urlLeitura(ctx(A, P_CLIENTE), port.uuid))).toBeNull();
    });

    test("arquivo de outra empresa e arquivo não confirmado → 404", async () => {
      const uuid = await arquivoConfirmado();
      expect((await erro(() => service.urlLeitura(ctx(B, P_OUTRA), uuid)))?.status).toBe(404);
      expect((await erro(() => service.urlLeitura(ctx(B, null, true), uuid)))?.status).toBe(404);
      const pendente = await service.solicitar(ctx(A, P_CLIENTE), pedidoFoto());
      expect((await erro(() => service.urlLeitura(ctx(A, P_CLIENTE), pendente.uuid)))?.status).toBe(404);
    });
  });
});
