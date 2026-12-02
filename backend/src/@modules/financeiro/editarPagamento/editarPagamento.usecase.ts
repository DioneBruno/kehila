/**
 * Edita valor e vencimento de um pagamento em aberto.
 * Boleto já emitido é alterado primeiro no gateway; se ele recusar, nada muda no sistema.
 */
import { ApiError } from "src/@modules/shared/apiError";
import { EditarPagamentoRepository } from "./editarPagamentoRepository";

export type EditarPagamentoInput = {
  companyUuid: string;
  pagamentoUuid: string;
  valor: number;
  vencimento: string;
};

export class EditarPagamentoUsecase {
  constructor(readonly repo: EditarPagamentoRepository) {}

  async execute(input: EditarPagamentoInput): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const pagamento = await this.repo.buscarPagamento(input.companyUuid, input.pagamentoUuid);
    if (!pagamento) throw new ApiError("Pagamento não encontrado", 404);

    pagamento.editar({ valor: input.valor, vencimento: input.vencimento });
    if (pagamento.deveEditarNoGateway()) {
      const dados = await this.repo.buscarGateway().editarBoleto(pagamento);
      pagamento.setDadosGateway(dados);
    }
    await this.repo.salvarPagamento(pagamento);
  }
}
