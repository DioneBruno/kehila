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
});
