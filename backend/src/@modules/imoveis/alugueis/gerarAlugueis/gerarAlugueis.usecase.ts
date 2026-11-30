import { ApiError } from "src/@modules/shared/apiError";
import { MSG_CONTRATO_NAO_ENCONTRADO } from "../../contratos/contrato.entity";
import { garantirUuid } from "../../shared/garantirUuid";
import {
  competenciaDoMesVencimento,
  MSG_COMPETENCIA_FORA_CONTRATO,
  MSG_COMPETENCIA_INVALIDA,
  MSG_MES_VENCIMENTO_INVALIDO,
  MSG_VENCIMENTO_MUITO_A_FRENTE,
  normalizarMes,
  somarMeses,
  vencimentoDaCompetencia,
} from "../aluguel.entity";
import { GerarAlugueisRepository } from "./gerarAlugueisRepository";

export type GerarEmLoteInput = { companyUuid: string; userUuid?: string | null; hoje: string; mesVencimento: unknown };
export type GerarPorContratoInput = { companyUuid: string; userUuid?: string | null; hoje: string; contratoUuid: unknown; competencia: unknown };

const mesDe = (data: string) => `${data.slice(0, 7)}-01`;

export class GerarAlugueisUsecase {
  constructor(readonly repo: GerarAlugueisRepository) {}

  /** Um lançamento por contrato vigente cujo vencimento cai em `mesVencimento`; gerar de novo só conta os existentes. */
  async emLote(input: GerarEmLoteInput): Promise<{ criados: number; existentes: number }> {
    const mesVencimento = normalizarMes(input.mesVencimento, MSG_MES_VENCIMENTO_INVALIDO);
    if (mesVencimento > somarMeses(mesDe(input.hoje), 1)) throw new ApiError(MSG_VENCIMENTO_MUITO_A_FRENTE);

    return this.repo.transacao(async (manager) => {
      const contratos = await this.repo.contratosVigentes(manager, input.companyUuid);
      let criados = 0;
      let elegiveis = 0;
      for (const contrato of contratos) {
        const competencia = competenciaDoMesVencimento(mesVencimento, contrato.vencimentoCompetencia);
        if (mesDe(contrato.inicio) > competencia) continue;
        elegiveis++;
        const vencimento = vencimentoDaCompetencia(competencia, contrato.diaVencimento, contrato.vencimentoCompetencia);
        const uuid = await this.repo.inserir(manager, input.companyUuid, input.userUuid ?? null, contrato, {
          contratoUuid: contrato.uuid,
          competencia,
          vencimento,
          valor: contrato.valorAluguel,
        });
        if (uuid) criados++;
      }
      return { criados, existentes: elegiveis - criados };
    });
  }

  /** Gera (ou devolve) o lançamento de uma competência de um contrato de qualquer status. */
  async porContrato(input: GerarPorContratoInput): Promise<{ uuid: string; criado: boolean }> {
    const contratoUuid = garantirUuid(input.contratoUuid, MSG_CONTRATO_NAO_ENCONTRADO);
    const competencia = normalizarMes(input.competencia, MSG_COMPETENCIA_INVALIDA);

    return this.repo.transacao(async (manager) => {
      const contrato = await this.repo.travarContrato(manager, input.companyUuid, contratoUuid);
      if (!contrato) throw new ApiError(MSG_CONTRATO_NAO_ENCONTRADO, 404);
      if (competencia < mesDe(contrato.inicio) || (contrato.encerradoEm && competencia > mesDe(contrato.encerradoEm))) {
        throw new ApiError(MSG_COMPETENCIA_FORA_CONTRATO);
      }
      const vencimento = vencimentoDaCompetencia(competencia, contrato.diaVencimento, contrato.vencimentoCompetencia);
      const primeiroDiaDoMesDepois = `${somarMeses(somarMeses(mesDe(input.hoje), 1), 1).slice(0, 8)}01`;
      if (vencimento >= primeiroDiaDoMesDepois) throw new ApiError(MSG_VENCIMENTO_MUITO_A_FRENTE);

      const uuid = await this.repo.inserir(manager, input.companyUuid, input.userUuid ?? null, contrato, {
        contratoUuid,
        competencia,
        vencimento,
        valor: contrato.valorAluguel,
      });
      if (uuid) return { uuid, criado: true };
      const existente = await this.repo.existente(manager, input.companyUuid, contratoUuid, competencia);
      return { uuid: existente as string, criado: false };
    });
  }
}
