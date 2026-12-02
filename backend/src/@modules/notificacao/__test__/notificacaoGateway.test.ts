import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { NotificacaoGateway } from "../notificacaoGateway";

const empresaA = randomUUID();
const empresaB = randomUUID();

const dados = (senha: string) => ({
  type: "email",
  name: "SMTP",
  usuario: "usuario-teste",
  senha,
  meta: { host: "smtp.teste" },
  status: "inativo",
});

describe("NotificacaoGateway (banco)", () => {
  let gateway: NotificacaoGateway;
  const buscar = async (uuid: string) =>
    (await dataSource.query(`SELECT company_uuid, senha FROM notificacao_gateways WHERE uuid = $1`, [uuid]))[0];

  beforeAll(async () => {
    await dataSource.initialize();
    gateway = new NotificacaoGateway({ database: dataSource } as unknown as ConnectionHub);
  });

  afterAll(async () => {
    await dataSource.query(`DELETE FROM notificacao_gateways WHERE company_uuid = ANY($1::uuid[])`, [[empresaA, empresaB]]);
    await dataSource.destroy();
  });

  test("recusa salvar com o uuid do gateway de outra empresa e não altera nada", async () => {
    const uuid = randomUUID();
    await gateway.salvarGateway(empresaA, { uuid, ...dados("original") });

    const erro = await gateway.salvarGateway(empresaB, { uuid, ...dados("invasor") }).catch((e) => e);

    expect(await buscar(uuid)).toEqual({ company_uuid: empresaA, senha: "original" });
    expect(erro).toMatchObject({ message: "Gateway não encontrado", statusCode: 404 });
  });

  test("a própria empresa continua atualizando o gateway", async () => {
    const uuid = randomUUID();
    await gateway.salvarGateway(empresaA, { uuid, ...dados("antiga") });
    await gateway.salvarGateway(empresaA, { uuid, ...dados("nova") });
    expect(await buscar(uuid)).toEqual({ company_uuid: empresaA, senha: "nova" });
  });
});
