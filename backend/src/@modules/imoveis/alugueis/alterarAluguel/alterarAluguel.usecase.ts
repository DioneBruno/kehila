import { ApiError } from "src/@modules/shared/apiError";
import { validarData } from "../../contratos/contrato.entity";
import { validarDinheiro } from "../../contas/conta.entity";
import { textoOpcional } from "../../pessoas/pessoa.entity";
import { garantirUuid } from "../../shared/garantirUuid";
import { MSG_ALUGUEL_NAO_ENCONTRADO, MSG_ALUGUEL_PAGO_SEM_ALTERAR, MSG_VALOR_INVALIDO, MSG_VENCIMENTO_INVALIDO } from "../aluguel.entity";
import { AluguelAlteracao, AlterarAluguelRepository } from "./alterarAluguelRepository";

export type AlterarAluguelInput = { companyUuid: string; uuid: string } & Record<string, unknown>;

const tem = (input: object, campo: string) => Object.prototype.hasOwnProperty.call(input, campo);

export class AlterarAluguelUsecase {
  constructor(readonly repo: AlterarAluguelRepository) {}

  /** Chave presente sobrescreve; ausente mantém. `valor`/`vencimento` só em lançamento não pago; o resto do corpo é ignorado. */
  async execute(input: AlterarAluguelInput): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const uuid = garantirUuid(input.uuid, MSG_ALUGUEL_NAO_ENCONTRADO);
    await this.repo.alterar(input.companyUuid, uuid, (pago) => {
      const a: AluguelAlteracao = {};
      if (tem(input, "valor") || tem(input, "vencimento")) {
        if (pago) throw new ApiError(MSG_ALUGUEL_PAGO_SEM_ALTERAR, 409);
        if (tem(input, "valor")) a.valor = validarDinheiro(input.valor, MSG_VALOR_INVALIDO, false);
        if (tem(input, "vencimento")) a.vencimento = validarData(input.vencimento, MSG_VENCIMENTO_INVALIDO);
      }
      if (tem(input, "observacoes")) a.observacoes = textoOpcional(typeof input.observacoes === "string" ? input.observacoes : null);
      return a;
    });
  }
}
