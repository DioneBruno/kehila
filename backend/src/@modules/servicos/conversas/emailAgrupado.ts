import { randomUUID } from "crypto";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { urlApp } from "../shared/urlApp";

type Enviador = { execute(input: any): Promise<unknown> };
type Layout = { layout(companyUuid: string): Promise<{ nomeApp: string }> };

export const JANELA_EMAIL_MINUTOS = 15;

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * E-mail de "nova mensagem" no máximo uma vez a cada 15 min por (conversa, destinatário). A vaga é reivindicada com um upsert
 * atômico antes do envio, então mensagens simultâneas não mandam dois e-mails; se o envio falhar, só é logado (a vaga fica usada).
 */
export class EmailAgrupado {
  constructor(
    private readonly hub: ConnectionHub,
    private readonly email: Enviador,
    private readonly config: Layout,
  ) {}

  async enviar(companyUuid: string, conversaUuid: string, destinatarioUuid: string, tituloPedido: string): Promise<void> {
    try {
      const [pessoa] = await this.hub.database!.query(`SELECT email FROM servico_pessoas WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`, [
        destinatarioUuid,
        companyUuid,
      ]);
      if (!pessoa?.email) return;

      const vaga = await this.hub.database!.query(
        `INSERT INTO servico_email_envios (uuid, company_uuid, conversa_uuid, destinatario_pessoa_uuid, enviado_em) VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (conversa_uuid, destinatario_pessoa_uuid)
         DO UPDATE SET enviado_em = now(), updated_at = now(), deleted_at = NULL
          WHERE servico_email_envios.enviado_em < now() - $5 * interval '1 minute'
         RETURNING uuid`,
        [randomUUID(), companyUuid, conversaUuid, destinatarioUuid, JANELA_EMAIL_MINUTOS],
      );
      if (!vaga.length) return;

      const [{ nomeApp }, url] = await Promise.all([this.config.layout(companyUuid), urlApp(this.hub, companyUuid)]);
      const link = url ? `<p><a href="${escapar(`${url}/conversas/${conversaUuid}`)}">Abrir a conversa</a></p>` : "";
      await this.email.execute({
        companyUuid,
        destinatario: pessoa.email,
        titulo: `Nova mensagem sobre ${tituloPedido}`,
        mensagem: `<p>Você recebeu uma nova mensagem sobre ${escapar(tituloPedido)}.</p>${link}`,
        nomeAmigavel: nomeApp,
      });
    } catch (e: any) {
      console.error("[servicos] falha ao enviar e-mail de nova mensagem", e?.message ?? e);
    }
  }
}
