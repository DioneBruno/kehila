import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export class EditarValorCobrancaRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  /** Devolve false quando a cobrança não existe na empresa. */
  async salvarValor(companyUuid: string, cobrancaUuid: string, valor: number): Promise<boolean> {
    const [cobranca] = await this.connectionHub.database.query(
      `SELECT uuid FROM financeiro_cobrancas WHERE deleted_at IS NULL AND uuid = $1 AND company_uuid = $2`,
      [cobrancaUuid, companyUuid],
    );
    if (!cobranca) return false;
    await this.connectionHub.database.query(`UPDATE financeiro_cobrancas SET valor = $3, updated_at = now() WHERE uuid = $1 AND company_uuid = $2`, [
      cobrancaUuid,
      companyUuid,
      valor,
    ]);
    return true;
  }
}
