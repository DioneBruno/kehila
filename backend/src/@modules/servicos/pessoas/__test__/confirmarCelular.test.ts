require("dotenv").config();
// O repositório de código importa o SMS (vonage, ESM que o jest não carrega); aqui o envio é sempre substituído.
jest.mock("src/@modules/notificacao/sms/enviarSmsRepository", () => ({ EnviarSmsRepository: class {} }));
import { randomUUID } from "crypto";
import { createClient, RedisClientType } from "redis";
import dataSource from "src/@infra/database/datasource";
import { ConnectionCacheRedis } from "src/@infra/cache/cacheConnection.redis";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { GenerateTokenAuthenticationRandomCodeRepository } from "src/@modules/auth/generateTokenAuthenticationRandomCode/generateTokenAuthenticationRandomCodeRepository";
import { PessoaServico, PessoasRepository } from "../pessoas.repository";
import { ConfirmarCelularRepository, ConfirmarCelularUsecase } from "../confirmarCelular";

// Banco e Redis reais; só o envio do SMS é falso (guarda a mensagem para o teste ler o código).
const A = "b0d70000-0000-4000-8000-000000000ca1";
const B = "b0d70000-0000-4000-8000-000000000cb1";
const NOME_USER = "Teste Servicos Celular";
const TEL = (n: number) => `9998810${String(n).padStart(4, "0")}`;
const TELEFONES = Array.from({ length: 40 }, (_, i) => TEL(i + 1));

const MSG_TEM_CADASTRO = "Este celular já tem cadastro. Entre por ele.";
const MSG_INVALIDO = "Código inválido ou expirado";
const MSG_JA_CONFIRMADO = "Seu celular já está confirmado";
const MSG_MUITAS = "Muitas tentativas. Tente mais tarde.";

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

