import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { FormaPagamento } from "../../shared/imoveis.tipos";
import {
  CalculoBaixa,
  MSG_ALUGUEL_JA_PAGO,
  MSG_ALUGUEL_NAO_ENCONTRADO,
  MSG_ALUGUEL_NAO_PAGO,
  MSG_BAIXA_PELO_FINANCEIRO,
  RegrasBaixa,
} from "../aluguel.entity";

const COLUNAS_REGRAS = `valor::float8 AS valor, vencimento::text AS vencimento, multa_atraso_pct::float8 AS multa_atraso_pct,
  juros_mes_pct::float8 AS juros_mes_pct, desconto_pontualidade_pct::float8 AS desconto_pontualidade_pct,
  desconto_pontualidade_tipo, desconto_pontualidade_valor::float8 AS desconto_pontualidade_valor, pago_em IS NOT NULL AS pago`;

const paraRegras = (r: any): RegrasBaixa => ({
  valor: r.valor,
  vencimento: r.vencimento,
  multaAtrasoPct: r.multa_atraso_pct,
  jurosMesPct: r.juros_mes_pct,
  descontoPontualidadePct: r.desconto_pontualidade_pct,
  descontoPontualidadeTipo: r.desconto_pontualidade_tipo,
  descontoPontualidadeValor: r.desconto_pontualidade_valor,
});

export type BaixaGravar = CalculoBaixa & {
  pagoEm: string;
  formaPagamento: FormaPagamento | null;
  localPagamento: string | null;
  observacoes?: string | null;
  /** Pagamento do financeiro que originou a baixa (baixa automática). */
  financeiroPagamentoUuid?: string | null;
};

export class PagamentoAluguelRepository {
  constructor(readonly connections: ConnectionHub) {}

  /** Regras do lançamento (sem travar), para o cálculo sugerido. */
  async regras(companyUuid: string, uuid: string): Promise<RegrasBaixa> {
    const [r] = await this.connections.database.query(
      `SELECT ${COLUNAS_REGRAS} FROM imovel_alugueis WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2`,
      [companyUuid, uuid],
    );
    if (!r) throw new ApiError(MSG_ALUGUEL_NAO_ENCONTRADO, 404);
    return paraRegras(r);
  }

  /** Trava o lançamento; 404/409 conforme o estado; `calcular` valida a baixa contra as regras e devolve o que gravar. */
  async registrar(companyUuid: string, uuid: string, calcular: (regras: RegrasBaixa) => BaixaGravar): Promise<CalculoBaixa> {
    return this.connections.database.transaction(async (manager) => {
      const [r] = await manager.query(
        `SELECT ${COLUNAS_REGRAS} FROM imovel_alugueis WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2 FOR UPDATE`,
        [companyUuid, uuid],
      );
      if (!r) throw new ApiError(MSG_ALUGUEL_NAO_ENCONTRADO, 404);
      if (r.pago) throw new ApiError(MSG_ALUGUEL_JA_PAGO, 409);
      const b = calcular(paraRegras(r));
      await manager.query(
        `UPDATE imovel_alugueis SET pago_em = $3, valor_pago = $4, multa_valor = $5, juros_valor = $6, desconto_valor = $7,
           observacoes = CASE WHEN $9 THEN $8 ELSE observacoes END, forma_pagamento = $10, local_pagamento = $11,
           financeiro_pagamento_uuid = $12, updated_at = now()
         WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2`,
        [
          companyUuid,
          uuid,
          b.pagoEm,
          b.valorPago,
          b.multaValor,
          b.jurosValor,
          b.descontoValor,
          b.observacoes ?? null,
          b.observacoes !== undefined,
          b.formaPagamento,
          b.localPagamento,
          b.financeiroPagamentoUuid ?? null,
        ],
      );
      return { diasAtraso: b.diasAtraso, multaValor: b.multaValor, jurosValor: b.jurosValor, descontoValor: b.descontoValor, valorPago: b.valorPago };
    });
  }

  /** Locais de pagamento já usados na empresa, os mais usados primeiro (sugestões no campo da baixa). */
  async locaisUsados(companyUuid: string): Promise<string[]> {
    const rows = await this.connections.database.query(
      `SELECT local_pagamento AS local FROM imovel_alugueis
       WHERE company_uuid = $1 AND deleted_at IS NULL AND local_pagamento IS NOT NULL
       GROUP BY local_pagamento ORDER BY count(*) DESC, local_pagamento LIMIT 50`,
      [companyUuid],
    );
    return rows.map((r: { local: string }) => r.local);
  }

  async desfazer(companyUuid: string, uuid: string): Promise<void> {
    await this.connections.database.transaction(async (manager) => {
      const [r] = await manager.query(
        `SELECT pago_em IS NOT NULL AS pago, financeiro_pagamento_uuid IS NOT NULL AS pelo_financeiro
         FROM imovel_alugueis WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2 FOR UPDATE`,
        [companyUuid, uuid],
      );
      if (!r) throw new ApiError(MSG_ALUGUEL_NAO_ENCONTRADO, 404);
      if (!r.pago) throw new ApiError(MSG_ALUGUEL_NAO_PAGO, 409);
      if (r.pelo_financeiro) throw new ApiError(MSG_BAIXA_PELO_FINANCEIRO, 409);
      await manager.query(
        `UPDATE imovel_alugueis SET pago_em = NULL, valor_pago = NULL, multa_valor = NULL, juros_valor = NULL, desconto_valor = NULL,
           forma_pagamento = NULL, local_pagamento = NULL, financeiro_pagamento_uuid = NULL, updated_at = now()
         WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2`,
        [companyUuid, uuid],
      );
    });
  }

  /** Desfaz a baixa que veio deste pagamento do financeiro; outra baixa (ou nenhuma) fica como está. */
  async desfazerDoFinanceiro(companyUuid: string, pagamentoUuid: string): Promise<void> {
    await this.connections.database.query(
      `UPDATE imovel_alugueis SET pago_em = NULL, valor_pago = NULL, multa_valor = NULL, juros_valor = NULL, desconto_valor = NULL,
         forma_pagamento = NULL, local_pagamento = NULL, financeiro_pagamento_uuid = NULL, updated_at = now()
       WHERE company_uuid = $1 AND financeiro_pagamento_uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, pagamentoUuid],
    );
  }
}
