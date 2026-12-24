process.env.AUTH_JWT_SECRET = "segredo-de-teste";
jest.mock("src/@modules/notificacao/sms/enviarSmsRepository", () => ({ EnviarSmsRepository: class {} }));
import { randomUUID } from "crypto";
import { Test } from "@nestjs/testing";
import request from "supertest";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ConfigServicos } from "src/@modules/servicos/config/configServicos";
import { ConfigServicosRepository } from "src/@modules/servicos/config/config.repository";
import { ArvoreRepository } from "src/@modules/servicos/arvore/arvore.repository";
import { ArvorePublicaUsecase } from "src/@modules/servicos/arvore/arvore.usecases";
import { criarServicosNasCategorias } from "src/@modules/servicos/__test__/arvore.fixture";
import { LIMITES_MIDIA } from "src/@modules/servicos/shared/servicos.tipos";
import { GlobalErrorFilter } from "../../shared/globalErrorFilter";
import { PublicoController } from "../publico.controller";
import { ImagensPublicasController } from "../imagensPublicas.controller";
import { ImagemPublicaUsecase } from "src/@modules/servicos/categorias/imagemPublica.usecase";
import { Readable } from "stream";
import { CadastrarClienteEmailUsecase, CadastrarClienteUsecase } from "src/@modules/servicos/pessoas/pessoas.usecases";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { ApiJwt } from "src/@modules/shared/apiJwt";
import { GoogleRepository } from "src/@modules/servicos/google/google.repository";
import { EntrarComGoogleUsecase } from "src/@modules/servicos/google/google.usecases";
import { ContaGoogle } from "src/@modules/servicos/google/verificadorGoogle";
import { GenerateTokenAuthenticationRandomCodeRepository } from "src/@modules/auth/generateTokenAuthenticationRandomCode/generateTokenAuthenticationRandomCodeRepository";
import { TrustedDeviceUsecase } from "src/@modules/auth/trustedDevice/trustedDevice.usecase";
import { TrustedDeviceRepositoryPg } from "src/@modules/auth/trustedDevice/trustedDevice.repository";

const EMPRESA = "b0d70000-0000-4000-8000-0000000004a1";
const OUTRA = "b0d70000-0000-4000-8000-0000000004b1";
const ARQUIVO = "b0d70000-0000-4000-8000-0000000004c1";
const NOME = "Empresa Teste Servicos Publico";

const storage = {
  generatePresignerUrl: jest.fn(async (path: string, expira: number) => `url-fake:${path}:${expira}`),
  upload: jest.fn(),
  download: jest.fn(),
  generatePresignerPutUrl: jest.fn(),
  headObject: jest.fn(),
  remover: jest.fn(),
};

const CLIENT_ID = "123-teste.apps.googleusercontent.com";
const SUB_GOOGLE = "teste-publico-google-sub";
const EMAIL_GOOGLE = "teste-publico-google@teste.invalid";
const EMAIL_CADASTRO = "teste-publico-cadastro-email@teste.invalid";
const contasGoogle = new Map<string, ContaGoogle>();
const verificadorGoogle = {
  verificar: async (idToken: string, clientId: string) => {
    const conta = clientId === CLIENT_ID ? contasGoogle.get(idToken) : undefined;
    if (!conta) throw new Error("token inválido");
    return conta;
  },
};

let app: any;

async function limparGoogle() {
  const ids = (
    await dataSource.query(`SELECT uuid FROM auth_users WHERE email IN ($1, $3) OR uuid IN (SELECT user_uuid FROM auth_user_identidades WHERE sub = $2)`, [
      EMAIL_GOOGLE,
      SUB_GOOGLE,
      EMAIL_CADASTRO,
    ])
  ).map((l: any) => l.uuid);
  await dataSource.query(`DELETE FROM auth_user_identidades WHERE sub = $1`, [SUB_GOOGLE]);
  if (!ids.length) return;
  await dataSource.query(`DELETE FROM auth_trusted_devices WHERE user_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM servico_pessoas WHERE user_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM auth_users_companies WHERE user_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [ids]);
}

async function limpar() {
  for (const t of ["servico_config", "servico_servicos", "servico_grupos", "servico_categorias", "servico_arquivos"]) {
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid IN ($1, $2)`, [EMPRESA, OUTRA]);
  }
  await limparGoogle();
}

