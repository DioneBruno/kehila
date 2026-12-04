import { ApiError } from "src/@modules/shared/apiError";
import { textoOpcional } from "../../pessoas/pessoa.entity";
import { garantirUuid } from "../../shared/garantirUuid";
import { CONTRATO_EVENTO_TIPOS, ContratoEventoTipo } from "../../shared/imoveis.tipos";
import {
  calcularMultaRescisoria,
  MSG_CONTRATO_NAO_ENCONTRADO,
  validarData,
  validarFimPosteriorInicio,
  validarMultaRescisoriaValor,
  validarValorAluguel,
} from "../contrato.entity";
import { ContratoAtual, EventoDecidido, RegistrarEventoContratoRepository } from "./registrarEventoContratoRepository";

export type RegistrarEventoContratoInput = {
  companyUuid: string;
  userUuid?: string | null;
  contratoUuid: string;
  tipo: ContratoEventoTipo;
  data: string;
  descricao: string;
  valorNovo?: number | null;
  fimNovo?: string | null;
  /** Só na rescisão: multa cobrada. Ausente usa a calculada pelo contrato; ignorada nos demais eventos. */
  multaValor?: number | null;
};

export type RegistrarEventoContratoOutput = {
  uuid: string;
};

export const MSG_EVENTO_REAJUSTE_ROTA = "Use a ação de reajuste para reajustar o contrato";

const vazio = (valor: unknown) => valor === undefined || valor === null || valor === "";

export class RegistrarEventoContratoUsecase {
  constructor(readonly repo: RegistrarEventoContratoRepository) {}

  async execute(input: RegistrarEventoContratoInput): Promise<RegistrarEventoContratoOutput> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const contratoUuid = garantirUuid(input.contratoUuid, MSG_CONTRATO_NAO_ENCONTRADO);
    if (!CONTRATO_EVENTO_TIPOS.includes(input.tipo)) throw new ApiError("Tipo de evento inválido");
    if (input.tipo === "reajuste") throw new ApiError(MSG_EVENTO_REAJUSTE_ROTA);
    const tipo = input.tipo;
    const data = validarData(input.data, "Data do evento inválida");
    const descricao = textoOpcional(input.descricao);
    if (!descricao) throw new ApiError("A descrição do evento é obrigatória");

    const encerra = tipo === "encerramento" || tipo === "rescisao";
    const valorNovo = encerra || vazio(input.valorNovo) ? null : validarValorAluguel(input.valorNovo);
    const fimNovo = encerra || vazio(input.fimNovo) ? null : validarData(input.fimNovo, "Data de fim inválida");
    const multaInformada = tipo !== "rescisao" || vazio(input.multaValor) ? null : validarMultaRescisoriaValor(input.multaValor);
    const userUuid = vazio(input.userUuid) ? null : garantirUuid(input.userUuid, "Usuário não encontrado");

    const decidir = (atual: ContratoAtual): EventoDecidido => {
      if (tipo === "renovacao" && !(fimNovo && fimNovo > atual.fim)) throw new ApiError("A renovação deve estender a data de fim");
      if (tipo === "aditivo") {
        if (valorNovo === null && fimNovo === null) throw new ApiError("Informe o novo valor ou a nova data de fim");
        if (fimNovo !== null) validarFimPosteriorInicio(atual.inicio, fimNovo);
      }
      let multaValor: number | null = null;
      if (tipo === "rescisao") {
        const sugerida = atual.multaRescisoriaTipo ? calcularMultaRescisoria(atual, data).multaValor : null;
        multaValor = multaInformada ?? sugerida;
      }
      return {
        tipo,
        multaValor,
        data,
        descricao,
        valorAnterior: valorNovo === null ? null : atual.valorAluguel,
        valorNovo,
        fimAnterior: fimNovo === null ? null : atual.fim,
        fimNovo,
        statusNovo: tipo === "encerramento" ? "encerrado" : tipo === "rescisao" ? "rescindido" : null,
      };
    };

    const uuid = await this.repo.registrar(input.companyUuid, userUuid, contratoUuid, decidir);
    return { uuid };
  }
}
