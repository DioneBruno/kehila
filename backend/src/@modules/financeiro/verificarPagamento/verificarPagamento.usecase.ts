import { VerificarPagamentoGateway } from "./verificarPagamentoGateway";
import { VerificarPagamentoRepostiory } from "./verificarPagamentoRepository";
import { BaixaPorFinanceiro } from "src/@modules/imoveis/alugueis/financeiroAluguel/baixaPorFinanceiro";

export type VerificarPagamentoInput = {
  companyUuid: string;
  pagamentoUuid: string;
};

export class VerificarPagamentoUsecase {
  constructor(
    readonly verificarPagamentoRepository: VerificarPagamentoRepostiory,
    readonly verificarPagamentoGateway: Pick<VerificarPagamentoGateway, "verificarPagamento">,
  ) {}

  async execute(input: VerificarPagamentoInput): Promise<void> {
    const pagamento = await this.verificarPagamentoRepository.buscarPagamento(input.companyUuid, input.pagamentoUuid);

    if (pagamento.status() === "pago") return;
    const resultado = await this.verificarPagamentoGateway.verificarPagamento(pagamento);
    if (!resultado) return;

    pagamento.receber(resultado.dataPagamento, resultado.valorPago);
    await this.verificarPagamentoRepository.atualizarPagamento(pagamento);
    await new BaixaPorFinanceiro(this.verificarPagamentoRepository.connectionHub).pago(input.companyUuid, pagamento.uuid());
    await this.verificarPagamentoRepository.enviarEmail(pagamento);
  }
}
