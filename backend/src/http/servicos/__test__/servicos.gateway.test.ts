process.env.AUTH_JWT_SECRET = "segredo-de-teste";
jest.mock("src/@modules/notificacao/sms/enviarSmsRepository", () => ({ EnviarSmsRepository: class {} }));
import { Global, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { io, Socket } from "socket.io-client";
import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ApiJwt } from "src/@modules/shared/apiJwt";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ServicosModule } from "../servicos.module";
import { ServicosGateway } from "../servicos.gateway";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";

const EMPRESA_A = "b0d70000-0000-4000-8000-000000000d01";
const EMPRESA_B = "b0d70000-0000-4000-8000-000000000d02";
const SEM_MODULO = "b0d70000-0000-4000-8000-000000000d03";
const USER_A = "b0d70000-0000-4000-8000-000000000d11";
const USER_B = "b0d70000-0000-4000-8000-000000000d12";
const USER_SEM_PESSOA = "b0d70000-0000-4000-8000-000000000d13";
const USER_B_EMPRESA_B = "b0d70000-0000-4000-8000-000000000d14";
const USER_SEM_MODULO = "b0d70000-0000-4000-8000-000000000d15";
const PESSOA_A = "b0d70000-0000-4000-8000-000000000d21";
const PESSOA_B = "b0d70000-0000-4000-8000-000000000d22";
const PESSOA_B_EMPRESA_B = "b0d70000-0000-4000-8000-000000000d24";
const PESSOA_SEM_MODULO = "b0d70000-0000-4000-8000-000000000d25";
const DOM_A = "test-serv-gw-a.example.test";
const DOM_B = "test-serv-gw-b.example.test";
const DOM_SEM_MODULO = "test-serv-gw-c.example.test";

@Global()
@Module({ providers: [{ provide: ConnectionHub, useFactory: () => new ConnectionHub({ database: dataSource }) }], exports: [ConnectionHub] })
class HubTesteModule {}

const token = (company: string, user: string) => ApiJwt.tokenSigning({ user: { uuid: user, name: "Teste" }, company: { uuid: company } });

let app: any;
let gateway: ServicosGateway;
let url: string;
const abertos: Socket[] = [];

function conectar(auth: object | undefined, headers: Record<string, string>): Socket {
  const s = io(`${url}/servicos`, { auth, extraHeaders: headers, transports: ["websocket"], reconnection: false, forceNew: true });
  abertos.push(s);
  return s;
}

const conectado = (s: Socket) => new Promise<void>((ok, erro) => { s.once("connect", () => ok()); s.once("connect_error", erro); });
const desconectado = (s: Socket) =>
  new Promise<void>((ok) => {
    if (s.disconnected && !s.active) return ok();
    s.once("disconnect", () => ok());
    s.once("connect_error", () => ok());
  });
const erroDeConexao = (s: Socket) => new Promise<string>((ok) => s.once("connect_error", (e) => ok(e.message)));
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function ate(cond: () => boolean) {
  for (let i = 0; i < 50 && !cond(); i++) await esperar(50);
}

async function limpar() {
  await dataSource.query(`DELETE FROM servico_pessoas WHERE company_uuid IN ($1, $2, $3)`, [EMPRESA_A, EMPRESA_B, SEM_MODULO]);
  const ids = [USER_A, USER_B, USER_SEM_PESSOA, USER_B_EMPRESA_B, USER_SEM_MODULO];
  await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [ids]);
}

