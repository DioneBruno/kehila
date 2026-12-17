import { randomUUID } from "crypto";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { travarPedido } from "../pedidos/travarPedido";

export class OcorrenciasRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** Cliente dono, pedido `contratado` há 7 dias ou mais: abre a ocorrência e fecha o pedido como `nao_realizado`. A nota não muda. */
  async registrarNaoRealizado(companyUuid: string, clienteUuid: string, pedidoUuid: string, relato: string | null, agora: Date) {
    return this.hub.database!.transaction(async (m) => {
      const pedido = await travarPedido(m, companyUuid, pedidoUuid, { cliente: clienteUuid });
      const novoStatus = pedido.entidade.transicionar("nao_realizado", agora);
      await m.query(
        `INSERT INTO servico_ocorrencias (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, tipo, relato, status)
         VALUES ($1, $2, $3, $4, $5, 'nao_realizado', $6, 'aberta')`,
        [randomUUID(), companyUuid, pedidoUuid, pedido.prestadorContratadoUuid, clienteUuid, relato],
      );
      await m.query(`UPDATE servico_pedidos SET status = $3, updated_at = now() WHERE uuid = $1 AND company_uuid = $2`, [pedidoUuid, companyUuid, novoStatus]);
      return { status: novoStatus };
    });
  }
}
