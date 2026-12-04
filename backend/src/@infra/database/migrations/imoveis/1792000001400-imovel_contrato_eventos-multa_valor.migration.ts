import { MigrationInterface, QueryRunner } from "typeorm";

/** Valor da multa rescisória cobrada na rescisão (só em eventos 'rescisao'). */
export class MigrationImovelContratoEventosMultaValor1792000001400 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE imovel_contrato_eventos
        ADD COLUMN IF NOT EXISTS multa_valor decimal(12,2) NULL
          CONSTRAINT "CK_imovel_contrato_eventos_multa_valor" CHECK (multa_valor IS NULL OR (multa_valor >= 0 AND tipo = 'rescisao'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE imovel_contrato_eventos DROP COLUMN IF EXISTS multa_valor`);
  }
}
