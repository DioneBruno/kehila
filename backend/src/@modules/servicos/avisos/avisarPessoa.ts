import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

type Enviador = { execute(input: any): Promise<unknown> };
type Layout = { layout(companyUuid: string): Promise<{ nomeApp: string }> };

export type AvisoPessoa = { titulo: string; texto: string };

export interface AvisaPessoa {
  avisar(companyUuid: string, pessoaUuid: string, aviso: AvisoPessoa): Promise<void>;
}

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Avisa a pessoa por e-mail (se tiver) e por SMS curto ("<nome_app>: <texto>").
 * Falhas de envio só são logadas: um aviso nunca derruba a ação que o originou.
 */
export class ServicosAvisosPessoa implements AvisaPessoa {
  constructor(
    private readonly hub: ConnectionHub,
    private readonly sms: Enviador,
    private readonly email: Enviador,
    private readonly config: Layout,
  ) {}

  async avisar(companyUuid: string, pessoaUuid: string, aviso: AvisoPessoa): Promise<void> {
    try {
      const [pessoa] = await this.hub.database!.query(
        `SELECT telefone, email FROM servico_pessoas WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
        [companyUuid, pessoaUuid],
      );
      if (!pessoa) return;
      const { nomeApp } = await this.config.layout(companyUuid);

      if (pessoa.email) {
        await this.email
          .execute({
            companyUuid,
            destinatario: pessoa.email,
            titulo: aviso.titulo,
            mensagem: `<p>${escapar(aviso.texto)}</p>`,
            nomeAmigavel: nomeApp,
          })
          .catch((e) => console.error("[servicos] falha ao enviar e-mail de aviso", e?.message ?? e));
      }
      if (pessoa.telefone) {
        await this.sms
          .execute({ companyUuid, destinatario: pessoa.telefone, mensagem: `${nomeApp}: ${aviso.texto}` })
          .catch((e) => console.error("[servicos] falha ao enviar SMS de aviso", e?.message ?? e));
      }
    } catch (e: any) {
      console.error("[servicos] falha ao avisar pessoa", e?.message ?? e);
    }
  }
}
