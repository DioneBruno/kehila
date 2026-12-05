import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { componentesPorValorPago, MSG_ALUGUEL_JA_PAGO } from "../aluguel.entity";
import { PagamentoAluguelRepository } from "../pagamentoAluguel/pagamentoAluguelRepository";
import { ORIGEM_ALUGUEL } from "./financeiroAluguelRepository";

const LIMITE_LOCAL = 100;
export const OBSERVACAO_PAGO_PELO_FINANCEIRO = "Pago pelo financeiro";

type PagamentoRecebido = {
  origemTipo: string | null;
  aluguelUuid: string | null;
  formaPagamento: string | null;
  pagoEm: string | null;
  valorPago: number | null;
  descricaoManual: string | null;
};

/**
 * Ponte financeiro → aluguel: chamada pelo financeiro depois de gravar que um pagamento foi recebido ou desfeito.
 * Só age em cobranças de aluguel; as outras origens passam direto.
 */
export class BaixaPorFinanceiro {
  constructor(readonly hub: ConnectionHub) {}

  async pago(companyUuid: string, pagamentoUuid: string): Promise<void> {
    const p = await this.buscarPagamento(companyUuid, pagamentoUuid);
    if (!p || p.origemTipo !== ORIGEM_ALUGUEL || !p.aluguelUuid || !p.pagoEm || p.valorPago === null) return;
    const manual = p.formaPagamento === "manual";
    const local = manual ? p.descricaoManual : await this.nomeContaAtiva(companyUuid);
    const pagoEm = p.pagoEm;
    const valorPago = p.valorPago;
    const observacoes = await this.observacoesComBaixa(companyUuid, p.aluguelUuid);
    try {
      await new PagamentoAluguelRepository(this.hub).registrar(companyUuid, p.aluguelUuid, (regras) => ({
        ...componentesPorValorPago(regras, pagoEm, valorPago),
        pagoEm,
        formaPagamento: manual ? null : "boleto",
        localPagamento: local ? local.trim().slice(0, LIMITE_LOCAL) || null : null,
        observacoes,
        financeiroPagamentoUuid: pagamentoUuid,
      }));
    } catch (error) {
      // Aluguel já baixado (à mão ou por uma verificação anterior): nada a fazer.
      if (error instanceof ApiError && error.message === MSG_ALUGUEL_JA_PAGO) return;
      throw error;
    }
  }

  async desfeito(companyUuid: string, pagamentoUuid: string): Promise<void> {
    await new PagamentoAluguelRepository(this.hub).desfazerDoFinanceiro(companyUuid, pagamentoUuid);
  }

  private async buscarPagamento(companyUuid: string, pagamentoUuid: string): Promise<PagamentoRecebido | null> {
    const [r] = await this.hub.database.query(
      `SELECT c.origem_tipo AS "origemTipo", c.origem_uuid AS "aluguelUuid", p.forma_pagamento AS "formaPagamento",
              TO_CHAR(p.pago_em, 'YYYY-MM-DD') AS "pagoEm", p.valor_pago::float8 AS "valorPago", p.pago_manual_descricao AS "descricaoManual"
       FROM financeiro_pagamentos p JOIN financeiro_cobrancas c ON c.uuid = p.cobanca_uuid
       WHERE p.uuid = $1 AND p.company_uuid = $2`,
      [pagamentoUuid, companyUuid],
    );
    return r ?? null;
  }

  /** Mantém a observação que o aluguel já tinha e acrescenta "Pago pelo financeiro" (uma vez só). */
  private async observacoesComBaixa(companyUuid: string, aluguelUuid: string): Promise<string> {
    const [r] = await this.hub.database.query(`SELECT observacoes FROM imovel_alugueis WHERE uuid = $1 AND company_uuid = $2`, [
      aluguelUuid,
      companyUuid,
    ]);
    const atual: string = r?.observacoes?.trim() ?? "";
    if (!atual) return OBSERVACAO_PAGO_PELO_FINANCEIRO;
    return atual.includes(OBSERVACAO_PAGO_PELO_FINANCEIRO) ? atual : `${atual}\n${OBSERVACAO_PAGO_PELO_FINANCEIRO}`;
  }

  private async nomeContaAtiva(companyUuid: string): Promise<string | null> {
    const [r] = await this.hub.database.query(
      `SELECT nome FROM financeiro_contas_bancarias WHERE company_uuid = $1 AND status = 'ativo' AND deleted_at IS NULL LIMIT 1`,
      [companyUuid],
    );
    return r?.nome ?? null;
  }
}
