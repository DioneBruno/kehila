process.env.AUTH_JWT_SECRET = "segredo-de-teste";
jest.mock("src/@modules/notificacao/sms/enviarSmsRepository", () => ({ EnviarSmsRepository: class {} }));
import { Global, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { criarServicosNasCategorias } from "src/@modules/servicos/__test__/arvore.fixture";
import { ApiJwt } from "src/@modules/shared/apiJwt";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { GlobalErrorFilter } from "../../shared/globalErrorFilter";
import { ServicosModule } from "../servicos.module";
import { ArquivosRepository } from "src/@modules/servicos/arquivos/arquivos.repository";
import { ArquivosService } from "src/@modules/servicos/arquivos/arquivos.service";

const EMPRESA = "b0e80000-0000-4000-8000-000000000a01";
const U_CLIENTE = "b0d70000-0000-4000-8000-000000000aa1";
const U_PREST = "b0d70000-0000-4000-8000-000000000aa2";
const P_CLIENTE = "b0d70000-0000-4000-8000-000000000ab1";
const P_PREST = "b0d70000-0000-4000-8000-000000000ab2";
const PRESTADOR = "b0d70000-0000-4000-8000-000000000ac2";
const CATEGORIA = "b0d70000-0000-4000-8000-000000000ad1";
const PEDIDO = "b0d70000-0000-4000-8000-000000000ae1";
const ARQUIVO = "b0d70000-0000-4000-8000-000000000af1";

const storage = {
  generatePresignerUrl: jest.fn(async (path: string) => `get:${path}`),
  generatePresignerPutUrl: jest.fn(),
  headObject: jest.fn(),
  remover: jest.fn(),
  upload: jest.fn(),
  download: jest.fn(),
};

@Global()
@Module({ providers: [{ provide: ConnectionHub, useFactory: () => new ConnectionHub({ database: dataSource }) }], exports: [ConnectionHub] })
class HubTesteModule {}

const token = (user: object) => ApiJwt.tokenSigning({ user, company: { uuid: EMPRESA } });
let app: any;

async function limpar() {
  await dataSource.query(`DELETE FROM servico_arquivos WHERE company_uuid = $1`, [EMPRESA]);
  await dataSource.query(`DELETE FROM servico_pedidos WHERE company_uuid = $1`, [EMPRESA]);
  await dataSource.query(`DELETE FROM servico_prestadores WHERE company_uuid = $1`, [EMPRESA]);
  await dataSource.query(`DELETE FROM servico_servicos WHERE company_uuid = $1`, [EMPRESA]);
  await dataSource.query(`DELETE FROM servico_grupos WHERE company_uuid = $1`, [EMPRESA]);
  await dataSource.query(`DELETE FROM servico_categorias WHERE company_uuid = $1`, [EMPRESA]);
  await dataSource.query(`DELETE FROM servico_pessoas WHERE company_uuid = $1`, [EMPRESA]);
}

describe("GET /servicos/app/arquivos/:uuid/url: perfil do token", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    await dataSource.query(
      `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, 'test-serv-arqhttp', 'Empresa Teste Servicos ArqHttp', '00000000000000') ON CONFLICT DO NOTHING`,
      [EMPRESA],
    );
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = $1`, [EMPRESA]);
    await dataSource.query(`INSERT INTO auth_company_modulos (uuid, company_uuid, modulo) VALUES ($1, $2, 'servicos')`, [randomUUID(), EMPRESA]);
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [[U_CLIENTE, U_PREST]]);
    await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, 'Teste ArqHttp', '99977100001'), ($2, 'Teste ArqHttp', '99977100002')`, [U_CLIENTE, U_PREST]);
    await dataSource.query(
      `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $3, $4, 'PF', 'Cliente', '99977100001'), ($2, $3, $5, 'PF', 'Prestador', '99977100002')`,
      [P_CLIENTE, P_PREST, EMPRESA, U_CLIENTE, U_PREST],
    );
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome) VALUES ($1, $2, 'Cat ArqHttp')`, [CATEGORIA, EMPRESA]);
    const servicos = await criarServicosNasCategorias([CATEGORIA]);
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado')`, [PRESTADOR, EMPRESA, P_PREST]);
    await dataSource.query(`INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo) VALUES ($1, $2, $3, $4, $5, 'Pedido ArqHttp')`, [
      PEDIDO,
      EMPRESA,
      P_CLIENTE,
      CATEGORIA,
      servicos[CATEGORIA],
    ]);
    await dataSource.query(
      `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, dono_uuid, midia, path, mime, confirmado, enviado_por_pessoa_uuid)
       VALUES ($1, $2, 'pedido', $3, 'foto', 'servicos/teste/arq.jpg', 'image/jpeg', true, $4)`,
      [ARQUIVO, EMPRESA, PEDIDO, P_CLIENTE],
    );
    const modulo = await Test.createTestingModule({ imports: [HubTesteModule, ServicosModule] })
      .overrideProvider(ArquivosService)
      .useFactory({ factory: (hub: ConnectionHub) => new ArquivosService(new ArquivosRepository(hub), storage), inject: [ConnectionHub] })
      .compile();
    app = modulo.createNestApplication();
    app.useGlobalFilters(new GlobalErrorFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [[U_CLIENTE, U_PREST]]);
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = $1`, [EMPRESA]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = $1`, [EMPRESA]);
    await dataSource.destroy();
  });

  const pedirUrl = (jwt: string) => request(app.getHttpServer()).get(`/servicos/app/arquivos/${ARQUIVO}/url`).set("Authorization", `Bearer ${jwt}`);

  test("usuário externo (role usuario-externo, sem cargo) sem aviso liberado → 404", async () => {
    await pedirUrl(token({ uuid: U_PREST, roles: ["usuario-externo"] })).expect(404);
  });

  test("usuário sem role e sem cargo sem aviso liberado → 404", async () => {
    await pedirUrl(token({ uuid: U_PREST })).expect(404);
  });

  test("usuário com cargo (equipe) recebe a URL", async () => {
    const res = await pedirUrl(token({ uuid: U_PREST, position: "admin", roles: [] })).expect(200);
    expect(res.body.url).toBe("get:servicos/teste/arq.jpg");
  });

  test("cliente do pedido (externo) recebe a URL", async () => {
    await pedirUrl(token({ uuid: U_CLIENTE, roles: ["usuario-externo"] })).expect(200);
  });
});