describe("gateway Socket.IO de Serviços", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    await limpar();
    for (const [id, tenant] of [
      [EMPRESA_A, "test-serv-gw-a"],
      [EMPRESA_B, "test-serv-gw-b"],
      [SEM_MODULO, "test-serv-gw-c"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Gateway', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = ANY($1)`, [[EMPRESA_A, EMPRESA_B, SEM_MODULO]]);
    for (const e of [EMPRESA_A, EMPRESA_B]) {
      await dataSource.query(`INSERT INTO auth_company_modulos (uuid, company_uuid, modulo) VALUES ($1, $2, 'servicos')`, [randomUUID(), e]);
    }
    await dataSource.query(`DELETE FROM auth_company_domains WHERE domain = ANY($1)`, [[DOM_A, DOM_B, DOM_SEM_MODULO]]);
    for (const [e, d] of [[EMPRESA_A, DOM_A], [EMPRESA_B, DOM_B], [SEM_MODULO, DOM_SEM_MODULO]]) {
      await dataSource.query(`INSERT INTO auth_company_domains (uuid, company_uuid, domain, active) VALUES ($1, $2, $3, true)`, [randomUUID(), e, d]);
    }
    const usuarios: [string, string, string][] = [
      [USER_A, "99988004001", "A"],
      [USER_B, "99988004002", "B"],
      [USER_SEM_PESSOA, "99988004003", "Sem pessoa"],
      [USER_B_EMPRESA_B, "99988004004", "B2"],
      [USER_SEM_MODULO, "99988004005", "Sem modulo"],
    ];
    for (const [id, tel, nome] of usuarios) {
      await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, $2, $3)`, [id, `Teste Gateway ${nome}`, tel]);
    }
    const pessoas: [string, string, string, string, string][] = [
      [PESSOA_A, EMPRESA_A, USER_A, "99988004001", "A"],
      [PESSOA_B, EMPRESA_A, USER_B, "99988004002", "B"],
      [PESSOA_B_EMPRESA_B, EMPRESA_B, USER_B_EMPRESA_B, "99988004004", "B2"],
      [PESSOA_SEM_MODULO, SEM_MODULO, USER_SEM_MODULO, "99988004005", "Sem modulo"],
    ];
    for (const [uuid, empresa, user, tel, nome] of pessoas) {
      await dataSource.query(
        `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, eh_cliente) VALUES ($1, $2, $3, 'PF', $4, $5, true)`,
        [uuid, empresa, user, `Pessoa ${nome}`, tel],
      );
    }
    const modulo = await Test.createTestingModule({ imports: [HubTesteModule, ServicosModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    await app.listen(0);
    url = await app.getUrl();
    url = url.replace("[::1]", "localhost");
    gateway = app.get(ServicosGateway);
  });

  afterAll(async () => {
    abertos.forEach((s) => s.close());
    await app?.close();
    await limpar();
    await dataSource.query(`DELETE FROM auth_company_domains WHERE domain = ANY($1)`, [[DOM_A, DOM_B, DOM_SEM_MODULO]]);
    await dataSource.query(`DELETE FROM auth_company_modulos WHERE company_uuid = ANY($1)`, [[EMPRESA_A, EMPRESA_B, SEM_MODULO]]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = ANY($1)`, [[EMPRESA_A, EMPRESA_B, SEM_MODULO]]);
    await dataSource.destroy();
  });

  test("sem token: desconecta", async () => {
    const s = conectar(undefined, { origin: DOM_A });
    await desconectado(s);
    expect(s.connected).toBe(false);
  });

  test("token inválido: desconecta", async () => {
    const s = conectar({ token: "lixo" }, { origin: DOM_A });
    await desconectado(s);
    expect(s.connected).toBe(false);
  });

  test("sem domínio: desconecta", async () => {
    const s = conectar({ token: token(EMPRESA_A, USER_A) }, {});
    await desconectado(s);
    expect(s.connected).toBe(false);
  });

  test("token de outra empresa que a do domínio: desconecta", async () => {
    const s = conectar({ token: token(EMPRESA_B, USER_B_EMPRESA_B) }, { origin: DOM_A });
    await desconectado(s);
    expect(s.connected).toBe(false);
    expect(gateway.estaOnline(EMPRESA_B, PESSOA_B_EMPRESA_B)).toBe(false);
  });

  test("empresa sem o módulo servicos: desconecta", async () => {
    const s = conectar({ token: token(SEM_MODULO, USER_SEM_MODULO) }, { origin: DOM_SEM_MODULO });
    await desconectado(s);
    expect(s.connected).toBe(false);
  });

  test("usuário sem pessoa de serviços: desconecta", async () => {
    const s = conectar({ token: token(EMPRESA_A, USER_SEM_PESSOA) }, { origin: DOM_A });
    await desconectado(s);
    expect(s.connected).toBe(false);
  });

  test("recusa de autorização → connect_error \"não autorizado\"", async () => {
    const casos: [object | undefined, Record<string, string>][] = [
      [undefined, { origin: DOM_A }],
      [{ token: "lixo" }, { origin: DOM_A }],
      [{ token: token(EMPRESA_B, USER_B_EMPRESA_B) }, { origin: DOM_A }],
      [{ token: token(SEM_MODULO, USER_SEM_MODULO) }, { origin: DOM_SEM_MODULO }],
      [{ token: token(EMPRESA_A, USER_SEM_PESSOA) }, { origin: DOM_A }],
    ];
    for (const [auth, headers] of casos) expect(await erroDeConexao(conectar(auth, headers))).toBe("não autorizado");
  });

  test("falha de banco ao autenticar → connect_error \"erro temporário\" (o app segue reconectando)", async () => {
    const espiao = jest.spyOn(PessoasRepository.prototype, "porUsuario").mockRejectedValueOnce(new Error("conexão recusada"));
    try {
      expect(await erroDeConexao(conectar({ token: token(EMPRESA_A, USER_A) }, { origin: DOM_A }))).toBe("erro temporário");
    } finally {
      espiao.mockRestore();
    }
    // Passada a falha, conecta normalmente.
    const s = conectar({ token: token(EMPRESA_A, USER_A) }, { origin: DOM_A });
    await conectado(s);
    s.close();
    await ate(() => !gateway.estaOnline(EMPRESA_A, PESSOA_A));
  });

  test("autenticado: conecta, com domínio por origin ou por tenant+platform", async () => {
    const s1 = conectar({ token: token(EMPRESA_A, USER_A) }, { origin: DOM_A });
    await conectado(s1);
    const s2 = conectar({ token: token(EMPRESA_A, USER_B) }, { platform: "mobile", tenant: DOM_A });
    await conectado(s2);
    expect(s1.connected && s2.connected).toBe(true);
    s1.close();
    s2.close();
  });

  test("evento chega só à pessoa de destino", async () => {
    const a = conectar({ token: token(EMPRESA_A, USER_A) }, { origin: DOM_A });
    const b = conectar({ token: token(EMPRESA_A, USER_B) }, { origin: DOM_A });
    const bDeOutraEmpresa = conectar({ token: token(EMPRESA_B, USER_B_EMPRESA_B) }, { origin: DOM_B });
    await Promise.all([conectado(a), conectado(b), conectado(bDeOutraEmpresa)]);
    const recebidoA: object[] = [];
    const recebidoB: object[] = [];
    const recebidoOutra: object[] = [];
    a.on("mensagem:nova", (d) => recebidoA.push(d));
    b.on("mensagem:nova", (d) => recebidoB.push(d));
    bDeOutraEmpresa.on("mensagem:nova", (d) => recebidoOutra.push(d));

    gateway.emitirParaPessoa(EMPRESA_A, PESSOA_A, "mensagem:nova", { conversaUuid: "c1" });
    // mesma pessoa uuid em outra empresa não recebe
    gateway.emitirParaPessoa(EMPRESA_A, PESSOA_B_EMPRESA_B, "mensagem:nova", { conversaUuid: "c2" });
    await ate(() => recebidoA.length > 0);
    await esperar(200);

    expect(recebidoA).toEqual([{ conversaUuid: "c1" }]);
    expect(recebidoB).toEqual([]);
    expect(recebidoOutra).toEqual([]);
    [a, b, bDeOutraEmpresa].forEach((s) => s.close());
  });

  test("estaOnline: true com socket conectado, false depois de desconectar", async () => {
    await ate(() => !gateway.estaOnline(EMPRESA_A, PESSOA_A)); // sockets fechados por testes anteriores
    expect(gateway.estaOnline(EMPRESA_A, PESSOA_A)).toBe(false);
    const a = conectar({ token: token(EMPRESA_A, USER_A) }, { origin: DOM_A });
    await conectado(a);
    expect(gateway.estaOnline(EMPRESA_A, PESSOA_A)).toBe(true);
    expect(gateway.estaOnline(EMPRESA_A, PESSOA_B)).toBe(false);
    expect(gateway.estaOnline(EMPRESA_B, PESSOA_A)).toBe(false);
    a.close();
    await ate(() => !gateway.estaOnline(EMPRESA_A, PESSOA_A));
    expect(gateway.estaOnline(EMPRESA_A, PESSOA_A)).toBe(false);
  });

  test("duas abas da mesma pessoa: segue online até a última fechar", async () => {
    const a1 = conectar({ token: token(EMPRESA_A, USER_A) }, { origin: DOM_A });
    const a2 = conectar({ token: token(EMPRESA_A, USER_A) }, { origin: DOM_A });
    await Promise.all([conectado(a1), conectado(a2)]);
    a1.close();
    await esperar(200);
    expect(gateway.estaOnline(EMPRESA_A, PESSOA_A)).toBe(true);
    a2.close();
    await ate(() => !gateway.estaOnline(EMPRESA_A, PESSOA_A));
    expect(gateway.estaOnline(EMPRESA_A, PESSOA_A)).toBe(false);
  });
});
