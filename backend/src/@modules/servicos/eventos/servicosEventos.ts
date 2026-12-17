export type EventoServicos = "mensagem:nova" | "conversa:atualizada" | "pedido:atualizado" | "pedido:liberado";

/** Avisa quem está com o app aberto. O REST é a fonte da verdade; o evento só diz que algo mudou. */
export interface ServicosNotificador {
  emitirParaPessoa(companyUuid: string, pessoaUuid: string, evento: EventoServicos, dados: object): void;
  estaOnline(companyUuid: string, pessoaUuid: string): boolean;
}

/** Padrão até existir o gateway de socket: ninguém online, nada emitido. */
export class NotificadorNulo implements ServicosNotificador {
  emitirParaPessoa(_companyUuid: string, _pessoaUuid: string, _evento: EventoServicos, _dados: object): void {}

  estaOnline(_companyUuid: string, _pessoaUuid: string): boolean {
    return false;
  }
}
