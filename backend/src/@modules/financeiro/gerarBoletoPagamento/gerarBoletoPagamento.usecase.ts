/**
 * Solicitar boleto de um pagamento
 * para o gateway, cancelando antes o boleto atual (se houver)
 */
import { ApiDate } from "src/@modules/shared/apiDate";
import { GerarBoletoPagamentoRepository } from "./gerarBoletoPagamentoRepository";
import { ApiError } from "src/@modules/shared/apiError";

export type GerarBoletoPagamentoInput = {
  companyUuid: string;
  pagamentoUuid: string;
  vencimento?: string;
};

export class GerarBoletoPagamentoUsecase {
  constructor(readonly repo: GerarBoletoPagamentoRepository) {}

  async execute(input: GerarBoletoPagamentoInput) {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const pagamento = await this.repo.buscarPagamento(input.companyUuid, input.pagamentoUuid);
    if (!pagamento) throw new ApiError("Pagamento não encontrado", 450);
    pagamento.validarEmAberto();
    if (input.vencimento && !ApiDate.isValid(input.vencimento, ["YYYY-MM-DD"])) throw new ApiError("Data de vencimento inválida", 400);
    if (input.vencimento) pagamento.setVencimento(input.vencimento);
    const dias = ApiDate.diff(ApiDate.now(), pagamento.vencimento(), "days");
    if (dias < 0) throw new ApiError("Data de vencimento deve ser maior que hoje.", 400);

    const gateway = await this.repo.buscarGateway(input.companyUuid);
    const temBoletoAtual = !!pagamento.bancoRef();
    if (temBoletoAtual) {
      await gateway.cancelarBoleto(pagamento);
      // Salva já: se a geração falhar, a parcela não aponta para um boleto cancelado e dá para tentar de novo.
      pagamento.removerBoleto();
      await this.repo.salvarPagamento(pagamento);
    }

    try {
      await gateway.gerarBoleto(pagamento);
    } catch (error: any) {
      if (!temBoletoAtual) throw error;
      if (error instanceof ApiError) throw new ApiError(`O boleto anterior foi cancelado, mas o novo não foi gerado. ${error.message}`, 400);
      console.log(error.response?.data ?? error);
      const motivo = error.response?.data?.errors?.[0]?.description ?? "falha na comunicação com o gateway";
      throw new ApiError(`O boleto anterior foi cancelado, mas o novo não foi gerado: ${motivo}. Gere o boleto novamente.`, 400);
    }
    await this.repo.salvarPagamento(pagamento);
  }
}
