import { EnviarCodigoValidadorUsecase } from "../enviarCodigoValidador.usecase";
import { GerarTokenAuthenticationUsecase } from "../gerarTokenAuthentication.usecase";
import { GenerateTokenAuthenticationRandomCodeRepository } from "../generateTokenAuthenticationRandomCodeRepository";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

// O repositório importa o SMS (vonage, ESM que o jest não carrega); aqui o envio é sempre substituído.
jest.mock("src/@modules/notificacao/sms/enviarSmsRepository", () => ({ EnviarSmsRepository: class {} }));

const empresa = "b1c0a1f0-0000-4000-8000-0000000000e2";
const usuario = { uuid: "u1", email: "maria@x.com", phone: "65999998888" };

function cacheFake() {
  const dados = new Map<string, any>();
  return {
    dados,
    saveObject: async (k: string, v: object) => void dados.set(k, v),
    findKey: async (k: string) => dados.get(k) ?? null,
    deleteKey: async (k: string) => void dados.delete(k),
    incrementar: async (k: string, campo: string, _ttl: number, por = 1) => {
      const h = dados.get(k) ?? {};
      h[campo] = (Number(h[campo]) || 0) + por;
      dados.set(k, h);
      return h[campo];
    },
  };
}

function montar(temServicos: boolean) {
  const cache = cacheFake();
  const database = { query: jest.fn().mockResolvedValue([]) };
  const repo = new GenerateTokenAuthenticationRandomCodeRepository(new ConnectionHub({ cache: cache as any, database: database as any }));
  repo.empresaTemModuloServicos = jest.fn(async () => temServicos);
  repo.buscarNomeApp = jest.fn(async () => "Meu App");
  repo.buscarUsuarioPorTelefone = jest.fn(async (_c: string, t: string) => (t === "65999998888" ? usuario : null));
  repo.buscarUsuarioPorUsername = jest.fn(async (_c: string, u: string) => (u === "65999998888" || u === "fulano" || u === "12345678909" ? usuario : null));
  repo.enviarSms = jest.fn(async () => undefined);
  repo.enviarEmail = jest.fn(async () => undefined);
  repo.gerarTokenAuthentication = jest.fn(async () => ({ token: "tk" }) as any);
  return { repo, cache };
}

describe("código de acesso por SMS", () => {
  test("empresa com servicos e telefone: envia SMS e não e-mail", async () => {
    const { repo } = montar(true);
    const out = await new EnviarCodigoValidadorUsecase(repo).execute({ companyUuid: empresa, username: "(65) 99999-8888" });

    expect(repo.buscarUsuarioPorTelefone).toHaveBeenCalledWith(empresa, "65999998888");
    expect(repo.enviarEmail).not.toHaveBeenCalled();
    const [c, tel, msg] = (repo.enviarSms as jest.Mock).mock.calls[0];
    expect([c, tel]).toEqual([empresa, "65999998888"]);
    expect(msg).toMatch(/^Meu App: seu código de acesso é \d{6}$/);
    expect((out as any).code).toBeUndefined();
  });

  test("empresa sem servicos: continua por e-mail", async () => {
    const { repo } = montar(false);
    await new EnviarCodigoValidadorUsecase(repo).execute({ companyUuid: empresa, username: "65999998888" });
    expect(repo.buscarUsuarioPorUsername).toHaveBeenCalledWith(empresa, "65999998888");
    expect(repo.enviarSms).not.toHaveBeenCalled();
    expect(repo.enviarEmail).toHaveBeenCalledTimes(1);
  });

  test("username que não é telefone, mesmo com servicos, vai por e-mail", async () => {
    const { repo } = montar(true);
    await new EnviarCodigoValidadorUsecase(repo).execute({ companyUuid: empresa, username: "fulano" });
    expect(repo.enviarSms).not.toHaveBeenCalled();
    expect(repo.enviarEmail).toHaveBeenCalledTimes(1);
  });

  test("segundo pedido em menos de 60 s retorna 429", async () => {
    const { repo } = montar(true);
    const usecase = new EnviarCodigoValidadorUsecase(repo);
    await usecase.execute({ companyUuid: empresa, username: "65999998888" });
    await expect(usecase.execute({ companyUuid: empresa, username: "65999998888" })).rejects.toMatchObject({
      message: "Aguarde para pedir um novo código",
      statusCode: 429,
    });
    expect(repo.enviarSms).toHaveBeenCalledTimes(1);
  });

  test("sexto pedido na mesma hora retorna 429", async () => {
    const { repo, cache } = montar(true);
    const usecase = new EnviarCodigoValidadorUsecase(repo);
    for (let i = 0; i < 5; i++) {
      await usecase.execute({ companyUuid: empresa, username: "65999998888" });
      cache.dados.delete(`auth_sms_ultimo:${empresa}:65999998888`); // simula os 60 s passando
    }
    await expect(usecase.execute({ companyUuid: empresa, username: "65999998888" })).rejects.toMatchObject({ statusCode: 429 });
    expect(repo.enviarSms).toHaveBeenCalledTimes(5);
  });

  test("código enviado por SMS é validado com o username mascarado", async () => {
    const { repo } = montar(true);
    await new EnviarCodigoValidadorUsecase(repo).execute({ companyUuid: empresa, username: "65999998888" });
    const codigo = (repo.enviarSms as jest.Mock).mock.calls[0][2].slice(-6);

    const out = await new GerarTokenAuthenticationUsecase(repo).execute({ companyUuid: empresa, username: "(65) 99999-8888", code: codigo });
    expect(out).toEqual({ token: "tk" });
    expect(await repo.buscarCodigoNoCache(empresa, "65999998888")).toBeNull();
  });

  test("CPF de 11 dígitos que não é telefone de ninguém não recebe SMS: cai no e-mail", async () => {
    const { repo } = montar(true);
    await new EnviarCodigoValidadorUsecase(repo).execute({ companyUuid: empresa, username: "12345678909" });
    expect(repo.buscarUsuarioPorTelefone).toHaveBeenCalledWith(empresa, "12345678909");
    expect(repo.enviarSms).not.toHaveBeenCalled();
    expect(repo.enviarEmail).toHaveBeenCalledTimes(1);
  });

  test("falha do gateway libera o limite e remove o código, e o erro é repassado", async () => {
    const { repo, cache } = montar(true);
    (repo.enviarSms as jest.Mock).mockRejectedValueOnce(new ApiError("Falha ao enviar SMS", 502));
    const usecase = new EnviarCodigoValidadorUsecase(repo);
    await expect(usecase.execute({ companyUuid: empresa, username: "65999998888" })).rejects.toMatchObject({ statusCode: 502 });

    expect(await repo.buscarCodigoNoCache(empresa, "65999998888")).toBeNull();
    expect(cache.dados.has(`auth_sms_ultimo:${empresa}:65999998888`)).toBe(false);
    expect(cache.dados.has(`auth_sms_limite:${empresa}:65999998888`)).toBe(false);
    await expect(usecase.execute({ companyUuid: empresa, username: "65999998888" })).resolves.toBeDefined();
  });
});
