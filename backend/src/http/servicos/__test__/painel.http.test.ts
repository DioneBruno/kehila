process.env.AUTH_JWT_SECRET = "segredo-de-teste";
const enviados: string[] = [];
jest.mock("src/@infra/storage/connectionStorage.awsS3", () => ({
  ...jest.requireActual("src/@infra/storage/connectionStorage.awsS3"),
  ConnectionStorageAwsS3: class {
    async upload(path: string) {
      enviados.push(path);
      return { path };
    }
    async generatePresignerUrl(path: string) {
      return `https://storage.teste/${path}`;
    }
  },
}));
jest.mock("src/@modules/notificacao/sms/enviarSmsRepository", () => ({ EnviarSmsRepository: class {} }));
import { Global, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ApiJwt } from "src/@modules/shared/apiJwt";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { GlobalErrorFilter } from "../../shared/globalErrorFilter";
import { ServicosModule } from "../servicos.module";

const EMPRESA = "b0e40000-0000-4000-8000-000000000b01";
const U_EXTERNO = "b0e40000-0000-4000-8000-000000000ba1";

@Global()
@Module({ providers: [{ provide: ConnectionHub, useFactory: () => new ConnectionHub({ database: dataSource }) }], exports: [ConnectionHub] })
class HubTesteModule {}

const token = (user: object) => ApiJwt.tokenSigning({ user, company: { uuid: EMPRESA } });
let app: any;

