import { ServicosNotificador } from "../eventos/servicosEventos";
import { EmailAgrupado } from "./emailAgrupado";
import { MensagemGravada } from "./conversas.repository";

/** Depois de gravar a mensagem: avisa o outro lado pelo socket e, se ele não está online, por e-mail agrupado. Nunca lança. */
export class NotificarMensagem {
  constructor(
    private readonly notificador: ServicosNotificador,
    private readonly email: EmailAgrupado,
  ) {}

  async execute(companyUuid: string, m: MensagemGravada): Promise<void> {
    try {
      this.notificador.emitirParaPessoa(companyUuid, m.destinatarioUuid, "mensagem:nova", { conversaUuid: m.conversaUuid, mensagemUuid: m.mensagemUuid });
      if (this.notificador.estaOnline(companyUuid, m.destinatarioUuid)) return;
    } catch (e: any) {
      console.error("[servicos] falha ao emitir mensagem:nova", e?.message ?? e);
    }
    await this.email.enviar(companyUuid, m.conversaUuid, m.destinatarioUuid, m.tituloPedido);
  }
}
