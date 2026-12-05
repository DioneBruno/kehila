import { ApiError } from "src/@modules/shared/apiError";
import { GerarBoletoPagamentoUsecase } from "src/@modules/financeiro/gerarBoletoPagamento/gerarBoletoPagamento.usecase";
import { GerarBoletoPagamentoRepository } from "src/@modules/financeiro/gerarBoletoPagamento/gerarBoletoPagamentoRepository";
import { RemoverPagamentoUsecase } from "src/@modules/financeiro/removerPagamento/removerPagamento.usecase";
import { RemoverPagamentoRepository } from "src/@modules/financeiro/removerPagamento/removerPagamentoRepository";
import { garantirUuid } from "../../shared/garantirUuid";
import {
  MSG_ALUGUEL_COM_FINANCEIRO,
  MSG_ALUGUEL_JA_PAGO,
  MSG_ALUGUEL_NAO_ENCONTRADO,
  MSG_ALUGUEL_SEM_FINANCEIRO,
  MSG_ALUGUEL_VENCIDO_FINANCEIRO,
} from "../aluguel.entity";
import { FinanceiroAluguelRepository } from "./financeiroAluguelRepository";

export type GerarFinanceiroInput = { companyUuid: string; userUuid: string; uuid: string; hoje: string };
export type GerarFinanceiroOutput = { cobrancaUuid: string; pagamentoUuid: string; linkBoleto: string | null };

/** Erro do gateway vira 400 com o motivo dele (um 401 do Asaas derrubaria a sessão no frontend). */
function erroDoGateway(error: any): Error {
  if (error instanceof ApiError) return error;
  console.log(error?.response?.data ?? error);
  const motivo = error?.response?.data?.errors?.[0]?.description ?? "tente novamente mais tarde";
  return new ApiError(`Não foi possível gerar o boleto no Asaas: ${motivo}`, 400);
}

/** Cobrança do aluguel no financeiro (origem 'imovelAluguel'): gerar com boleto e cancelar. */
export class FinanceiroAluguelUsecase {
  constructor(readonly repo: FinanceiroAluguelRepository) {}

  async gerar(input: GerarFinanceiroInput): Promise<GerarFinanceiroOutput> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const uuid = garantirUuid(input.uuid, MSG_ALUGUEL_NAO_ENCONTRADO);
    const criado = await this.repo.transacao(async (manager) => {
      const aluguel = await this.repo.travarAluguel(manager, input.companyUuid, uuid);
      if (!aluguel) throw new ApiError(MSG_ALUGUEL_NAO_ENCONTRADO, 404);
      if (aluguel.pago) throw new ApiError(MSG_ALUGUEL_JA_PAGO, 409);
      if (await this.repo.temCobranca(manager, input.companyUuid, uuid)) throw new ApiError(MSG_ALUGUEL_COM_FINANCEIRO, 409);
      if (aluguel.vencimento < input.hoje) throw new ApiError(MSG_ALUGUEL_VENCIDO_FINANCEIRO);
      return this.repo.inserirCobranca(manager, { companyUuid: input.companyUuid, userUuid: input.userUuid, aluguelUuid: uuid, aluguel });
    });

    try {
      const boleto = new GerarBoletoPagamentoUsecase(new GerarBoletoPagamentoRepository(this.repo.connections));
      await boleto.execute({ companyUuid: input.companyUuid, pagamentoUuid: criado.pagamentoUuid });
    } catch (error) {
      await this.repo.apagarCobranca(input.companyUuid, criado.cobrancaUuid);
      throw erroDoGateway(error);
    }
    return { ...criado, linkBoleto: await this.repo.linkBoleto(input.companyUuid, criado.pagamentoUuid) };
  }

  /** Cancela o boleto no gateway, remove o pagamento e exclui a cobrança. */
  async cancelar(input: { companyUuid: string; uuid: string }): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const uuid = garantirUuid(input.uuid, MSG_ALUGUEL_NAO_ENCONTRADO);
    const ativo = await this.repo.transacao((manager) => this.repo.financeiroAtivo(manager, input.companyUuid, uuid));
    if (!ativo) throw new ApiError(MSG_ALUGUEL_SEM_FINANCEIRO, 404);
    await new RemoverPagamentoUsecase(new RemoverPagamentoRepository(this.repo.connections)).execute({
      companyUuid: input.companyUuid,
      pagamentoUuid: ativo.pagamentoUuid,
    });
    await this.repo.excluirCobranca(input.companyUuid, ativo.cobrancaUuid);
  }
}