function http(companyUuid = EMPRESA) {
  return {
    get: (url: string, headers: Record<string, string> = {}) => request(app.getHttpServer()).get(url).set("x-teste-empresa", companyUuid).set(headers),
    post: (url: string, body: object, headers: Record<string, string> = {}) =>
      request(app.getHttpServer()).post(url).set("x-teste-empresa", companyUuid).set(headers).send(body),
  };
}

describe("PublicoController /servicos/publico", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [EMPRESA, "test-serv-publico-a"],
      [OUTRA, "test-serv-publico-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, $3, '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant, NOME],
      );
    }
    const hub = new ConnectionHub({ database: dataSource });
    const repository = new ConfigServicosRepository(hub);
    const configServicos = new ConfigServicos(repository, storage, new ArvorePublicaUsecase(new ArvoreRepository(hub)));
    const modulo = await Test.createTestingModule({
      controllers: [PublicoController, ImagensPublicasController],
      providers: [
        { provide: ConfigServicosRepository, useValue: repository },
        { provide: CadastrarClienteUsecase, useValue: {} },
        { provide: CadastrarClienteEmailUsecase, useValue: new CadastrarClienteEmailUsecase(new PessoasRepository(hub)) },
        { provide: ConfigServicos, useValue: configServicos },
        { provide: ImagemPublicaUsecase, useValue: new ImagemPublicaUsecase(hub, storage) },
        { provide: EntrarComGoogleUsecase, useValue: new EntrarComGoogleUsecase(new GoogleRepository(hub), verificadorGoogle, configServicos) },
        { provide: GenerateTokenAuthenticationRandomCodeRepository, useValue: new GenerateTokenAuthenticationRandomCodeRepository(hub) },
        { provide: TrustedDeviceUsecase, useValue: new TrustedDeviceUsecase(new TrustedDeviceRepositoryPg(hub)) },
      ],
    }).compile();
    app = modulo.createNestApplication();
    app.useGlobalFilters(new GlobalErrorFilter());
    // Simula o DominioMiddleware: a empresa vem do "domínio", nunca da query.
    app.use((req: any, _res: any, next: any) => {
      req.companyUuid = req.headers["x-teste-empresa"];
      next();
    });
    await app.init();
  });

  afterEach(async () => {
    await limpar();
    storage.generatePresignerUrl.mockClear();
  });

  afterAll(async () => {
    await app.close();
    await limpar();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [EMPRESA, OUTRA]);
    await dataSource.destroy();
  });

  test("manifest sem config usa o nome da empresa, cor padrão e ícones do app", async () => {
    const res = await http().get("/servicos/publico/manifest.webmanifest").expect(200);
    expect(res.headers["content-type"]).toContain("application/manifest+json");
    const manifest = JSON.parse(res.text);
    expect(manifest).toMatchObject({
      name: NOME,
      start_url: "/",
      display: "standalone",
      theme_color: "#1976d2",
      background_color: "#ffffff",
    });
    expect(manifest.icons.map((i: any) => i.src)).toEqual(["/icons/icon-192x192.png", "/icons/icon-512x512.png"]);
  });

  test("manifest com origin: ícones padrão, start_url e scope absolutos na origem do app; com platform, relativos", async () => {
    const res = await http().get("/servicos/publico/manifest.webmanifest", { origin: "https://app.teste.kehila.test" }).expect(200);
    const manifest = JSON.parse(res.text);
    expect(manifest.start_url).toBe("https://app.teste.kehila.test/");
    expect(manifest.scope).toBe("https://app.teste.kehila.test/");
    expect(manifest.icons.map((i: any) => i.src)).toEqual(["https://app.teste.kehila.test/icons/icon-192x192.png", "https://app.teste.kehila.test/icons/icon-512x512.png"]);

    const comPlatform = JSON.parse((await http().get("/servicos/publico/manifest.webmanifest", { origin: "https://outro.test", platform: "site" }).expect(200)).text);
    expect(comPlatform.start_url).toBe("/");
    expect(comPlatform.scope).toBeUndefined();
  });

  test("layout com config usa nome, cor e URL assinada do ícone da própria empresa", async () => {
    await dataSource.query(
      `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, midia, path) VALUES ($1, $2, 'icone_app', 'foto', 'servicos/icone.png')`,
      [ARQUIVO, EMPRESA],
    );
    await dataSource.query(
      `INSERT INTO servico_config (uuid, company_uuid, nome_app, cor_primaria, icone_arquivo_uuid) VALUES ($1, $2, 'Meu Trampo', '#ff0000', $3)`,
      ["b0d70000-0000-4000-8000-0000000004d1", EMPRESA, ARQUIVO],
    );
    const res = await http().get("/servicos/publico/layout").expect(200);
    expect(res.body).toEqual({
      nomeApp: "Meu Trampo",
      corPrimaria: "#ff0000",
      iconeUrl: "url-fake:servicos/icone.png:86400",
      googleClientId: null,
      googleMapsKey: null,
      limites: LIMITES_MIDIA,
    });
    const outra = await http(OUTRA).get("/servicos/publico/layout").expect(200);
    expect(outra.body).toMatchObject({ nomeApp: NOME, corPrimaria: "#1976d2", iconeUrl: null });
  });

  test("categorias: árvore só com as ativas da empresa, por ordem e nome", async () => {
    const linhas: [string, string, string, number, boolean, string][] = [
      ["b0d70000-0000-4000-8000-0000000004e1", EMPRESA, "Zeladoria", 1, true, "a"],
      ["b0d70000-0000-4000-8000-0000000004e2", EMPRESA, "Elétrica", 1, true, "b"],
      ["b0d70000-0000-4000-8000-0000000004e3", EMPRESA, "Antiga", 0, false, "c"],
      ["b0d70000-0000-4000-8000-0000000004e4", OUTRA, "De outra empresa", 0, true, "d"],
    ];
    for (const [uuid, company, nome, ordem, ativa] of linhas) {
      await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, ordem, ativa) VALUES ($1, $2, $3, $4, $5)`, [uuid, company, nome, ordem, ativa]);
    }
    const servicos = await criarServicosNasCategorias(linhas.map(([uuid]) => uuid));
    const res = await http().get("/servicos/publico/categorias").expect(200);
    expect(res.body.map((c: any) => c.nome)).toEqual(["Elétrica", "Zeladoria"]);
    expect(res.body[0]).toEqual({
      uuid: "b0d70000-0000-4000-8000-0000000004e2",
      nome: "Elétrica",
      icone: null,
      imagemUrl: null,
      mostrarNoInicio: true,
      grupos: [
        {
          uuid: expect.any(String),
          nome: "Grupo",
          icone: null,
          imagemUrl: null,
          mostrarNoInicio: false,
          servicos: [
            {
              uuid: servicos["b0d70000-0000-4000-8000-0000000004e2"],
              nome: "Servico",
              icone: null,
              imagemUrl: null,
              mostrarNoInicio: true,
              pedeTrajeto: false,
              aceitaMidia: true,
            },
          ],
        },
      ],
    });
  });

  test("categorias: resposta estável com ETag; com If-None-Match da versão atual volta 304 sem corpo", async () => {
    const cat = "b0d70000-0000-4000-8000-0000000004f1";
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome) VALUES ($1, $2, 'Com ETag')`, [cat, EMPRESA]);
    await criarServicosNasCategorias([cat]);
    const primeira = await http().get("/servicos/publico/categorias").expect(200);
    expect(primeira.headers["cache-control"]).toBe("no-cache");
    expect(primeira.headers["vary"]).toMatch(/Tenant/);
    const etag = primeira.headers["etag"];
    expect(etag).toBeTruthy();
    expect((await http().get("/servicos/publico/categorias").expect(200)).headers["etag"]).toBe(etag);
    const conferida = await http().get("/servicos/publico/categorias", { "If-None-Match": etag }).expect(304);
    expect(conferida.text).toBeFalsy();
    await dataSource.query(`UPDATE servico_categorias SET nome = 'Com ETag nova' WHERE uuid = $1`, [cat]);
    await http().get("/servicos/publico/categorias", { "If-None-Match": etag }).expect(200);
  });

  describe("imagem de categoria com endereço fixo (/servicos/imagens/:uuid)", () => {
    const IMG = "b0d70000-0000-4000-8000-0000000004c2";
    const SOLTA = "b0d70000-0000-4000-8000-0000000004c3";
    const CAT = "b0d70000-0000-4000-8000-0000000004c4";
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    // Sem o header da empresa: a tag <img> não manda tenant.
    const semEmpresa = (url: string) => request(app.getHttpServer()).get(url);

    beforeEach(async () => {
      for (const uuid of [IMG, SOLTA]) {
        await dataSource.query(
          `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, midia, path, mime, confirmado) VALUES ($1, $2, 'categoria', 'foto', $3, 'image/png', true)`,
          [uuid, EMPRESA, `servicos/${EMPRESA}/categoria/${uuid}.png`],
        );
      }
      await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, imagem_arquivo_uuid) VALUES ($1, $2, 'Com imagem', $3)`, [
        CAT,
        EMPRESA,
        IMG,
      ]);
      storage.download.mockImplementation(() => Promise.resolve(Readable.from([bytes])));
    });

    afterEach(() => storage.download.mockReset());

    test("serve os bytes com o tipo do arquivo e cache de um ano, sem empresa no request", async () => {
      const res = await semEmpresa(`/servicos/imagens/${IMG}`).buffer(true).expect(200);
      expect(res.headers["content-type"]).toMatch(/^image\/png/);
      expect(res.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
      expect(Buffer.compare(res.body, bytes)).toBe(0);
      expect(storage.download).toHaveBeenCalledWith(`servicos/${EMPRESA}/categoria/${IMG}.png`);
    });

    test("404: uuid inválido, arquivo que nenhuma categoria usa, categoria excluída ou objeto ausente no storage", async () => {
      await semEmpresa("/servicos/imagens/nao-e-uuid").expect(404);
      await semEmpresa(`/servicos/imagens/${SOLTA}`).expect(404);
      await semEmpresa(`/servicos/imagens/${randomUUID()}`).expect(404);
      storage.download.mockRejectedValueOnce(new Error("NoSuchKey"));
      await semEmpresa(`/servicos/imagens/${IMG}`).expect(404);
      await dataSource.query(`UPDATE servico_categorias SET deleted_at = now() WHERE uuid = $1`, [CAT]);
      await semEmpresa(`/servicos/imagens/${IMG}`).expect(404);
    });
  });

  test("cidades: busca por texto e UF", async () => {
    const res = await http().get("/servicos/publico/cidades?busca=cuiaba&uf=MT").expect(200);
    expect(res.body[0]).toEqual({ ibge: 5103403, nome: "Cuiabá", uf: "MT" });
  });

  test("ConfigServicosRepository.salvar faz upsert", async () => {
    const repository = new ConfigServicosRepository(new ConnectionHub({ database: dataSource }));
    await repository.salvar(EMPRESA, { nomeApp: "A", corPrimaria: "#112233", iconeArquivoUuid: null, googleClientId: null, googleMapsKey: null });
    await repository.salvar(EMPRESA, { nomeApp: "B", corPrimaria: null, iconeArquivoUuid: null, googleClientId: null, googleMapsKey: `AIza${"k".repeat(35)}` });
    expect(await repository.buscar(EMPRESA)).toEqual({ nomeApp: "B", corPrimaria: null, iconeArquivoUuid: null, googleClientId: null, googleMapsKey: `AIza${"k".repeat(35)}` });
    expect(await repository.buscar(OUTRA)).toBeNull();
  });

  describe("POST /servicos/publico/google", () => {
    const comClientId = () =>
      dataSource.query(`INSERT INTO servico_config (uuid, company_uuid, nome_app, google_client_id) VALUES ($1, $2, 'App', $3)`, [randomUUID(), EMPRESA, CLIENT_ID]);
    const credencial = () => {
      const credential = `cred-${randomUUID()}`;
      contasGoogle.set(credential, { sub: SUB_GOOGLE, email: EMAIL_GOOGLE, emailVerificado: true, nome: "Teste Publico Google" });
      return credential;
    };
    let envAntes: string | undefined;
    beforeEach(() => {
      envAntes = process.env.SERVICOS_GOOGLE_CLIENT_ID;
      delete process.env.SERVICOS_GOOGLE_CLIENT_ID;
    });
    afterEach(() => {
      if (envAntes === undefined) delete process.env.SERVICOS_GOOGLE_CLIENT_ID;
      else process.env.SERVICOS_GOOGLE_CLIENT_ID = envAntes;
      contasGoogle.clear();
    });

    test("sem Client ID (nem config nem .env) → 404", async () => {
      const res = await http().post("/servicos/publico/google", { credential: credencial() }).expect(404);
      expect(res.body.message).toBe("Login com Google não está disponível");
    });

    test("Client ID do .env vale quando a empresa não configurou", async () => {
      process.env.SERVICOS_GOOGLE_CLIENT_ID = CLIENT_ID;
      await http().post("/servicos/publico/google", { credential: credencial() }).expect(200);
    });

    test("token inválido → 401", async () => {
      await comClientId();
      const res = await http().post("/servicos/publico/google", { credential: "invalida" }).expect(401);
      expect(res.body.message).toBe("Não foi possível validar sua conta Google");
    });

    test("sem trustDevice devolve só o token do usuário na empresa", async () => {
      await comClientId();
      const res = await http().post("/servicos/publico/google", { credential: credencial() }).expect(200);
      expect(Object.keys(res.body)).toEqual(["token"]);
      const payload = ApiJwt.tokenDecoding(res.body.token);
      const [identidade] = await dataSource.query(`SELECT user_uuid FROM auth_user_identidades WHERE sub = $1`, [SUB_GOOGLE]);
      expect(payload.user.uuid).toBe(identidade.user_uuid);
      expect(payload.company.uuid).toBe(EMPRESA);
    });

    test("trustDevice: true devolve deviceToken (aparelho confiável gravado para o usuário)", async () => {
      await comClientId();
      const res = await http().post("/servicos/publico/google", { credential: credencial(), trustDevice: true }, { "user-agent": "teste-google" }).expect(200);
      expect(typeof res.body.token).toBe("string");
      expect(typeof res.body.deviceToken).toBe("string");
      const userUuid = ApiJwt.tokenDecoding(res.body.token).user.uuid;
      const aparelhos = await dataSource.query(`SELECT company_uuid, device_name FROM auth_trusted_devices WHERE user_uuid = $1`, [userUuid]);
      expect(aparelhos).toEqual([{ company_uuid: EMPRESA, device_name: "teste-google" }]);
    });
  });

  describe("POST /servicos/publico/cadastro-email", () => {
    test("cria a conta sem celular e já entra: token da empresa e, com trustDevice, deviceToken", async () => {
      const res = await http()
        .post("/servicos/publico/cadastro-email", { nome: "Cliente Email", email: EMAIL_CADASTRO, senha: "segredo123", trustDevice: true }, { "user-agent": "teste-email" })
        .expect(201);
      expect(typeof res.body.token).toBe("string");
      expect(typeof res.body.deviceToken).toBe("string");
      const payload = ApiJwt.tokenDecoding(res.body.token);
      expect(payload.company.uuid).toBe(EMPRESA);
      const [pessoa] = await dataSource.query(`SELECT nome, telefone, email FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [payload.user.uuid, EMPRESA]);
      expect(pessoa).toEqual({ nome: "Cliente Email", telefone: null, email: EMAIL_CADASTRO });
    });

    test("sem trustDevice devolve só o token; e-mail repetido → 409", async () => {
      const res = await http().post("/servicos/publico/cadastro-email", { nome: "Cliente Email", email: EMAIL_CADASTRO, senha: "segredo123" }).expect(201);
      expect(res.body.deviceToken).toBeUndefined();
      const repetido = await http().post("/servicos/publico/cadastro-email", { nome: "Outro", email: EMAIL_CADASTRO, senha: "segredo123" }).expect(409);
      expect(repetido.body.message).toBe("Este e-mail já tem cadastro. Entre com ele.");
    });

    test("senha curta → 400", async () => {
      const res = await http().post("/servicos/publico/cadastro-email", { nome: "Cliente Email", email: EMAIL_CADASTRO, senha: "123" }).expect(400);
      expect(res.body.message).toBe("A senha deve ter pelo menos 8 caracteres");
    });
  });
});
