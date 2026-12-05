import { SQL_FINANCEIRO_ATIVO } from "../../alugueis/financeiroAluguel/financeiroAluguelRepository";
import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ContratoEventoTipo, ContratoStatus, MultaRescisoriaTipo } from "../../shared/imoveis.tipos";
import { MSG_CONTRATO_NAO_ENCONTRADO, MSG_CONTRATO_NAO_VIGENTE } from "../contrato.entity";
import { competenciasDoContrato, msgAlugueisComFinanceiro, somarMeses } from "../../alugueis/aluguel.entity";

export type ContratoAtual = {
  uuid: string;
  imovelUuid: string;
  status: ContratoStatus;
  inicio: string;
  fim: string;
  valorAluguel: number;
  multaRescisoriaTipo: MultaRescisoriaTipo | null;
  multaRescisoriaMeses: number | null;
  multaRescisoriaPct: number | null;
};

export type EventoDecidido = {
  tipo: ContratoEventoTipo;
  data: string;
  descricao: string;
  valorAnterior: number | null;
  valorNovo: number | null;
  fimAnterior: string | null;
  fimNovo: string | null;
  /** Multa rescisória cobrada (só na rescisão). */
  multaValor: number | null;
  /** Novo status quando o evento encerra o contrato (o imóvel volta para 'livre'). */
  statusNovo: Exclude<ContratoStatus, "vigente"> | null;
};

export class RegistrarEventoContratoRepository {
  constructor(readonly connections: ConnectionHub) {}

  /**
   * Trava o contrato vigente (FOR UPDATE), deixa `decidir` aplicar as regras sobre o estado travado,
   * grava o evento e atualiza contrato (e imóvel, se encerrou) na mesma transação.
   */
  async registrar(
    companyUuid: string,
    userUuid: string | null,
    contratoUuid: string,
    decidir: (atual: ContratoAtual) => EventoDecidido,
  ): Promise<string> {
    return this.connections.database.transaction(async (manager) => {
      const [atual]: ContratoAtual[] = await manager.query(
        `SELECT uuid, imovel_uuid AS "imovelUuid", status, TO_CHAR(inicio, 'YYYY-MM-DD') AS inicio, TO_CHAR(fim, 'YYYY-MM-DD') AS fim,
                valor_aluguel::float8 AS "valorAluguel",
                COALESCE(multa_rescisoria_tipo, CASE WHEN multa_rescisoria_meses IS NOT NULL THEN 'meses' END) AS "multaRescisoriaTipo",
                multa_rescisoria_meses::float8 AS "multaRescisoriaMeses", multa_rescisoria_pct::float8 AS "multaRescisoriaPct"
         FROM imovel_contratos WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL FOR UPDATE`,
        [contratoUuid, companyUuid],
      );
      if (!atual) throw new ApiError(MSG_CONTRATO_NAO_ENCONTRADO, 404);
      if (atual.status !== "vigente") throw new ApiError(MSG_CONTRATO_NAO_VIGENTE, 409);

      const e = decidir(atual);
      const eventoUuid = randomUUID();
      await manager.query(
        `INSERT INTO imovel_contrato_eventos (
           uuid, company_uuid, contrato_uuid, tipo, data, descricao, valor_anterior, valor_novo, fim_anterior, fim_novo, criado_por_uuid, multa_valor
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          eventoUuid,
          companyUuid,
          contratoUuid,
          e.tipo,
          e.data,
          e.descricao,
          e.valorAnterior,
          e.valorNovo,
          e.fimAnterior,
          e.fimNovo,
          userUuid,
          e.multaValor,
        ],
      );

      if (e.statusNovo) {
        await manager.query(`UPDATE imovel_contratos SET status = $1, encerrado_em = $2, updated_at = now() WHERE uuid = $3 AND company_uuid = $4`, [
          e.statusNovo,
          e.data,
          contratoUuid,
          companyUuid,
        ]);
        await manager.query(
          `UPDATE imovel_imoveis SET situacao = 'livre', updated_at = now() WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`,
          [atual.imovelUuid, companyUuid],
        );
      } else {
        await manager.query(
          `UPDATE imovel_contratos SET fim = COALESCE($1::date, fim), valor_aluguel = COALESCE($2::numeric, valor_aluguel), updated_at = now()
           WHERE uuid = $3 AND company_uuid = $4`,
          [e.fimNovo, e.valorNovo, contratoUuid, companyUuid],
        );
      }

      // Lançamentos já gerados à frente e não pagos acompanham o contrato:
      // saem os que ficaram depois do encerramento/novo fim e o novo valor vale a partir do mês do evento.
      const primeiraForaDoContrato = e.statusNovo
        ? somarMeses(`${e.data.slice(0, 7)}-01`, 1)
        : e.fimNovo
          ? somarMeses(competenciasDoContrato(atual.inicio, e.fimNovo).at(-1) ?? `${atual.inicio.slice(0, 7)}-01`, 1)
          : null;
      if (primeiraForaDoContrato) {
        const comFinanceiro: { competencia: string }[] = await manager.query(
          `SELECT a.competencia::text AS competencia FROM imovel_alugueis a
           WHERE a.contrato_uuid = $1 AND a.company_uuid = $2 AND a.pago_em IS NULL AND a.deleted_at IS NULL AND a.competencia >= $3::date
             AND ${SQL_FINANCEIRO_ATIVO}
           ORDER BY a.competencia`,
          [contratoUuid, companyUuid, primeiraForaDoContrato],
        );
        if (comFinanceiro.length) throw new ApiError(msgAlugueisComFinanceiro(comFinanceiro.map((l) => l.competencia)), 409);
        await manager.query(
          `UPDATE imovel_alugueis SET deleted_at = now(), updated_at = now()
           WHERE contrato_uuid = $1 AND company_uuid = $2 AND pago_em IS NULL AND deleted_at IS NULL AND competencia >= $3::date`,
          [contratoUuid, companyUuid, primeiraForaDoContrato],
        );
      }
      if (e.valorNovo !== null) {
        await manager.query(
          `UPDATE imovel_alugueis a SET valor = $1, updated_at = now()
           WHERE a.contrato_uuid = $2 AND a.company_uuid = $3 AND a.pago_em IS NULL AND a.deleted_at IS NULL
             AND a.competencia >= date_trunc('month', $4::date) AND NOT ${SQL_FINANCEIRO_ATIVO}`,
          [e.valorNovo, contratoUuid, companyUuid, e.data],
        );
      }
      return eventoUuid;
    });
  }
}
