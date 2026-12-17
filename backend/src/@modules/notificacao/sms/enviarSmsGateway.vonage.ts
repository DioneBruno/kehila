import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { Vonage } from "@vonage/server-sdk";
import { Channels } from "@vonage/messages";
import { ApiError } from "src/@modules/shared/apiError";
import { MensagemEntity } from "./mensagem.entity";

export type CredenciaisVonage = {
  apiKey: string;
  apiSecret: string;
  remetente?: string;
};

export class EnviarSmsGatewayVonage {
  constructor(
    readonly connectionHub: ConnectionHub,
    readonly credenciais?: CredenciaisVonage,
  ) {}

  async enviar(mensagem: MensagemEntity): Promise<void> {
    const vonage = new Vonage({
      apiKey: this.credenciais?.apiKey ?? process.env.NOTIFICACAO_VONAGE_APIKEY,
      apiSecret: this.credenciais?.apiSecret ?? process.env.NOTIFICACAO_VONAGE_APISECRET,
    });

    try {
      await vonage.messages.send({
        from: this.credenciais?.remetente ?? "Vonage APIs",
        messageType: "text",
        channel: Channels.SMS,
        text: mensagem.mensagem(),
        to: mensagem.destinatario(),
      });
    } catch (error) {
      console.error("Erro ao enviar SMS", error);
      throw new ApiError("Falha ao enviar SMS", 502);
    }
  }
}
