export type MensagemProps = {
  companyUuid: string;
  destinatario: string;
  mensagem: string;
};
//
export class MensagemEntity {
  constructor(readonly props: MensagemProps) {}

  companyUuid(): string {
    return this.props.companyUuid;
  }
  destinatario(): string {
    const numero = this.props.destinatario.replace(/\D/g, "");
    // Número nacional (10 ou 11 dígitos, inclusive DDD 55) recebe o 55; com 12-13 dígitos já vem com o país.
    return numero.length <= 11 ? `55${numero}` : numero;
  }
  mensagem(): string {
    return this.props.mensagem;
  }
}
