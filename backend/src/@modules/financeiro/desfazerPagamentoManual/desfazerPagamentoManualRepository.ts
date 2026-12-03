import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export type PagamentoManual = {
  cobrancaUuid: string;
  formaPagamento: string;
  status: string;
  /** "YYYY-MM-DD" */
  vencimento: string | null;
};

export class DesfazerPagamentoManualRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  async buscarPagamento(companyUuid: string, pagamentoUuid: string): Promise<PagamentoManual | null> {
    const [pagamentoModel] = await this.connectionHub.database!.query(
      `SELECT
        cobanca_uuid "cobrancaUuid",
        forma_pagamento "formaPagamento",
        status,
        LEFT(vencimento, 10) "vencimento"
      FROM financeiro_pagamentos
      WHERE deleted_at IS NULL
        AND uuid = $1
        AND company_uuid = $2`,
      [pagamentoUuid, companyUuid],
    );
    return pagamentoModel ?? null;
  }

  /** Forma de pagamento das outras parcelas da cobrança que não foram pagas manualmente. */
  async buscarFormaDaCobranca(companyUuid: string, cobrancaUuid: string | null): Promise<string | null> {
    if (!cobrancaUuid) return null;
    const [linha] = await this.connectionHub.database!.query(
      `SELECT forma_pagamento "formaPagamento"
      FROM financeiro_pagamentos
      WHERE deleted_at IS NULL
        AND company_uuid = $1
        AND cobanca_uuid = $2
        AND forma_pagamento IS NOT NULL
        AND forma_pagamento <> 'manual'
      ORDER BY created_at
      LIMIT 1`,
      [companyUuid, cobrancaUuid],
    );
    return linha?.formaPagamento ?? null;
  }

  async desfazer(companyUuid: string, pagamentoUuid: string, dados: { formaPagamento: string; status: string }): Promise<void> {
    await this.connectionHub.database!.query(
      `UPDATE financeiro_pagamentos SET
        status = $3,
        forma_pagamento = $4,
        pago_em = NULL,
        valor_pago = 0,
        pago_manual_descricao = NULL,
        pago_manual_user_uuid = NULL,
        pago_manual_data = NULL,
        updated_at = now()
      WHERE deleted_at IS NULL
        AND uuid = $1
        AND company_uuid = $2`,
      [pagamentoUuid, companyUuid, dados.status, dados.formaPagamento],
    );
  }
}
