import { EnviarSmsRepository } from "./enviarSmsRepository";
import { MensagemEntity } from "./mensagem.entity";

export type EnviarSmsInput = {
  companyUuid: string;
  destinatario: string;
  mensagem: string;
};

export class EnviarSmsUsecase {
  constructor(readonly repo: EnviarSmsRepository) {}

  async execute(input: EnviarSmsInput): Promise<void> {
    const mensagem = new MensagemEntity({
      companyUuid: input.companyUuid,
      destinatario: input.destinatario,
      mensagem: input.mensagem,
    });
    const gateway = await this.repo.buscarGateway(mensagem);
    await gateway.enviar(mensagem);
  }
}
