import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { RemoverPagamentoGatewayAsaas } from "./removerPagamentoGateway.asaas";
import { RemoverPagamentoGatewaySicoob } from "./removerPagamentoGateway.sicoob";
import { emitidoPeloSicoob } from "../shared/sicoobClient";
import { RemoverPagamentoGateway } from "./removerPagamentoGateway.interface";

export class RemoverPagamentoRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  /** Ponto único de escolha do gateway: o boleto é cancelado em quem o emitiu, mesmo que a empresa tenha trocado de conta. */
  buscarGateway(bancoRef: string): RemoverPagamentoGateway {
    if (emitidoPeloSicoob(bancoRef)) return new RemoverPagamentoGatewaySicoob(this.connectionHub);
    return new RemoverPagamentoGatewayAsaas(this.connectionHub);
  }

  async buscarPagamento(
    companyUuid: string,
    pagamentoUuid: string,
  ): Promise<{ status: string; formaPagamento: string; bancoRef: string | null } | null> {
    const [pagamentoModel] = await this.connectionHub.database!.query(
      `SELECT status, forma_pagamento "formaPagamento", banco_ref "bancoRef"
      FROM financeiro_pagamentos
      WHERE deleted_at IS NULL
        AND uuid = $1
        AND company_uuid = $2`,
      [pagamentoUuid, companyUuid],
    );
    return pagamentoModel ?? null;
  }

  /** Remove a parcela e desconta o valor dela do total da cobrança, em um único comando. */
  async removerPagamento(companyUuid: string, pagamentoUuid: string): Promise<void> {
    await this.connectionHub.database!.query(
      `WITH parcela AS (
        UPDATE financeiro_pagamentos SET deleted_at = now(), updated_at = now()
        WHERE deleted_at IS NULL AND uuid = $1 AND company_uuid = $2
        RETURNING cobanca_uuid, valor
      )
      UPDATE financeiro_cobrancas cobrancas SET
        valor = cobrancas.valor - parcela.valor::numeric,
        updated_at = now()
      FROM parcela
      WHERE cobrancas.uuid = parcela.cobanca_uuid`,
      [pagamentoUuid, companyUuid],
    );
  }
}
