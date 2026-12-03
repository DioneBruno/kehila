import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export type DadosPedido = {
  companyUuid: string;
  eventoUuid: string;
  pedidoUuid: string;
  valorBruto: number;
  valorDesconto: number;
  valorLiquido: number;
  status: string;
  pagoEm: string | null;
};

export class EditarPedidoRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  /** Devolve false quando o pedido não existe no evento da empresa. */
  async salvar(dados: DadosPedido): Promise<boolean> {
    const filtro = [dados.pedidoUuid, dados.eventoUuid, dados.companyUuid];
    const [pedido] = await this.connectionHub.database!.query(
      `SELECT uuid FROM evento_pedidos WHERE deleted_at IS NULL AND uuid = $1 AND evento_uuid = $2 AND company_uuid = $3`,
      filtro,
    );
    if (!pedido) return false;
    await this.connectionHub.database!.query(
      `UPDATE evento_pedidos
       SET valor_bruto = $4, valor_desconto = $5, valor_liquido = $6, status = $7, pago_em = $8, updated_at = now()
       WHERE deleted_at IS NULL AND uuid = $1 AND evento_uuid = $2 AND company_uuid = $3`,
      [...filtro, dados.valorBruto, dados.valorDesconto, dados.valorLiquido, dados.status, dados.pagoEm],
    );
    return true;
  }
}
