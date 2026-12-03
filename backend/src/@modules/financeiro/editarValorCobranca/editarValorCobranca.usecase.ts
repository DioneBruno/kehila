/**
 * Altera apenas o valor da cobrança.
 * Não altera as parcelas nem os boletos no gateway.
 */
import { ApiError } from "src/@modules/shared/apiError";
import { EditarValorCobrancaRepository } from "./editarValorCobrancaRepository";

export type EditarValorCobrancaInput = {
  companyUuid: string;
  cobrancaUuid: string;
  valor: number;
};

/** Limite da coluna numeric(10,2). */
const VALOR_MAXIMO = 99999999.99;

export class EditarValorCobrancaUsecase {
  constructor(readonly repo: EditarValorCobrancaRepository) {}

  async execute(input: EditarValorCobrancaInput): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const valor = Math.round(Number(input.valor) * 100) / 100;
    if (!Number.isFinite(valor) || valor <= 0) throw new ApiError("Valor deve ser maior que zero", 400);
    if (valor > VALOR_MAXIMO) throw new ApiError("Valor acima do permitido", 400);

    const alterou = await this.repo.salvarValor(input.companyUuid, input.cobrancaUuid, valor);
    if (!alterou) throw new ApiError("Cobrança não encontrada", 404);
  }
}
