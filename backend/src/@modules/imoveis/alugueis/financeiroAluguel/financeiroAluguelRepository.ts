import { randomUUID } from "crypto";
import { EntityManager } from "typeorm";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { STATUS_PAGOS } from "src/@modules/financeiro/removerPagamento/removerPagamento.usecase";

/** `financeiro_cobrancas.origem_tipo` das cobranças de aluguel. */
export const ORIGEM_ALUGUEL = "imovelAluguel";

export type FinanceiroAtivo = { cobrancaUuid: string; pagamentoUuid: string; status: string; bancoRef: string | null };

export type AluguelParaFinanceiro = {
  pago: boolean;
  valor: number;
  vencimento: string;
  pagadorNome: string;
  pagadorDocumento: string;
  pagadorEmail: string | null;
  pagadorTelefone: string | null;
};

/** Subconsulta: o aluguel `a` tem cobrança não excluída com pagamento não removido e ainda não pago. */
export const SQL_FINANCEIRO_ATIVO = `EXISTS (
  SELECT 1 FROM financeiro_cobrancas fc JOIN financeiro_pagamentos fp ON fp.cobanca_uuid = fc.uuid AND fp.deleted_at IS NULL
  WHERE fc.origem_tipo = '${ORIGEM_ALUGUEL}' AND fc.origem_uuid = a.uuid AND fc.company_uuid = a.company_uuid AND fc.deleted_at IS NULL
    AND fp.status NOT IN (${STATUS_PAGOS.map((s) => `'${s}'`).join(", ")}))`;

export class FinanceiroAluguelRepository {
  constructor(readonly connections: ConnectionHub) {}

  async transacao<T>(fn: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.connections.database.transaction(fn);
  }

  /** Cobrança da origem com pagamento não removido e não pago. */
  async financeiroAtivo(manager: EntityManager, companyUuid: string, aluguelUuid: string): Promise<FinanceiroAtivo | null> {
    const [r] = await manager.query(
      `SELECT fc.uuid AS "cobrancaUuid", fp.uuid AS "pagamentoUuid", fp.status, fp.banco_ref AS "bancoRef"
       FROM financeiro_cobrancas fc JOIN financeiro_pagamentos fp ON fp.cobanca_uuid = fc.uuid AND fp.deleted_at IS NULL
       WHERE fc.origem_tipo = $1 AND fc.origem_uuid = $2 AND fc.company_uuid = $3 AND fc.deleted_at IS NULL
         AND NOT (fp.status = ANY($4))
       ORDER BY fp.created_at DESC LIMIT 1`,
      [ORIGEM_ALUGUEL, aluguelUuid, companyUuid, STATUS_PAGOS],
    );
    return r ?? null;
  }

  /** Alguma cobrança não excluída da origem (aberta ou paga). */
  async temCobranca(manager: EntityManager, companyUuid: string, aluguelUuid: string): Promise<boolean> {
    const [r] = await manager.query(
      `SELECT 1 FROM financeiro_cobrancas fc JOIN financeiro_pagamentos fp ON fp.cobanca_uuid = fc.uuid AND fp.deleted_at IS NULL
       WHERE fc.origem_tipo = $1 AND fc.origem_uuid = $2 AND fc.company_uuid = $3 AND fc.deleted_at IS NULL LIMIT 1`,
      [ORIGEM_ALUGUEL, aluguelUuid, companyUuid],
    );
    return !!r;
  }

  /** Trava o aluguel e traz o que a cobrança precisa (pagador = inquilino do contrato). */
  async travarAluguel(manager: EntityManager, companyUuid: string, aluguelUuid: string): Promise<AluguelParaFinanceiro | null> {
    const [r] = await manager.query(
      `SELECT a.pago_em IS NOT NULL AS pago, a.valor::float8 AS valor, a.vencimento::text AS vencimento,
              p.nome AS "pagadorNome", p.documento AS "pagadorDocumento", p.email AS "pagadorEmail", p.telefone AS "pagadorTelefone"
       FROM imovel_alugueis a
         JOIN imovel_contratos c ON c.uuid = a.contrato_uuid
         JOIN imovel_pessoas p ON p.uuid = c.inquilino_uuid
       WHERE a.uuid = $1 AND a.company_uuid = $2 AND a.deleted_at IS NULL
       FOR UPDATE OF a`,
      [aluguelUuid, companyUuid],
    );
    return r ?? null;
  }

  async inserirCobranca(
    manager: EntityManager,
    input: { companyUuid: string; userUuid: string; aluguelUuid: string; aluguel: AluguelParaFinanceiro },
  ): Promise<{ cobrancaUuid: string; pagamentoUuid: string }> {
    const cobrancaUuid = randomUUID();
    const pagamentoUuid = randomUUID();
    const { aluguel: a } = input;
    await manager.query(
      `INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, origem_tipo, origem_uuid, pagador_nome, pagador_documento, pagador_email,
         pagador_telefone, valor, status, pagamentos_quantidade)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pendente', 1)`,
      [
        cobrancaUuid,
        input.companyUuid,
        input.userUuid,
        ORIGEM_ALUGUEL,
        input.aluguelUuid,
        a.pagadorNome,
        a.pagadorDocumento,
        a.pagadorEmail,
        a.pagadorTelefone,
        a.valor,
      ],
    );
    await manager.query(
      `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, status, conta_bancaria_uuid)
       VALUES ($1, $2, $3, $4, 'boleto', $5, $6, 'pendente',
         (SELECT uuid FROM financeiro_contas_bancarias WHERE company_uuid = $2 AND status = 'ativo' AND deleted_at IS NULL LIMIT 1))`,
      [pagamentoUuid, input.companyUuid, input.userUuid, cobrancaUuid, a.vencimento, a.valor],
    );
    return { cobrancaUuid, pagamentoUuid };
  }

  /** Desfaz uma geração cujo boleto falhou (nada foi para o gateway). */
  async apagarCobranca(companyUuid: string, cobrancaUuid: string): Promise<void> {
    await this.connections.database.query(`DELETE FROM financeiro_pagamentos WHERE cobanca_uuid = $1 AND company_uuid = $2`, [
      cobrancaUuid,
      companyUuid,
    ]);
    await this.connections.database.query(`DELETE FROM financeiro_cobrancas WHERE uuid = $1 AND company_uuid = $2`, [cobrancaUuid, companyUuid]);
  }

  async linkBoleto(companyUuid: string, pagamentoUuid: string): Promise<string | null> {
    const [r] = await this.connections.database.query(`SELECT link_boleto FROM financeiro_pagamentos WHERE uuid = $1 AND company_uuid = $2`, [
      pagamentoUuid,
      companyUuid,
    ]);
    return r?.link_boleto ?? null;
  }

  async excluirCobranca(companyUuid: string, cobrancaUuid: string): Promise<void> {
    await this.connections.database.query(
      `UPDATE financeiro_cobrancas SET deleted_at = now(), updated_at = now() WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`,
      [cobrancaUuid, companyUuid],
    );
  }
}
