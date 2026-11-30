import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationImovelContratosVencimentoCompetencia1792000000900 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE imovel_contratos
        ADD COLUMN IF NOT EXISTS vencimento_competencia varchar NOT NULL DEFAULT 'mesmo_mes'
          CONSTRAINT "CK_imovel_contratos_vencimento_competencia" CHECK (vencimento_competencia IN ('mesmo_mes', 'mes_seguinte'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE imovel_contratos DROP COLUMN IF EXISTS vencimento_competencia`);
  }
}
