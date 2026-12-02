import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

type Pagador = { nome: string; documento: string; email: string | null; telefone: string | null };

export class EditarPagadorRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  /** Devolve false quando a cobrança não existe na empresa. */
  async salvarPagador(companyUuid: string, cobrancaUuid: string, pagador: Pagador): Promise<boolean> {
    const [cobranca] = await this.connectionHub.database!.query(
      `SELECT uuid FROM financeiro_cobrancas WHERE deleted_at IS NULL AND uuid = $1 AND company_uuid = $2`,
      [cobrancaUuid, companyUuid],
    );
    if (!cobranca) return false;
    await this.connectionHub.database!.query(
      `UPDATE financeiro_cobrancas SET
        pagador_nome = $3,
        pagador_documento = $4,
        pagador_email = $5,
        pagador_telefone = $6,
        updated_at = now()
      WHERE uuid = $1 AND company_uuid = $2`,
      [cobrancaUuid, companyUuid, pagador.nome, pagador.documento, pagador.email, pagador.telefone],
    );
    return true;
  }
}
