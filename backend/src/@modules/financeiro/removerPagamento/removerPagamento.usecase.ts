/**
 * Remove (soft delete) um pagamento que não foi pago e desconta o valor dele do total da cobrança.
 * Boleto já emitido é cancelado antes no gateway; se ele recusar, nada muda no sistema.
 */
import { ApiError } from "src/@modules/shared/apiError";
import { RemoverPagamentoRepository } from "./removerPagamentoRepository";

export type RemoverPagamentoInput = {
  companyUuid: string;
  pagamentoUuid: string;
};

/** Status de pagamento quitado no vocabulário interno e no do gateway. */
export const STATUS_PAGOS = ["pago", "CONFIRMED", "RECEIVED", "RECEIVED_IN_CASH"];

export class RemoverPagamentoUsecase {
  constructor(readonly repo: RemoverPagamentoRepository) {}

  async execute(input: RemoverPagamentoInput): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const pagamento = await this.repo.buscarPagamento(input.companyUuid, input.pagamentoUuid);
    if (!pagamento) throw new ApiError("Pagamento não encontrado", 404);
    if (STATUS_PAGOS.includes(pagamento.status)) throw new ApiError("Não é possível remover um pagamento já pago", 400);

    if (pagamento.formaPagamento === "boleto" && pagamento.bancoRef) {
      await this.repo.buscarGateway(pagamento.bancoRef).cancelarBoleto({ companyUuid: input.companyUuid, bancoRef: pagamento.bancoRef });
    }
    await this.repo.removerPagamento(input.companyUuid, input.pagamentoUuid);
  }
}
