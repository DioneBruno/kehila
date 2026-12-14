/**
 * Abrir o PDF do boleto pelo link público enviado ao pagador.
 * Só o Sicoob precisa disso: o Asaas já devolve um link próprio.
 */
import { garantirUuid } from "src/@modules/imoveis/shared/garantirUuid";
import { ApiError } from "src/@modules/shared/apiError";
import { GerarBoletoPagamentoGatewaySicoob } from "../gerarBoletoPagamento/gerarBoletoPagamentoGateway.sicoob";
import { GerarBoletoPagamentoRepository } from "../gerarBoletoPagamento/gerarBoletoPagamentoRepository";

const MSG_BOLETO_NAO_ENCONTRADO = "Boleto não encontrado";

export class AbrirBoletoUsecase {
  constructor(
    readonly repo: GerarBoletoPagamentoRepository,
    readonly gateway: GerarBoletoPagamentoGatewaySicoob,
  ) {}

  async execute(input: { pagamentoUuid: string; chave: string }): Promise<Buffer> {
    const pagamentoUuid = garantirUuid(input.pagamentoUuid, MSG_BOLETO_NAO_ENCONTRADO);
    const chave = garantirUuid(input.chave, MSG_BOLETO_NAO_ENCONTRADO);
    const pagamento = await this.repo.buscarPagamentoPeloLink(pagamentoUuid, chave);
    if (!pagamento) throw new ApiError(MSG_BOLETO_NAO_ENCONTRADO, 404);
    return this.gateway.buscarPdf(pagamento);
  }
}
