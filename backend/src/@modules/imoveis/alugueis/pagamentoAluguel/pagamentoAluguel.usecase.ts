import { ApiError } from "src/@modules/shared/apiError";
import { validarData } from "../../contratos/contrato.entity";
import { textoOpcional } from "../../pessoas/pessoa.entity";
import { garantirUuid } from "../../shared/garantirUuid";
import {
  calcularBaixa,
  CalculoBaixa,
  MSG_ALUGUEL_NAO_ENCONTRADO,
  MSG_PAGO_EM_FUTURO,
  MSG_PAGO_EM_INVALIDO,
  RegrasBaixa,
  validarComponentesBaixa,
} from "../aluguel.entity";
import { PagamentoAluguelRepository } from "./pagamentoAluguelRepository";

export type CalcularBaixaInput = { companyUuid: string; uuid: string; pagoEm: unknown; hoje: string };
export type RegistrarBaixaInput = CalcularBaixaInput & {
  multaValor?: unknown;
  jurosValor?: unknown;
  descontoValor?: unknown;
  observacoes?: unknown;
};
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
    return this.repo.registrar(input.companyUuid, uuid, (regras: RegrasBaixa) => ({
      ...validarComponentesBaixa(input, calcularBaixa(regras, pagoEm), regras.valor),
      pagoEm,
      observacoes: input.observacoes === undefined ? undefined : textoOpcional(typeof input.observacoes === "string" ? input.observacoes : null),
    }));
  }

  async desfazer(input: DesfazerBaixaInput): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const uuid = garantirUuid(input.uuid, MSG_ALUGUEL_NAO_ENCONTRADO);
    await this.repo.desfazer(input.companyUuid, uuid);
  }
}
