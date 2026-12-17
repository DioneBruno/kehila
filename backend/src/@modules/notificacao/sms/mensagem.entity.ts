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
    const numero = this.props.destinatario;
    return numero.startsWith("55") ? numero : `55${numero}`;
  }
  mensagem(): string {
    return this.props.mensagem;
  }
}