describe("confirmar celular (quem entrou pelo Google)", () => {
  let client: RedisClientType;
  let hub: ConnectionHub;
  let pessoas: PessoasRepository;
  let repo: ConfirmarCelularRepository;
  let codigoRepo: GenerateTokenAuthenticationRandomCodeRepository;
  let usecase: ConfirmarCelularUsecase;
  const enviados: { companyUuid: string; telefone: string; mensagem: string }[] = [];
  let falharEnvio = false;

  const chavesRedis = (company: string) => [...TELEFONES.flatMap((t) => [`auth_sms_ultimo:${company}:${t}`, `auth_sms_limite:${company}:${t}`])];
  const limparRedis = async () => {
    for (const k of [...chavesRedis(A), ...chavesRedis(B)]) await client.del(k);
    const codigos = await client.keys(`servicos_celular*:${A}:*`);
    for (const k of codigos) await client.del(k);
  };
  const ultimoCodigo = () => enviados[enviados.length - 1].mensagem.match(/(\d{6})$/)![1];

  async function limparBanco() {
    await dataSource.query(`DELETE FROM servico_pessoas WHERE company_uuid IN ($1, $2)`, [A, B]);
    const ids = (await dataSource.query(`SELECT uuid FROM auth_users WHERE name = $1`, [NOME_USER])).map((l: any) => l.uuid);
    await dataSource.query(`DELETE FROM auth_users_companies WHERE user_uuid = ANY($1)`, [ids]);
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [ids]);
  }

  /** Usuário com vínculo na empresa e pessoa (sem telefone, como quem entrou pelo Google, ou com o telefone dado). */
  async function novaPessoa(
    opcoes: { company?: string; telefone?: string | null; phoneUsuario?: string | null; semPessoa?: boolean } = {},
  ): Promise<PessoaServico & { userUuid: string }> {
    const company = opcoes.company ?? A;
    const user = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, $2, $3)`, [user, NOME_USER, opcoes.phoneUsuario ?? null]);
    await dataSource.query(
      `INSERT INTO auth_users_companies (uuid, user_uuid, company_uuid, is_accepted, roles) VALUES ($1, $2, $3, true, '["usuario-externo"]')`,
      [randomUUID(), user, company],
    );
    if (opcoes.semPessoa) return { userUuid: user } as any;
    await dataSource.query(
      `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, eh_cliente) VALUES ($1, $2, $3, 'PF', 'Fulano', $4, true)`,
      [randomUUID(), company, user, opcoes.telefone ?? null],
    );
    return (await pessoas.porUsuario(company, user))!;
  }

  const gravado = async (p: PessoaServico) => {
    const [l] = await dataSource.query(
      `SELECT pe.telefone, u.phone FROM servico_pessoas pe JOIN auth_users u ON u.uuid = pe.user_uuid WHERE pe.uuid = $1`,
      [p.uuid],
    );
    return { telefone: l.telefone, phone: l.phone };
  };

  beforeAll(async () => {
    await dataSource.initialize();
    client = (await createClient({ url: process.env.REDIS_URL }).connect()) as RedisClientType;
    hub = new ConnectionHub({ database: dataSource, cache: new ConnectionCacheRedis(client) });
    pessoas = new PessoasRepository(hub);
    repo = new ConfirmarCelularRepository(hub);
    codigoRepo = new GenerateTokenAuthenticationRandomCodeRepository(hub);
    codigoRepo.buscarNomeApp = async () => "Meu App";
    codigoRepo.enviarSms = async (companyUuid: string, telefone: string, mensagem: string) => {
      if (falharEnvio) throw new Error("gateway fora");
      enviados.push({ companyUuid, telefone, mensagem });
    };
    usecase = new ConfirmarCelularUsecase(repo, codigoRepo, hub.cache!);
    for (const [id, tenant] of [
      [A, "test-serv-celular-a"],
      [B, "test-serv-celular-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Celular', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await limparBanco();
  });

  beforeEach(limparRedis);
  afterEach(async () => {
    enviados.length = 0;
    falharEnvio = false;
    await limparBanco();
  });

  afterAll(async () => {
    await limparRedis();
    await limparBanco();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await client.quit();
    await dataSource.destroy();
  });

  describe("pedir", () => {
    test("normaliza, envia SMS com código de 6 dígitos e devolve o número mascarado; código no Redis por pessoa com TTL de 600 s", async () => {
      const p = await novaPessoa();
      expect(await usecase.pedir(A, p, "+55 (99) 98810-0001")).toEqual({ telefone: "(99) 9****-0001" });
      expect(enviados).toHaveLength(1);
      expect(enviados[0].companyUuid).toBe(A);
      expect(enviados[0].telefone).toBe(TEL(1));
      expect(enviados[0].mensagem).toMatch(/^Meu App: seu código para confirmar o celular é \d{6}$/);
      const chave = `servicos_celular:${A}:${p.uuid}`;
      expect(await client.hGet(chave, "telefone")).toBe(TEL(1));
      const ttl = await client.ttl(chave);
      expect(ttl).toBeGreaterThan(590);
      expect(ttl).toBeLessThanOrEqual(600);
    });

    test("celular inválido → 400, sem SMS", async () => {
      const p = await novaPessoa();
      expect(await erro(() => usecase.pedir(A, p, "123"))).toEqual({ status: 400, message: "Celular inválido" });
      expect(await erro(() => usecase.pedir(A, p, undefined as any))).toEqual({ status: 400, message: "Celular inválido" });
      expect(enviados).toHaveLength(0);
    });

    test("número de outra pessoa da empresa → 409, sem SMS", async () => {
      await novaPessoa({ telefone: TEL(2) });
      const p = await novaPessoa();
      expect(await erro(() => usecase.pedir(A, p, TEL(2)))).toEqual({ status: 409, message: MSG_TEM_CADASTRO });
      expect(enviados).toHaveLength(0);
    });

    test("número de auth_users vinculado à empresa (mesmo com máscara ou 55) → 409, sem SMS", async () => {
      await novaPessoa({ phoneUsuario: `+55 (99) 98810-0003`, semPessoa: true });
      const p = await novaPessoa();
      expect(await erro(() => usecase.pedir(A, p, TEL(3)))).toEqual({ status: 409, message: MSG_TEM_CADASTRO });
      expect(enviados).toHaveLength(0);
    });

    test("número usado só em outra empresa → pode", async () => {
      await novaPessoa({ company: B, telefone: TEL(4), phoneUsuario: TEL(4) });
      const p = await novaPessoa();
      await usecase.pedir(A, p, TEL(4));
      expect(enviados).toHaveLength(1);
    });

    test("pedir duas vezes em menos de 60 s → 429 do limite de SMS, um SMS só", async () => {
      const p = await novaPessoa();
      await usecase.pedir(A, p, TEL(5));
      expect(await erro(() => usecase.pedir(A, p, TEL(5)))).toEqual({ status: 429, message: "Aguarde para pedir um novo código" });
      expect(enviados).toHaveLength(1);
    });

    test("falha no envio: libera a reserva e descarta o código", async () => {
      const p = await novaPessoa();
      falharEnvio = true;
      expect(await erro(() => usecase.pedir(A, p, TEL(6)))).not.toBeNull();
      expect(await client.exists(`servicos_celular:${A}:${p.uuid}`)).toBe(0);
      expect(await client.exists(`auth_sms_ultimo:${A}:${TEL(6)}`)).toBe(0);
      falharEnvio = false;
      await usecase.pedir(A, p, TEL(6));
      expect(enviados).toHaveLength(1);
    });

    test("limite por pessoa: 5 pedidos por hora mesmo trocando de número; o 6º → 429 sem SMS", async () => {
      const p = await novaPessoa();
      for (let i = 0; i < 5; i++) await usecase.pedir(A, p, TEL(20 + i));
      expect(await erro(() => usecase.pedir(A, p, TEL(25)))).toEqual({ status: 429, message: MSG_MUITAS });
      expect(enviados).toHaveLength(5);
      const ttl = await client.ttl(`servicos_celular_pedidos:${A}:${p.uuid}`);
      expect(ttl).toBeGreaterThan(3590);
      expect(ttl).toBeLessThanOrEqual(3600);
      // Outra pessoa não é afetada.
      await usecase.pedir(A, await novaPessoa(), TEL(26));
      expect(enviados).toHaveLength(6);
    });

    test("limite por pessoa em rajada: 8 pedidos paralelos para números diferentes → só 5 SMS", async () => {
      const p = await novaPessoa();
      const r = await Promise.all(Array.from({ length: 8 }, (_, i) => erro(() => usecase.pedir(A, p, TEL(30 + i)))));
      expect(r.filter((x) => x === null)).toHaveLength(5);
      expect(r.filter((x) => x?.status === 429)).toHaveLength(3);
      expect(enviados).toHaveLength(5);
    });

    test("limite por número em rajada: 6 pedidos paralelos de pessoas diferentes ao mesmo número → 1 SMS", async () => {
      const ps = await Promise.all(Array.from({ length: 6 }, () => novaPessoa()));
      const r = await Promise.all(ps.map((p) => erro(() => usecase.pedir(A, p, TEL(38)))));
      expect(r.filter((x) => x === null)).toHaveLength(1);
      expect(enviados).toHaveLength(1);
    });

    test("quem já tem celular → 409 'Seu celular já está confirmado', sem SMS", async () => {
      const p = await novaPessoa({ telefone: TEL(7), phoneUsuario: TEL(7) });
      expect(await erro(() => usecase.pedir(A, p, TEL(8)))).toEqual({ status: 409, message: MSG_JA_CONFIRMADO });
      expect(enviados).toHaveLength(0);
    });
  });

  describe("confirmar", () => {
    test("código certo grava servico_pessoas.telefone e auth_users.phone normalizados; o login por SMS passa a achar o usuário", async () => {
      const p = await novaPessoa();
      await usecase.pedir(A, p, "(99) 98810-0009");
      const { pessoa } = await usecase.confirmar(A, p, ultimoCodigo());
      expect(pessoa.telefone).toBe(TEL(9));
      expect(await gravado(p)).toEqual({ telefone: TEL(9), phone: TEL(9) });
      expect((await codigoRepo.buscarUsuarioPorTelefone(A, TEL(9)))?.uuid).toBe(p.userUuid);
      expect(await client.exists(`servicos_celular:${A}:${p.uuid}`)).toBe(0);
      // Depois de confirmado, o código não serve de novo.
      expect(await erro(() => usecase.confirmar(A, pessoa, ultimoCodigo()))).toEqual({ status: 409, message: MSG_JA_CONFIRMADO });
    });

    test("conta que já tem auth_users.phone: confirmar outro número grava só em servico_pessoas; o telefone de login não muda", async () => {
      const p = await novaPessoa({ phoneUsuario: TEL(31) });
      await usecase.pedir(A, p, TEL(32));
      await usecase.confirmar(A, p, ultimoCodigo());
      expect(await gravado(p)).toEqual({ telefone: TEL(32), phone: TEL(31) });
    });

    test("conta com auth_users.phone vazio ('') recebe o número confirmado", async () => {
      const p = await novaPessoa({ phoneUsuario: "" });
      await usecase.pedir(A, p, TEL(33));
      await usecase.confirmar(A, p, ultimoCodigo());
      expect(await gravado(p)).toEqual({ telefone: TEL(33), phone: TEL(33) });
    });

    test("sem pedido (ou expirado) → 400", async () => {
      const p = await novaPessoa();
      expect(await erro(() => usecase.confirmar(A, p, "123456"))).toEqual({ status: 400, message: MSG_INVALIDO });
    });

    test("o código é da pessoa: outra pessoa não usa", async () => {
      const p = await novaPessoa();
      const outra = await novaPessoa();
      await usecase.pedir(A, p, TEL(10));
      expect(await erro(() => usecase.confirmar(A, outra, ultimoCodigo()))).toEqual({ status: 400, message: MSG_INVALIDO });
      expect(await gravado(outra)).toEqual({ telefone: null, phone: null });
    });

    test("4 erros ainda deixam o certo passar (contador lido do Redis como número)", async () => {
      const p = await novaPessoa();
      await usecase.pedir(A, p, TEL(11));
      const certo = ultimoCodigo();
      const errado = certo === "000000" ? "111111" : "000000";
      for (let i = 0; i < 4; i++) expect(await erro(() => usecase.confirmar(A, p, errado))).toEqual({ status: 400, message: MSG_INVALIDO });
      expect(await client.hGet(`servicos_celular:${A}:${p.uuid}`, "tentativas")).toBe("4");
      await usecase.confirmar(A, p, certo);
      expect((await gravado(p)).telefone).toBe(TEL(11));
    });

    test("5 erros descartam o código: o certo passa a ser recusado", async () => {
      const p = await novaPessoa();
      await usecase.pedir(A, p, TEL(12));
      const certo = ultimoCodigo();
      const errado = certo === "000000" ? "111111" : "000000";
      for (let i = 0; i < 5; i++) expect(await erro(() => usecase.confirmar(A, p, errado))).toEqual({ status: 400, message: MSG_INVALIDO });
      expect(await client.exists(`servicos_celular:${A}:${p.uuid}`)).toBe(0);
      expect(await erro(() => usecase.confirmar(A, p, certo))).toEqual({ status: 400, message: MSG_INVALIDO });
      expect(await gravado(p)).toEqual({ telefone: null, phone: null });
    });

    test("rajada de 10 erros em paralelo: descarta o código depois de 5 e o certo passa a falhar", async () => {
      const p = await novaPessoa();
      await usecase.pedir(A, p, TEL(39));
      const certo = ultimoCodigo();
      const errado = certo === "000000" ? "111111" : "000000";
      const r = await Promise.all(Array.from({ length: 10 }, () => erro(() => usecase.confirmar(A, p, errado))));
      expect(r.every((x) => x?.status === 400 && x.message === MSG_INVALIDO)).toBe(true);
      expect(await client.hGet(`servicos_celular:${A}:${p.uuid}`, "code")).toBeNull();
      expect(await erro(() => usecase.confirmar(A, p, certo))).toEqual({ status: 400, message: MSG_INVALIDO });
      expect(await gravado(p)).toEqual({ telefone: null, phone: null });
    });

    test("rajada com o código certo no meio de muitos errados: no máximo 5 palpites são conferidos", async () => {
      const p = await novaPessoa();
      await usecase.pedir(A, p, TEL(40));
      const certo = ultimoCodigo();
      const errado = certo === "000000" ? "111111" : "000000";
      // 20 errados disparados antes do certo: o certo chega como 21º palpite e não pode ser conferido.
      const palpites = [...Array.from({ length: 20 }, () => errado), certo];
      await Promise.all(palpites.map((c) => erro(() => usecase.confirmar(A, p, c))));
      expect(await gravado(p)).toEqual({ telefone: null, phone: null });
    });

    test("erro não renova a validade do código", async () => {
      const p = await novaPessoa();
      await usecase.pedir(A, p, TEL(37));
      const chave = `servicos_celular:${A}:${p.uuid}`;
      await client.expire(chave, 100);
      const errado = ultimoCodigo() === "000000" ? "111111" : "000000";
      await erro(() => usecase.confirmar(A, p, errado));
      expect(await client.ttl(chave)).toBeLessThanOrEqual(100);
      expect(await client.hGet(chave, "tentativas")).toBe("1");
    });

    test("corrida: outra pessoa da empresa ocupa o número entre pedir e confirmar → 409, nada gravado", async () => {
      const p = await novaPessoa();
      await usecase.pedir(A, p, TEL(13));
      await novaPessoa({ telefone: TEL(13) });
      expect(await erro(() => usecase.confirmar(A, p, ultimoCodigo()))).toEqual({ status: 409, message: MSG_TEM_CADASTRO });
      expect(await gravado(p)).toEqual({ telefone: null, phone: null });
    });

    test("corrida: usuário vinculado à empresa passa a usar o número → 409, nada gravado", async () => {
      const p = await novaPessoa();
      await usecase.pedir(A, p, TEL(14));
      await novaPessoa({ phoneUsuario: TEL(14), semPessoa: true });
      expect(await erro(() => usecase.confirmar(A, p, ultimoCodigo()))).toEqual({ status: 409, message: MSG_TEM_CADASTRO });
      expect(await gravado(p)).toEqual({ telefone: null, phone: null });
    });

    test("repositório: violação do índice único (corrida no commit) → 409 e auth_users.phone não muda", async () => {
      const p = await novaPessoa();
      await novaPessoa({ telefone: TEL(15) });
      expect(await erro(() => repo.gravar(A, p.uuid, p.userUuid, TEL(15)))).toEqual({ status: 409, message: MSG_TEM_CADASTRO });
      expect(await gravado(p)).toEqual({ telefone: null, phone: null });
    });

    test("repositório: pessoa que ganhou telefone no meio do caminho → 409 'já confirmado', nada muda", async () => {
      const p = await novaPessoa();
      await dataSource.query(`UPDATE servico_pessoas SET telefone = $2 WHERE uuid = $1`, [p.uuid, TEL(16)]);
      expect(await erro(() => repo.gravar(A, p.uuid, p.userUuid, TEL(17)))).toEqual({ status: 409, message: MSG_JA_CONFIRMADO });
      expect(await gravado(p)).toEqual({ telefone: TEL(16), phone: null });
    });
  });
});
