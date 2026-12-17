import * as sinon from "sinon";
import { Vonage } from "@vonage/server-sdk";
import { EnviarSmsUsecase } from "../sms/enviarSms.usecase";
import { EnviarSmsRepository } from "../sms/enviarSmsRepository";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ApiError } from "src/@modules/shared/apiError";

jest.mock("@vonage/server-sdk", () => ({ Vonage: jest.fn() }));
jest.mock("@vonage/messages", () => ({ Channels: { SMS: "sms" } }));

const empresa = "b1c0a1f0-0000-4000-8000-0000000000e1";

function hubComGateway(row: any) {
  return new ConnectionHub({ database: { query: sinon.stub().resolves(row ? [row] : []) } as any });
}

describe("EnviarSmsUsecase", () => {
  let send: jest.Mock;
  beforeEach(() => {
    send = jest.fn().mockResolvedValue({});
    (Vonage as unknown as jest.Mock).mockReset().mockImplementation(() => ({ messages: { send } }));
    process.env.NOTIFICACAO_VONAGE_APIKEY = "env-key";
    process.env.NOTIFICACAO_VONAGE_APISECRET = "env-secret";
  });

  test("usa as credenciais do gateway da empresa", async () => {
    const hub = hubComGateway({ usuario: "k-empresa", senha: "s-empresa", meta: { remetente: "MeuApp" } });
    await new EnviarSmsUsecase(new EnviarSmsRepository(hub)).execute({ companyUuid: empresa, destinatario: "65999998888", mensagem: "oi" });

    expect(Vonage).toHaveBeenCalledWith({ apiKey: "k-empresa", apiSecret: "s-empresa" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ from: "MeuApp", to: "5565999998888", text: "oi" }));
    const [sql, params] = (hub.database!.query as sinon.SinonStub).firstCall.args;
    expect(sql).toContain("status = 'ativo'");
    expect(params).toEqual([empresa]);
  });

  test("sem gateway da empresa usa as credenciais do ambiente", async () => {
    await new EnviarSmsUsecase(new EnviarSmsRepository(hubComGateway(null))).execute({
      companyUuid: empresa,
      destinatario: "65999998888",
      mensagem: "oi",
    });

    expect(Vonage).toHaveBeenCalledWith({ apiKey: "env-key", apiSecret: "env-secret" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ from: "Vonage APIs" }));
  });

  test("erro do Vonage vira ApiError 502", async () => {
    send.mockRejectedValue(new Error("boom"));
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const promessa = new EnviarSmsUsecase(new EnviarSmsRepository(hubComGateway(null))).execute({
      companyUuid: empresa,
      destinatario: "65999998888",
      mensagem: "oi",
    });
    await expect(promessa).rejects.toMatchObject({ message: "Falha ao enviar SMS", statusCode: 502 });
    await expect(promessa).rejects.toBeInstanceOf(ApiError);
  });

  test("DDD 55 recebe o prefixo do país; número com 55 de país não é duplicado", async () => {
    const usecase = new EnviarSmsUsecase(new EnviarSmsRepository(hubComGateway(null)));
    await usecase.execute({ companyUuid: empresa, destinatario: "55999998888", mensagem: "oi" });
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ to: "5555999998888" }));
    await usecase.execute({ companyUuid: empresa, destinatario: "5565999998888", mensagem: "oi" });
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ to: "5565999998888" }));
  });
});
