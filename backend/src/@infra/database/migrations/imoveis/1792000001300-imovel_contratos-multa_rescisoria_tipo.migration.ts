import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Multa rescisória passa a ter tipo: 'meses' (N meses de aluguel, em multa_rescisoria_meses) ou
 * 'percentual' (% sobre os aluguéis que ainda faltam até o fim do contrato, em multa_rescisoria_pct).
 */
export class MigrationImovelContratosMultaRescisoriaTipo1792000001300 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE imovel_contratos
        ADD COLUMN IF NOT EXISTS multa_rescisoria_tipo varchar NULL
          CONSTRAINT "CK_imovel_contratos_multa_rescisoria_tipo" CHECK (multa_rescisoria_tipo IN ('meses', 'percentual')),
        ADD COLUMN IF NOT EXISTS multa_rescisoria_pct decimal(5,2) NULL
    `);
    await queryRunner.query(
      `UPDATE imovel_contratos SET multa_rescisoria_tipo = 'meses' WHERE multa_rescisoria_meses IS NOT NULL AND multa_rescisoria_tipo IS NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE imovel_contratos
        ADD CONSTRAINT "CK_imovel_contratos_multa_rescisoria" CHECK (
          -- tipo nulo com meses: gravação de código anterior a esta migration (lido como 'meses')
          (multa_rescisoria_tipo IS NULL AND multa_rescisoria_pct IS NULL)
          OR (multa_rescisoria_tipo = 'meses' AND multa_rescisoria_meses IS NOT NULL AND multa_rescisoria_pct IS NULL)
          OR (multa_rescisoria_tipo = 'percentual' AND multa_rescisoria_pct IS NOT NULL AND multa_rescisoria_meses IS NULL)
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ total }] = await queryRunner.query(`SELECT count(*)::int AS total FROM imovel_contratos WHERE multa_rescisoria_tipo = 'percentual'`);
    if (total > 0) {
      throw new Error(`Não é possível reverter: existem ${total} contrato(s) com multa rescisória percentual. Ajuste-os antes de reverter.`);
    }
    await queryRunner.query(`ALTER TABLE imovel_contratos DROP CONSTRAINT IF EXISTS "CK_imovel_contratos_multa_rescisoria"`);
    await queryRunner.query(`ALTER TABLE imovel_contratos DROP COLUMN IF EXISTS multa_rescisoria_pct`);
    await queryRunner.query(`ALTER TABLE imovel_contratos DROP COLUMN IF EXISTS multa_rescisoria_tipo`);
  }
}
