import { ApiError } from "src/@modules/shared/apiError";
import { textoOpcional } from "../../pessoas/pessoa.entity";
import { garantirUuid } from "../../shared/garantirUuid";
import {
  aplicarPercentual,
  MSG_DATA_REAJUSTE_INVALIDA,
  MSG_REAJUSTE_FUTURO,
  MSG_VALOR_REAJUSTADO_INVALIDO,
  mesMinimoReajuste,
  msgReajusteAntesDeUmAno,
  validarPercentual,
} from "../../alugueis/aluguel.entity";
import { MSG_CONTRATO_NAO_ENCONTRADO, validarData } from "../contrato.entity";
import { AplicarReajusteRepository, ContratoParaReajuste, ReajusteAplicado } from "./aplicarReajusteRepository";

export type AplicarReajusteInput = {
  companyUuid: string;
  userUuid?: string | null;
  /** Data de hoje (`YYYY-MM-DD`) no fuso da empresa. */
  hoje: string;
  contratoUuid: unknown;
  percentual: unknown;
  data: unknown;
  descricao?: unknown;
};

/** 4.32 -> "4,32"; 5 -> "5" (vírgula decimal, sem zeros à direita). */
const formatarPercentual = (p: number) => String(p).replace(".", ",");

export class AplicarReajusteUsecase {
  constructor(readonly repo: AplicarReajusteRepository) {}

  async execute(input: AplicarReajusteInput): Promise<ReajusteAplicado> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const contratoUuid = garantirUuid(input.contratoUuid, MSG_CONTRATO_NAO_ENCONTRADO);
    const userUuid = input.userUuid ? garantirUuid(input.userUuid, "Usuário não encontrado") : null;
    const percentual = validarPercentual(input.percentual);
    const data = validarData(input.data, MSG_DATA_REAJUSTE_INVALIDA);
    if (data.slice(0, 7) > input.hoje.slice(0, 7)) throw new ApiError(MSG_REAJUSTE_FUTURO);
    const descricaoInformada = textoOpcional(typeof input.descricao === "string" ? input.descricao : null);

    const decidir = (atual: ContratoParaReajuste) => {
      const minimo = mesMinimoReajuste(atual.ultimoReajuste, atual.inicio);
      if (`${data.slice(0, 7)}-01` < minimo) throw new ApiError(msgReajusteAntesDeUmAno(minimo), 409);
      const valorNovo = aplicarPercentual(atual.valorAluguel, percentual);
      if (valorNovo <= 0) throw new ApiError(MSG_VALOR_REAJUSTADO_INVALIDO);
      const p = formatarPercentual(percentual);
      const descricao = descricaoInformada ?? (atual.indiceReajuste === "nenhum" ? `Reajuste ${p}%` : `Reajuste anual ${atual.indiceReajuste} ${p}%`);
      return { data, descricao, percentual, valorNovo };
    };

    return this.repo.aplicar(input.companyUuid, userUuid, contratoUuid, decidir);
  }
}
