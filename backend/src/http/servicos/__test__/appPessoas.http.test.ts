process.env.AUTH_JWT_SECRET = "segredo-de-teste";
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
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { CadastrarClienteUsecase } from "src/@modules/servicos/pessoas/pessoas.usecases";

const EMPRESA = "b0d70000-0000-4000-8000-0000000007c1";
const SEM_MODULO = "b0d70000-0000-4000-8000-0000000007d1";
const USER = "b0d70000-0000-4000-8000-0000000007e1";
const TELEFONE = "99988001001";
const DOMINIO = "test-serv-apphttp.example.test";
const TEL_CADASTRO = "99988001002";
const sms = { execute: jest.fn(async () => ({})) };

@Global()
@Module({ providers: [{ provide: ConnectionHub, useFactory: () => new ConnectionHub({ database: dataSource }) }], exports: [ConnectionHub] })
class HubTesteModule {}

const token = (company: string, user: object) => ApiJwt.tokenSigning({ user, company: { uuid: company } });

let app: any;

async function limpar() {
  await dataSource.query(`DELETE FROM servico_pessoas WHERE company_uuid IN ($1, $2)`, [EMPRESA, SEM_MODULO]);
  const ids = (await dataSource.query(`SELECT uuid FROM auth_users WHERE uuid = $1 OR phone = $2`, [USER, TEL_CADASTRO])).map((l: any) => l.uuid);
  await dataSource.query(`DELETE FROM servico_pessoas WHERE user_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM auth_users_companies WHERE user_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [ids]);
}

describe("/servicos/app: fiação dos middlewares", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [EMPRESA, "test-serv-apphttp-a"],
      [SEM_MODULO, "test-serv-apphttp-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos AppHttp', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = $1`, [EMPRESA]);
    await dataSource.query(`INSERT INTO auth_company_modulos (uuid, company_uuid, modulo) VALUES ($1, $2, 'servicos')`, [randomUUID(), EMPRESA]);
    await dataSource.query(`DELETE FROM auth_company_domains WHERE domain = $1`, [DOMINIO]);
    await dataSource.query(`INSERT INTO auth_company_domains (uuid, company_uuid, domain, active) VALUES ($1, $2, $3, true)`, [randomUUID(), EMPRESA, DOMINIO]);
    await limpar();
    await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, 'Teste Servicos AppHttp', $2)`, [USER, TELEFONE]);
    const modulo = await Test.createTestingModule({ imports: [HubTesteModule, ServicosModule] })
      .overrideProvider(CadastrarClienteUsecase)
      .useFactory({ factory: (hub: ConnectionHub) => new CadastrarClienteUsecase(new PessoasRepository(hub), sms), inject: [ConnectionHub] })
      .compile();
    app = modulo.createNestApplication();
    app.useGlobalFilters(new GlobalErrorFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await limpar();
    await dataSource.query(`DELETE FROM auth_company_domains WHERE domain = $1`, [DOMINIO]);
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = $1`, [EMPRESA]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [EMPRESA, SEM_MODULO]);
    await dataSource.destroy();
  });

  test("sem token → 401", async () => {
    await request(app.getHttpServer()).get("/servicos/app/eu").expect(401);
  });

  test("token de usuário externo (sem cargo, role usuario-externo) passa e recebe a pessoa", async () => {
    const jwt = token(EMPRESA, { uuid: USER, name: "Teste", roles: ["usuario-externo"] });
    const res = await request(app.getHttpServer()).get("/servicos/app/eu").set("Authorization", `Bearer ${jwt}`).expect(200);
    expect(res.body.pessoa).toMatchObject({ telefone: TELEFONE, ehCliente: true });
    expect(res.body.prestador).toBeNull();
  });

  test("empresa sem o módulo servicos → 403", async () => {
    const jwt = token(SEM_MODULO, { uuid: USER, roles: ["usuario-externo"] });
    await request(app.getHttpServer()).get("/servicos/app/eu").set("Authorization", `Bearer ${jwt}`).expect(403);
  });

  describe("POST /servicos/publico/cadastro", () => {
    const post = () => request(app.getHttpServer()).post("/servicos/publico/cadastro").set("platform", "site").set("tenant", DOMINIO);

    test("cadastra, responde 201 com o telefone mascarado e dispara o SMS", async () => {
      const res = await post().send({ nome: "Teste Servicos AppHttp Novo", telefone: "(99) 98800-1002" }).expect(201);
      expect(res.body).toEqual({ telefone: "(99) 9****-1002" });
      expect(sms.execute).toHaveBeenCalledWith({ companyUuid: EMPRESA, username: TEL_CADASTRO });
    });

    test("celular inválido → 400", async () => {
      const res = await post().send({ nome: "Teste", telefone: "123" }).expect(400);
      expect(res.body.message).toBe("Celular inválido");
    });

    test("sem tenant → recusado pelo DominioMiddleware", async () => {
      await request(app.getHttpServer()).post("/servicos/publico/cadastro").send({ nome: "Teste", telefone: TEL_CADASTRO }).expect(400);
    });

    test("domínio desconhecido → recusado", async () => {
      const res = await request(app.getHttpServer())
        .post("/servicos/publico/cadastro")
        .set("platform", "site")
        .set("tenant", "naoexiste.example.test")
        .send({ nome: "Teste", telefone: TEL_CADASTRO });
      expect(res.status).toBe(400);
    });
  });
});
