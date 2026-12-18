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
import { ServicosAvisosPessoa } from "src/@modules/servicos/avisos/avisarPessoa";
import { criarArvore } from "src/@modules/servicos/__test__/arvore.fixture";

const EMPRESA = "b0d70000-0000-4000-8000-0000000008a1";
const USER = "b0d70000-0000-4000-8000-0000000008a2";
const ADMIN = "b0d70000-0000-4000-8000-0000000008a3";
const NOME = "Teste Servicos PrestHttp";
const avisos = { avisar: jest.fn(async () => undefined) };

@Global()
@Module({ providers: [{ provide: ConnectionHub, useFactory: () => new ConnectionHub({ database: dataSource }) }], exports: [ConnectionHub] })
class HubTesteModule {}

const token = (user: object) => ApiJwt.tokenSigning({ user, company: { uuid: EMPRESA } });
let app: any;

async function limpar() {
  for (const t of [
    "servico_prestador_cidades",
    "servico_prestador_servicos",
    "servico_prestadores",
    "servico_pessoas",
    "servico_planos",
    "servico_servicos",
    "servico_grupos",
    "servico_categorias",
  ]) {
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = $1`, [EMPRESA]);
  }
}

describe("/servicos: prestador (app e painel)", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    await dataSource.query(
      `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, 'test-serv-presthttp', 'Empresa Teste Servicos PrestHttp', '00000000000000') ON CONFLICT DO NOTHING`,
      [EMPRESA],
    );
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = $1`, [EMPRESA]);
    await dataSource.query(`INSERT INTO auth_company_modulos (uuid, company_uuid, modulo) VALUES ($1, $2, 'servicos')`, [randomUUID(), EMPRESA]);
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = $1`, [NOME]);
    await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, $2, '99988002001'), ($3, $2, '99988002002')`, [USER, NOME, ADMIN]);
    const modulo = await Test.createTestingModule({ imports: [HubTesteModule, ServicosModule] })
      .overrideProvider(ServicosAvisosPessoa)
      .useValue(avisos)
      .compile();
    app = modulo.createNestApplication();
    app.useGlobalFilters(new GlobalErrorFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = $1`, [NOME]);
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = $1`, [EMPRESA]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = $1`, [EMPRESA]);
    await dataSource.destroy();
  });

  test("externo envia o perfil, a equipe aprova, /eu reflete e externo não acessa o painel", async () => {
    const externo = `Bearer ${token({ uuid: USER, roles: ["usuario-externo"] })}`;
    const equipe = `Bearer ${token({ uuid: ADMIN, position: "admin", roles: [] })}`;
    const { categoriaUuid, servicosUuids } = await criarArvore(EMPRESA);
    const [servicoUuid] = servicosUuids;
    const plano = randomUUID();
    await dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade) VALUES ($1, $2, 'Ouro', 1)`, [plano, EMPRESA]);
    const http = () => request(app.getHttpServer());

    await http().get("/servicos/app/eu").set("Authorization", externo).expect(200);
    const put = await http()
      .put("/servicos/app/prestador")
      .set("Authorization", externo)
      .send({ tipo: "PF", documento: "52998224725", nome: "João", servicosUuids: [servicoUuid], cidadesIbge: [3550308] })
      .expect(200);
    expect(put.body.prestador).toMatchObject({ status: "pendente", servicos: [{ uuid: servicoUuid, nome: `Servico ${servicoUuid}` }] });
    const semServico = await http()
      .put("/servicos/app/prestador")
      .set("Authorization", externo)
      .send({ tipo: "PF", documento: "52998224725", nome: "João", servicosUuids: [], cidadesIbge: [3550308] })
      .expect(400);
    expect(semServico.body.message).toBe("Escolha ao menos um serviço");

    await http().get("/servicos/painel/prestadores").set("Authorization", externo).expect(403);
    const lista = await http().get("/servicos/painel/prestadores?status=pendente&porPagina=1").set("Authorization", equipe).expect(200);
    expect(lista.body.meta.total).toBe(1);
    const uuid = lista.body.data[0].uuid;
    const porServico = await http().get(`/servicos/painel/prestadores?servico=${servicoUuid}`).set("Authorization", equipe).expect(200);
    expect(porServico.body.data.map((p: { uuid: string }) => p.uuid)).toEqual([uuid]);
    const porCategoria = await http().get(`/servicos/painel/prestadores?categoria=${categoriaUuid}`).set("Authorization", equipe).expect(200);
    expect(porCategoria.body.meta.total).toBe(1);
    await http().get("/servicos/painel/prestadores?servico=x").set("Authorization", equipe).expect(400);

    await http().post(`/servicos/painel/prestadores/${uuid}/aprovar`).set("Authorization", equipe).send({}).expect(400);
    await http().post(`/servicos/painel/prestadores/${uuid}/aprovar`).set("Authorization", equipe).send({ planoUuid: plano }).expect(200);
    expect(avisos.avisar).toHaveBeenCalledWith(
      EMPRESA,
      expect.any(String),
      expect.objectContaining({ texto: "seu cadastro de prestador foi aprovado!" }),
    );

    const eu = await http().get("/servicos/app/eu").set("Authorization", externo).expect(200);
    expect(eu.body.prestador).toMatchObject({ status: "aprovado", plano: { uuid: plano, nome: "Ouro" }, servicos: [{ uuid: servicoUuid }] });
    const det = await http().get(`/servicos/painel/prestadores/${uuid}`).set("Authorization", equipe).expect(200);
    expect(det.body.data).toMatchObject({ status: "aprovado", avaliacoes: [], servicos: [{ uuid: servicoUuid, nome: `Servico ${servicoUuid}` }] });
    await http().patch(`/servicos/painel/prestadores/${uuid}/plano`).set("Authorization", equipe).send({ planoUuid: plano }).expect(200);
    await http().post(`/servicos/painel/prestadores/${uuid}/recusar`).set("Authorization", equipe).send({ motivo: "x" }).expect(409);
  });
});
