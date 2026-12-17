import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MensagemEntity } from "./mensagem.entity";
import { EnviarSmsGatewayVonage } from "./enviarSmsGateway.vonage";

export class EnviarSmsRepository {
  constructor(readonly connectionsHub: ConnectionHub) {}

  async buscarGateway(mensagem: MensagemEntity) {
    const [row] = await this.connectionsHub.database!.query(
      `SELECT usuario, senha, meta FROM notificacao_gateways
        WHERE company_uuid = $1 AND type = 'sms' AND status = 'ativo' AND deleted_at IS NULL
        LIMIT 1`,
      [mensagem.companyUuid()],
    );
    if (!row) return new EnviarSmsGatewayVonage(this.connectionsHub);

    const meta = row.meta ?? {};
    return new EnviarSmsGatewayVonage(this.connectionsHub, {
      apiKey: row.usuario,
      apiSecret: row.senha,
      remetente: meta.remetente || undefined,
    });
  }
}
