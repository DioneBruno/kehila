/**
 * Desfaz um pagamento informado manualmente: a parcela volta a ficar em aberto.
 * Não consulta o gateway; se houver boleto, ele continua como estava e pode ser verificado depois.
 */
import { ApiDate } from "src/@modules/shared/apiDate";
import { ApiError } from "src/@modules/shared/apiError";
import { DesfazerPagamentoManualRepository } from "./desfazerPagamentoManualRepository";
import { BaixaPorFinanceiro } from "src/@modules/imoveis/alugueis/financeiroAluguel/baixaPorFinanceiro";

export type DesfazerPagamentoManualInput = {
  companyUuid: string;
  pagamentoUuid: string;
};

export class DesfazerPagamentoManualUsecase {
  constructor(readonly repo: DesfazerPagamentoManualRepository) {}

  async execute(input: DesfazerPagamentoManualInput): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const pagamento = await this.repo.buscarPagamento(input.companyUuid, input.pagamentoUuid);
    if (!pagamento) throw new ApiError("Pagamento não encontrado", 404);
    if (pagamento.formaPagamento !== "manual" || pagamento.status !== "pago") {
      throw new ApiError("Só é possível desfazer um pagamento informado manualmente", 400);
    }

    // O pagamento manual sobrescreve a forma de pagamento; as demais parcelas da cobrança dizem qual era.
    const formaPagamento = (await this.repo.buscarFormaDaCobranca(input.companyUuid, pagamento.cobrancaUuid)) ?? "boleto";
    const status = pagamento.vencimento && pagamento.vencimento < ApiDate.now("YYYY-MM-DD") ? "vencido" : "pendente";
    await this.repo.desfazer(input.companyUuid, input.pagamentoUuid, { formaPagamento, status });
    await new BaixaPorFinanceiro(this.repo.connectionHub).desfeito(input.companyUuid, input.pagamentoUuid);
  }
}
