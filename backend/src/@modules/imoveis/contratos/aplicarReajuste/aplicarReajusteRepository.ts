import { SQL_FINANCEIRO_ATIVO } from "../../alugueis/financeiroAluguel/financeiroAluguelRepository";
import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ContratoStatus } from "../../shared/imoveis.tipos";
import { MSG_CONTRATO_NAO_ENCONTRADO, MSG_CONTRATO_NAO_VIGENTE } from "../contrato.entity";

export type ContratoParaReajuste = {
  uuid: string;
  status: ContratoStatus;
  inicio: string;
  valorAluguel: number;
  indiceReajuste: string;
  /** Data do último evento `reajuste` não excluído; null se nunca reajustou. */
  ultimoReajuste: string | null;
};

export type ReajusteDecidido = {
  data: string;
  descricao: string;
  percentual: number;
  valorNovo: number;
};

export type ReajusteAplicado = { eventoUuid: string; valorAnterior: number; valorNovo: number; lancamentosAtualizados: number };

export class AplicarReajusteRepository {
  constructor(readonly connections: ConnectionHub) {}

  /**
   * Trava o contrato vigente (FOR UPDATE), deixa `decidir` aplicar as regras sobre o estado travado,
   * grava o evento, atualiza o contrato e reajusta os lançamentos não pagos na mesma transação.
   */
  async aplicar(
    companyUuid: string,
    userUuid: string | null,
    contratoUuid: string,
    decidir: (atual: ContratoParaReajuste) => ReajusteDecidido,
  ): Promise<ReajusteAplicado> {
    return this.connections.database.transaction(async (manager) => {
      const [atual]: Omit<ContratoParaReajuste, "ultimoReajuste">[] = await manager.query(
        `SELECT uuid, status, TO_CHAR(inicio, 'YYYY-MM-DD') AS inicio, valor_aluguel::float8 AS "valorAluguel", indice_reajuste AS "indiceReajuste"
         FROM imovel_contratos WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL FOR UPDATE`,
        [contratoUuid, companyUuid],
      );
      if (!atual) throw new ApiError(MSG_CONTRATO_NAO_ENCONTRADO, 404);
      if (atual.status !== "vigente") throw new ApiError(MSG_CONTRATO_NAO_VIGENTE, 409);

      const [ultimo] = await manager.query(
        `SELECT TO_CHAR(MAX(data), 'YYYY-MM-DD') AS data FROM imovel_contrato_eventos
         WHERE contrato_uuid = $1 AND company_uuid = $2 AND tipo = 'reajuste' AND deleted_at IS NULL`,
        [contratoUuid, companyUuid],
      );

      const r = decidir({ ...atual, ultimoReajuste: ultimo?.data ?? null });
      const eventoUuid = randomUUID();
      await manager.query(
        `INSERT INTO imovel_contrato_eventos (
           uuid, company_uuid, contrato_uuid, tipo, data, descricao, valor_anterior, valor_novo, percentual, criado_por_uuid
         ) VALUES ($1, $2, $3, 'reajuste', $4, $5, $6, $7, $8, $9)`,
        [eventoUuid, companyUuid, contratoUuid, r.data, r.descricao, atual.valorAluguel, r.valorNovo, r.percentual, userUuid],
      );
      await manager.query(
        `UPDATE imovel_contratos SET valor_aluguel = $1, mes_reajuste = $2, updated_at = now() WHERE uuid = $3 AND company_uuid = $4`,
        [r.valorNovo, Number(r.data.slice(5, 7)), contratoUuid, companyUuid],
      );
      const [, atualizados] = await manager.query(
        `UPDATE imovel_alugueis a SET valor = ROUND(a.valor * (1 + $1::numeric / 100), 2), updated_at = now()
         WHERE a.contrato_uuid = $2 AND a.company_uuid = $3 AND a.pago_em IS NULL AND a.deleted_at IS NULL
           AND a.competencia >= date_trunc('month', $4::date) AND NOT ${SQL_FINANCEIRO_ATIVO}`,
        [r.percentual, contratoUuid, companyUuid, r.data],
      );
      return { eventoUuid, valorAnterior: atual.valorAluguel, valorNovo: r.valorNovo, lancamentosAtualizados: atualizados };
    });
  }
}
