import { SQL_FINANCEIRO_ATIVO } from "../financeiroAluguel/financeiroAluguelRepository";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MSG_ALUGUEL_NAO_ENCONTRADO, MSG_CANCELE_FINANCEIRO } from "../aluguel.entity";

export type AluguelAlteracao = { valor?: number; vencimento?: string; observacoes?: string | null };

export class AlterarAluguelRepository {
  constructor(readonly connections: ConnectionHub) {}

  /**
   * Trava o lançamento; `montar` recebe se está pago, valida o corpo e devolve o que gravar (só as chaves presentes).
   * Alterar valor/vencimento de pago é decidido em `montar` (409).
   */
  async alterar(companyUuid: string, uuid: string, montar: (pago: boolean) => AluguelAlteracao): Promise<void> {
    await this.connections.database.transaction(async (manager) => {
      const [r] = await manager.query(
        `SELECT a.pago_em IS NOT NULL AS pago, ${SQL_FINANCEIRO_ATIVO} AS financeiro
         FROM imovel_alugueis a WHERE a.deleted_at IS NULL AND a.company_uuid = $1 AND a.uuid = $2 FOR UPDATE OF a`,
        [companyUuid, uuid],
      );
      if (!r) throw new ApiError(MSG_ALUGUEL_NAO_ENCONTRADO, 404);
      const a = montar(r.pago);
      if (r.financeiro && (a.valor !== undefined || a.vencimento !== undefined)) throw new ApiError(MSG_CANCELE_FINANCEIRO, 409);
      await manager.query(
        `UPDATE imovel_alugueis SET valor = COALESCE($3, valor), vencimento = COALESCE($4, vencimento),
           observacoes = CASE WHEN $6 THEN $5 ELSE observacoes END, updated_at = now()
         WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2`,
        [companyUuid, uuid, a.valor ?? null, a.vencimento ?? null, a.observacoes ?? null, a.observacoes !== undefined],
      );
    });
  }
}
