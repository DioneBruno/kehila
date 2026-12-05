import { SQL_FINANCEIRO_ATIVO } from "../financeiroAluguel/financeiroAluguelRepository";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MSG_ALUGUEL_NAO_ENCONTRADO, MSG_ALUGUEL_PAGO_SEM_ALTERAR, MSG_CANCELE_FINANCEIRO } from "../aluguel.entity";

export class DeletarAluguelRepository {
  constructor(readonly connections: ConnectionHub) {}

  /** Soft delete de lançamento não pago. */
  async deletar(companyUuid: string, uuid: string): Promise<void> {
    await this.connections.database.transaction(async (manager) => {
      const [r] = await manager.query(
        `SELECT a.pago_em IS NOT NULL AS pago, ${SQL_FINANCEIRO_ATIVO} AS financeiro
         FROM imovel_alugueis a WHERE a.deleted_at IS NULL AND a.company_uuid = $1 AND a.uuid = $2 FOR UPDATE OF a`,
        [companyUuid, uuid],
      );
      if (!r) throw new ApiError(MSG_ALUGUEL_NAO_ENCONTRADO, 404);
      if (r.pago) throw new ApiError(MSG_ALUGUEL_PAGO_SEM_ALTERAR, 409);
      if (r.financeiro) throw new ApiError(MSG_CANCELE_FINANCEIRO, 409);
      await manager.query(
        `UPDATE imovel_alugueis SET deleted_at = now(), updated_at = now() WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2`,
        [companyUuid, uuid],
      );
    });
  }
}
