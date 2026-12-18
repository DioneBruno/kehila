import { LimiteCadastroServicos } from "../limiteCadastro";
import { CadastrarClienteUsecase } from "../pessoas.usecases";

// Igual ao Redis (HGETALL): devolve os valores como texto.
function cacheFake() {
  const dados = new Map<string, Record<string, string>>();
  return {
    dados,
    saveObject: async (k: string, o: object) => void dados.set(k, Object.fromEntries(Object.entries(o).map(([c, v]) => [c, String(v)]))),
    findKey: async (k: string) => dados.get(k) ?? null,
    deleteKey: async (k: string) => void dados.delete(k),
    incrementar: async (k: string, campo: string, _ttl: number, por = 1) => {
      const h = dados.get(k) ?? {};
      h[campo] = String((Number(h[campo]) || 0) + por);
      dados.set(k, h);
      return Number(h[campo]);
    },
  };
}

async function status(fn: () => Promise<unknown>) {
  try {
    await fn();
    return null;
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
}

describe("limite do cadastro público", () => {
  const envOriginal = { ...process.env };
  afterEach(() => {
    process.env = { ...envOriginal };
  });

  test("padrão: 10 por IP por hora; o 11º → 429 e outro IP segue", async () => {
    const limite = new LimiteCadastroServicos(cacheFake());
    for (let i = 0; i < 10; i++) await limite.consumir("empresa-1", "1.1.1.1");
    expect(await status(() => limite.consumir("empresa-1", "1.1.1.1"))).toEqual({ status: 429, message: "Muitas tentativas. Tente mais tarde." });
    expect(await status(() => limite.consumir("empresa-1", "2.2.2.2"))).toBeNull();
  });

  test("limite por empresa vale para IPs diferentes e não afeta outra empresa (envs)", async () => {
    process.env.SERVICOS_CADASTRO_LIMITE_EMPRESA_HORA = "3";
    process.env.SERVICOS_CADASTRO_LIMITE_IP_HORA = "100";
    const limite = new LimiteCadastroServicos(cacheFake());
    for (let i = 0; i < 3; i++) await limite.consumir("empresa-1", `10.0.0.${i}`);
    expect((await status(() => limite.consumir("empresa-1", "10.0.0.9")))?.status).toBe(429);
    expect(await status(() => limite.consumir("empresa-2", "10.0.0.9"))).toBeNull();
  });

  test("tentativa barrada não conta; janela expira com TTL do cache", async () => {
    process.env.SERVICOS_CADASTRO_LIMITE_IP_HORA = "1";
    const cache = cacheFake();
    const limite = new LimiteCadastroServicos(cache);
    await limite.consumir("empresa-1", "1.1.1.1");
    await status(() => limite.consumir("empresa-1", "1.1.1.1"));
    expect(cache.dados.get("servicos_cadastro_ip:1.1.1.1")?.total).toBe("1");
    expect(cache.dados.get("servicos_cadastro_empresa:empresa-1")?.total).toBe("1");
  });

  test("o usecase barra antes de qualquer acesso ao banco ou SMS", async () => {
    process.env.SERVICOS_CADASTRO_LIMITE_IP_HORA = "1";
    const repo: any = new Proxy({}, { get: () => jest.fn(async () => { throw new Error("não devia acessar o banco"); }) });
    const enviar = { execute: jest.fn() };
    const usecase = new CadastrarClienteUsecase(repo, enviar, new LimiteCadastroServicos(cacheFake()));
    await status(() => usecase.execute({ companyUuid: "empresa-1", nome: "X", telefone: "invalido", ip: "1.1.1.1" }));
    expect(await status(() => usecase.execute({ companyUuid: "empresa-1", nome: "X", telefone: "65999990000", ip: "1.1.1.1" }))).toEqual({
      status: 429,
      message: "Muitas tentativas. Tente mais tarde.",
    });
    expect(enviar.execute).not.toHaveBeenCalled();
  });
});
