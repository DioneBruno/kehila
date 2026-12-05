import { ApiError } from "src/@modules/shared/apiError";
import { validarData } from "../../contratos/contrato.entity";
import { textoOpcional } from "../../pessoas/pessoa.entity";
import { garantirUuid } from "../../shared/garantirUuid";
import {
  calcularBaixa,
  CalculoBaixa,
  MSG_ALUGUEL_NAO_ENCONTRADO,
  MSG_BOLETO_JA_PAGO,
  MSG_PAGO_EM_FUTURO,
  MSG_PAGO_EM_INVALIDO,
  RegrasBaixa,
  validarComponentesBaixa,
  validarFormaPagamento,
  validarLocalPagamento,
} from "../aluguel.entity";
import { PagamentoAluguelRepository } from "./pagamentoAluguelRepository";
import { FinanceiroAluguelRepository } from "../financeiroAluguel/financeiroAluguelRepository";
import { FinanceiroAluguelUsecase } from "../financeiroAluguel/financeiroAluguel.usecase";
import { MSG_BOLETO_NAO_EM_ABERTO } from "src/@modules/financeiro/removerPagamento/removerPagamentoGateway.asaas";

export type CalcularBaixaInput = { companyUuid: string; uuid: string; pagoEm: unknown; hoje: string };
export type RegistrarBaixaInput = CalcularBaixaInput & {
  multaValor?: unknown;
  jurosValor?: unknown;
  descontoValor?: unknown;
  /** dinheiro | boleto | pix | transferencia | deposito; opcional. */
  formaPagamento?: unknown;
  /** Nome do banco ou "Em espécie"; opcional. */
  localPagamento?: unknown;
  observacoes?: unknown;
};
export const LOCAL_EM_ESPECIE = "Em espécie";

export type DesfazerBaixaInput = { companyUuid: string; uuid: string };

function validarPagoEm(pagoEm: unknown, hoje: string): string {
  const data = validarData(pagoEm, MSG_PAGO_EM_INVALIDO);
  if (data > hoje) throw new ApiError(MSG_PAGO_EM_FUTURO);
  return data;
}

export class PagamentoAluguelUsecase {
  constructor(readonly repo: PagamentoAluguelRepository) {}

  /** Cálculo sugerido para a data informada, sem gravar nada. */
  async calcular(input: CalcularBaixaInput): Promise<CalculoBaixa & { valor: number }> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const uuid = garantirUuid(input.uuid, MSG_ALUGUEL_NAO_ENCONTRADO);
    const pagoEm = validarPagoEm(input.pagoEm, input.hoje);
    const regras = await this.repo.regras(input.companyUuid, uuid);
    return { ...calcularBaixa(regras, pagoEm), valor: regras.valor };
  }

  async registrar(input: RegistrarBaixaInput): Promise<CalculoBaixa> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const uuid = garantirUuid(input.uuid, MSG_ALUGUEL_NAO_ENCONTRADO);
    const pagoEm = validarPagoEm(input.pagoEm, input.hoje);
    const formaPagamento = validarFormaPagamento(input.formaPagamento);
    const localPagamento = validarLocalPagamento(input.localPagamento);
    await this.cancelarBoletoAtivo(input.companyUuid, uuid);
    return this.repo.registrar(input.companyUuid, uuid, (regras: RegrasBaixa) => ({
      ...validarComponentesBaixa(input, calcularBaixa(regras, pagoEm), regras.valor),
      pagoEm,
      formaPagamento,
      localPagamento,
      observacoes: input.observacoes === undefined ? undefined : textoOpcional(typeof input.observacoes === "string" ? input.observacoes : null),
    }));
  }

  /** Baixa direta com boleto ativo: o boleto é cancelado antes, para o inquilino não pagar duas vezes. */
  private async cancelarBoletoAtivo(companyUuid: string, uuid: string): Promise<void> {
    const financeiroRepo = new FinanceiroAluguelRepository(this.repo.connections);
    const ativo = await financeiroRepo.transacao((manager) => financeiroRepo.financeiroAtivo(manager, companyUuid, uuid));
    if (!ativo) return;
    try {
      await new FinanceiroAluguelUsecase(financeiroRepo).cancelar({ companyUuid, uuid });
    } catch (error) {
      if (error instanceof ApiError && error.message === MSG_BOLETO_NAO_EM_ABERTO) throw new ApiError(MSG_BOLETO_JA_PAGO, 409);
      throw error;
    }
  }

  /** "Em espécie" mais os locais já usados na empresa, sem repetir. */
  async locais(companyUuid: string): Promise<string[]> {
    if (!companyUuid) throw new ApiError("Empresa não identificada", 401);
    const usados = await this.repo.locaisUsados(companyUuid);
    return [LOCAL_EM_ESPECIE, ...usados.filter((l) => l.toLowerCase() !== LOCAL_EM_ESPECIE.toLowerCase())];
  }

  async desfazer(input: DesfazerBaixaInput): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const uuid = garantirUuid(input.uuid, MSG_ALUGUEL_NAO_ENCONTRADO);
    await this.repo.desfazer(input.companyUuid, uuid);
  }
}