describe("/servicos/painel: perfil do token", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    await dataSource.query(
      `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, 'test-serv-painelhttp', 'Empresa Teste Servicos PainelHttp', '00000000000000') ON CONFLICT DO NOTHING`,
      [EMPRESA],
    );
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = $1`, [EMPRESA]);
    await dataSource.query(`INSERT INTO auth_company_modulos (uuid, company_uuid, modulo) VALUES ($1, $2, 'servicos')`, [randomUUID(), EMPRESA]);
    const modulo = await Test.createTestingModule({ imports: [HubTesteModule, ServicosModule] }).compile();
    app = modulo.createNestApplication();
    app.useGlobalFilters(new GlobalErrorFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await dataSource.query(`DELETE FROM servico_arquivos WHERE company_uuid = $1`, [EMPRESA]);
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = $1`, [EMPRESA]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = $1`, [EMPRESA]);
    await dataSource.destroy();
  });

  const get = (rota: string, jwt: string) => request(app.getHttpServer()).get(`/servicos/painel/${rota}`).set("Authorization", `Bearer ${jwt}`);

  test("usuário externo recebe 403 em GET /servicos/painel/pedidos e nas demais rotas de operação", async () => {
    const externo = token({ uuid: U_EXTERNO, roles: ["usuario-externo"] });
    for (const rota of ["pedidos", "ocorrencias", "avaliacoes", "aparencia"]) await get(rota, externo).expect(403);
  });

  test("usuário interno (com cargo) acessa", async () => {
    const res = await get("pedidos", token({ uuid: U_EXTERNO, position: "admin", roles: [] })).expect(200);
    expect(res.body).toMatchObject({ success: true, data: [], meta: { total: 0 } });
  });

  describe("envio de imagens pelo servidor (multipart, sem CORS no bucket)", () => {
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
    const interno = () => token({ uuid: U_EXTERNO, position: "admin", roles: [] });
    const enviar = (rota: string, jwt: string, buffer: Buffer, nome: string) =>
      request(app.getHttpServer()).post(`/servicos/painel/${rota}`).set("Authorization", `Bearer ${jwt}`).attach("arquivo", buffer, nome);

    test("usuário externo recebe 403 nas duas rotas", async () => {
      const externo = token({ uuid: U_EXTERNO, roles: ["usuario-externo"] });
      await enviar("categorias/imagem", externo, JPG, "a.jpg").expect(403);
      await enviar("arquivos/icone-app", externo, PNG, "a.png").expect(403);
    });

    test("imagem da categoria: grava pelo servidor e devolve o uuid confirmado", async () => {
      const res = await enviar("categorias/imagem", interno(), JPG, "foto.jpg").expect(201);
      expect(enviados).toContain(`servicos/${EMPRESA}/categoria/${res.body.uuid}.jpg`);
      const [l] = await dataSource.query(`SELECT confirmado, dono_tipo FROM servico_arquivos WHERE uuid = $1`, [res.body.uuid]);
      expect(l).toEqual({ confirmado: true, dono_tipo: "categoria" });
    });

    test("ícone do app: só PNG", async () => {
      const ok = await enviar("arquivos/icone-app", interno(), PNG, "icone.png").expect(201);
      expect(enviados).toContain(`servicos/${EMPRESA}/icone_app/${ok.body.uuid}.png`);
      const jpg = await enviar("arquivos/icone-app", interno(), JPG, "icone.png").expect(400);
      expect(jpg.body.message).toBe("Envie o ícone em PNG");
    });

    test("acima do limite de foto: 400 com a mensagem do módulo; sem arquivo: 400", async () => {
      const grande = Buffer.concat([JPG, Buffer.alloc(10 * 1024 * 1024)]);
      const res = await enviar("categorias/imagem", interno(), grande, "g.jpg").expect(400);
      expect(res.body.message).toBe("Arquivo maior que o permitido (máx. 10 MB)");
      const vazio = await request(app.getHttpServer())
        .post("/servicos/painel/categorias/imagem")
        .set("Authorization", `Bearer ${interno()}`)
        .expect(400);
      expect(vazio.body.message).toBe("Envie uma imagem");
    });
  });

  describe("árvore: grupos e serviços", () => {
    const admin = () => token({ uuid: U_EXTERNO, position: "admin", roles: [] });
    const lider = () => token({ uuid: U_EXTERNO, position: "lider", roles: [] });
    const enviarJson = (metodo: "post" | "patch" | "delete", rota: string, jwt: string, corpo?: object) =>
      request(app.getHttpServer())[metodo](`/servicos/painel/${rota}`).set("Authorization", `Bearer ${jwt}`).send(corpo);

    afterAll(async () => {
      await dataSource.query(`DELETE FROM servico_servicos WHERE company_uuid = $1`, [EMPRESA]);
      await dataSource.query(`DELETE FROM servico_grupos WHERE company_uuid = $1`, [EMPRESA]);
      await dataSource.query(`DELETE FROM servico_categorias WHERE company_uuid = $1`, [EMPRESA]);
    });

    test("cria categoria, grupo e serviço, e lista a árvore com inativos", async () => {
      const categoria = await enviarJson("post", "categorias", admin(), { nome: "Casa" }).expect(201);
      const grupo = await enviarJson("post", "grupos", admin(), { categoriaUuid: categoria.body.data.uuid, nome: "Elétrica" }).expect(201);
      expect(grupo.body.data.uuid).toBeDefined();
      const servico = await enviarJson("post", "servicos", admin(), { grupoUuid: grupo.body.data.uuid, nome: "Tomada", ativo: false }).expect(201);
      expect(servico.body.data).toMatchObject({ uuid: expect.any(String), ligados: 0 });
      const arvore = await get("categorias", admin()).expect(200);
      const no = arvore.body.data.find((c: any) => c.uuid === categoria.body.data.uuid);
      expect(no.grupos[0]).toMatchObject({ uuid: grupo.body.data.uuid, nome: "Elétrica" });
      expect(no.grupos[0].servicos[0]).toMatchObject({ uuid: servico.body.data.uuid, nome: "Tomada", ativo: false });
    });

    test("PATCH ignora categoriaUuid e grupoUuid", async () => {
      const [outra, categoria] = [randomUUID(), randomUUID()];
      for (const uuid of [outra, categoria])
        await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome) VALUES ($1, $2, $3)`, [uuid, EMPRESA, `C ${uuid}`]);
      const grupo = await enviarJson("post", "grupos", admin(), { categoriaUuid: categoria, nome: "G" }).expect(201);
      await enviarJson("patch", `grupos/${grupo.body.data.uuid}`, admin(), { categoriaUuid: outra, nome: "G2" }).expect(200);
      const [linha] = await dataSource.query(`SELECT categoria_uuid, nome FROM servico_grupos WHERE uuid = $1`, [grupo.body.data.uuid]);
      expect(linha).toEqual({ categoria_uuid: categoria, nome: "G2" });
      const servico = await enviarJson("post", "servicos", admin(), { grupoUuid: grupo.body.data.uuid, nome: "S" }).expect(201);
      const [grupoOutro] = await dataSource.query(`SELECT uuid FROM servico_grupos WHERE uuid <> $1 AND company_uuid = $2 LIMIT 1`, [
        grupo.body.data.uuid,
        EMPRESA,
      ]);
      await enviarJson("patch", `servicos/${servico.body.data.uuid}`, admin(), { grupoUuid: grupoOutro.uuid, nome: "S2" }).expect(200);
      const [s] = await dataSource.query(`SELECT grupo_uuid, nome FROM servico_servicos WHERE uuid = $1`, [servico.body.data.uuid]);
      expect(s).toEqual({ grupo_uuid: grupo.body.data.uuid, nome: "S2" });
    });

    test("DELETE exige admin: não admin recebe 403, admin recebe 200", async () => {
      const categoria = await enviarJson("post", "categorias", admin(), { nome: "Del" }).expect(201);
      const grupo = await enviarJson("post", "grupos", admin(), { categoriaUuid: categoria.body.data.uuid, nome: "G" }).expect(201);
      const servico = await enviarJson("post", "servicos", admin(), { grupoUuid: grupo.body.data.uuid, nome: "S" }).expect(201);
      await enviarJson("delete", `servicos/${servico.body.data.uuid}`, lider()).expect(403);
      await enviarJson("delete", `grupos/${grupo.body.data.uuid}`, lider()).expect(403);
      await enviarJson("delete", `servicos/${servico.body.data.uuid}`, admin()).expect(200);
      await enviarJson("delete", `grupos/${grupo.body.data.uuid}`, admin()).expect(200);
    });

    test("POST catalogo-base: não admin recebe 403; admin cadastra e a segunda vez não cria nada", async () => {
      await enviarJson("post", "catalogo-base", lider()).expect(403);
      const primeira = await enviarJson("post", "catalogo-base", admin()).expect(201);
      expect(primeira.body.data).toMatchObject({ categorias: 10, grupos: 79, servicos: 294 });
      const segunda = await enviarJson("post", "catalogo-base", admin()).expect(201);
      expect(segunda.body.data).toEqual({ categorias: 0, grupos: 0, servicos: 0, existentes: 10 + 79 + 294, ligados: 0 });
    });
  });
});
