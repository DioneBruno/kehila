import { ApiError } from "src/@modules/shared/apiError";
import { MSG_CONTRATO_NAO_ENCONTRADO, MSG_CONTRATO_NAO_VIGENTE } from "../../contratos/contrato.entity";
import { garantirUuid } from "../../shared/garantirUuid";
import {
  competenciaDoMesVencimento,
  competenciasDoContrato,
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
export type GerarAteFimInput = { companyUuid: string; userUuid?: string | null; contratoUuid: unknown };
export type RecalcularInput = { companyUuid: string; hoje: string; contratoUuid: unknown };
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

  /**
   * Gera de uma vez os lançamentos de todas as competências do contrato vigente, do início até o fim
   * (sem o limite de "vence até o mês seguinte"); as que já existem são mantidas e só contadas.
   */
  async ateFimDoContrato(input: GerarAteFimInput): Promise<{ criados: number; existentes: number }> {
    const contratoUuid = garantirUuid(input.contratoUuid, MSG_CONTRATO_NAO_ENCONTRADO);
    return this.repo.transacao(async (manager) => {
      const contrato = await this.repo.travarContrato(manager, input.companyUuid, contratoUuid);
      if (!contrato) throw new ApiError(MSG_CONTRATO_NAO_ENCONTRADO, 404);
      if (contrato.status !== "vigente") throw new ApiError(MSG_CONTRATO_NAO_VIGENTE, 409);
      const competencias = competenciasDoContrato(contrato.inicio, contrato.fim);
      let criados = 0;
      for (const competencia of competencias) {
        const uuid = await this.repo.inserir(manager, input.companyUuid, input.userUuid ?? null, contrato, {
          contratoUuid,
          competencia,
          vencimento: vencimentoDaCompetencia(competencia, contrato.diaVencimento, contrato.vencimentoCompetencia),
          valor: contrato.valorAluguel,
        });
        if (uuid) criados++;
      }
      return { criados, existentes: competencias.length - criados };
    });
  }

  /**
   * Reaplica as regras atuais do contrato vigente (dia/forma de vencimento, multa, juros e desconto de pontualidade)
   * aos lançamentos não pagos que ainda não venceram. Atrasados e pagos não mudam; o valor também não
   * (ele acompanha reajuste, aditivo e renovação, e pode ter sido ajustado à mão). Lançamentos com boleto ativo
   * ficam de fora e são contados em `comFinanceiro`.
   */
  async recalcularAVencer(input: RecalcularInput): Promise<{ atualizados: number; aVencer: number; comFinanceiro: number }> {
    const contratoUuid = garantirUuid(input.contratoUuid, MSG_CONTRATO_NAO_ENCONTRADO);
    return this.repo.transacao(async (manager) => {
      const contrato = await this.repo.travarContrato(manager, input.companyUuid, contratoUuid);
      if (!contrato) throw new ApiError(MSG_CONTRATO_NAO_ENCONTRADO, 404);
      if (contrato.status !== "vigente") throw new ApiError(MSG_CONTRATO_NAO_VIGENTE, 409);
      const lancamentos = await this.repo.aVencer(manager, input.companyUuid, contratoUuid, input.hoje);
      let atualizados = 0;
      for (const l of lancamentos) {
        const vencimento = vencimentoDaCompetencia(l.competencia, contrato.diaVencimento, contrato.vencimentoCompetencia);
        if (await this.repo.aplicarRegras(manager, input.companyUuid, l.uuid, contrato, vencimento)) atualizados++;
      }
      const comFinanceiro = await this.repo.aVencerComFinanceiro(manager, input.companyUuid, contratoUuid, input.hoje);
      return { atualizados, aVencer: lancamentos.length, comFinanceiro };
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
