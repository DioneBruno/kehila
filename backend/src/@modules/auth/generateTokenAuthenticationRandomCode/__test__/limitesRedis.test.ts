require("dotenv").config();
jest.mock("src/@modules/notificacao/sms/enviarSmsRepository", () => ({ EnviarSmsRepository: class {} }));
import { createClient, RedisClientType } from "redis";
import { ConnectionCacheRedis } from "src/@infra/cache/cacheConnection.redis";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { LimiteCadastroServicos } from "src/@modules/servicos/pessoas/limiteCadastro";
import { GenerateTokenAuthenticationRandomCodeRepository } from "../generateTokenAuthenticationRandomCodeRepository";

// Contadores no Redis real: o HGETALL devolve texto, então os contadores precisam ser lidos como número.
const EMPRESA = "b0e90000-0000-4000-8000-000000000001";
const TELEFONE = "99988009901";
const IP = "203.0.113.77";

async function status(fn: () => Promise<unknown>) {
  try {
    await fn();
    return null;
  } catch (e: any) {
    return e.statusCode;
  }
}

describe("contadores no Redis real", () => {
  let client: RedisClientType;
  let cache: ConnectionCacheRedis;
  const chaves = [
    `auth_sms_ultimo:${EMPRESA}:${TELEFONE}`,
    `auth_sms_limite:${EMPRESA}:${TELEFONE}`,
    `auth_random_code:${EMPRESA}:${TELEFONE}`,
    `servicos_cadastro_ip:${IP}`,
    `servicos_cadastro_empresa:${EMPRESA}`,
  ];
  const limpar = () => Promise.all(chaves.map((k) => client.del(k)));

  beforeAll(async () => {
    client = (await createClient({ url: process.env.REDIS_URL }).connect()) as RedisClientType;
    cache = new ConnectionCacheRedis(client);
  });
  beforeEach(limpar);
  afterAll(async () => {
    await limpar();
    await client.quit();
  });

  test("SMS: 5 por hora passam (pulando o intervalo de 60 s), o 6º dá 429 e a janela tem TTL perto de 3600 s", async () => {
    const repo = new GenerateTokenAuthenticationRandomCodeRepository(new ConnectionHub({ cache }));
    for (let i = 0; i < 5; i++) {
      await client.del(`auth_sms_ultimo:${EMPRESA}:${TELEFONE}`);
      expect(await status(() => repo.reservarEnvioSms(EMPRESA, TELEFONE))).toBeNull();
    }
    expect(await client.hGet(`auth_sms_limite:${EMPRESA}:${TELEFONE}`, "total")).toBe("5");
    await client.del(`auth_sms_ultimo:${EMPRESA}:${TELEFONE}`);
    expect(await status(() => repo.reservarEnvioSms(EMPRESA, TELEFONE))).toBe(429);
    const ttl = await client.ttl(`auth_sms_limite:${EMPRESA}:${TELEFONE}`);
    expect(ttl).toBeGreaterThan(3590);
    expect(ttl).toBeLessThanOrEqual(3600);

    // Desfazer a reserva devolve uma tentativa (número, não texto) e mantém a janela.
    await repo.liberarReservaSms(EMPRESA, TELEFONE);
    expect(await client.hGet(`auth_sms_limite:${EMPRESA}:${TELEFONE}`, "total")).toBe("4");
    expect(await client.ttl(`auth_sms_limite:${EMPRESA}:${TELEFONE}`)).toBeGreaterThan(3590);
    expect(await status(() => repo.reservarEnvioSms(EMPRESA, TELEFONE))).toBeNull();
  });

  test("código: cada palpite conta de forma atômica (número) e não renova a validade", async () => {
    const repo = new GenerateTokenAuthenticationRandomCodeRepository(new ConnectionHub({ cache }));
    await repo.salvarCodigoNoCache(EMPRESA, TELEFONE, "123456", "user-teste");
    expect(await client.hGet(`auth_random_code:${EMPRESA}:${TELEFONE}`, "tentativas")).toBe("0");
    await client.expire(`auth_random_code:${EMPRESA}:${TELEFONE}`, 100);
    for (let i = 1; i <= 3; i++) expect(await repo.contarTentativa(EMPRESA, TELEFONE)).toBe(i);
    expect((await repo.buscarCodigoNoCache(EMPRESA, TELEFONE))?.tentativas).toBe(3);
    expect(await client.ttl(`auth_random_code:${EMPRESA}:${TELEFONE}`)).toBeLessThanOrEqual(100);
    // Em rajada, cada palpite recebe um número diferente.
    const ns = await Promise.all(Array.from({ length: 10 }, () => repo.contarTentativa(EMPRESA, TELEFONE)));
    expect([...ns].sort((a, b) => a - b)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  test("SMS em rajada: 10 reservas paralelas para o mesmo número → só 1 passa", async () => {
    const repo = new GenerateTokenAuthenticationRandomCodeRepository(new ConnectionHub({ cache }));
    const r = await Promise.all(Array.from({ length: 10 }, () => status(() => repo.reservarEnvioSms(EMPRESA, TELEFONE))));
    expect(r.filter((x) => x === null)).toHaveLength(1);
    expect(r.filter((x) => x === 429)).toHaveLength(9);
    expect(await client.hGet(`auth_sms_limite:${EMPRESA}:${TELEFONE}`, "total")).toBe("1");
  });

  test("cadastro público (B3): 10 por IP passam, o 11º dá 429 e a janela tem TTL perto de 3600 s", async () => {
    const limite = new LimiteCadastroServicos(cache);
    for (let i = 0; i < 10; i++) expect(await status(() => limite.consumir(EMPRESA, IP))).toBeNull();
    expect(await status(() => limite.consumir(EMPRESA, IP))).toBe(429);
    expect(await client.hGet(`servicos_cadastro_ip:${IP}`, "total")).toBe("10");
    const ttl = await client.ttl(`servicos_cadastro_ip:${IP}`);
    expect(ttl).toBeGreaterThan(3590);
    expect(ttl).toBeLessThanOrEqual(3600);
  });
});
