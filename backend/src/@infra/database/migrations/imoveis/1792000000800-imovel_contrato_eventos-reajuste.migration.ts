import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationImovelContratoEventosReajuste1792000000800 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE imovel_contrato_eventos DROP CONSTRAINT IF EXISTS "imovel_contrato_eventos_tipo_check"`);
    await queryRunner.query(`
      ALTER TABLE imovel_contrato_eventos
        ADD CONSTRAINT "imovel_contrato_eventos_tipo_check" CHECK (tipo IN ('renovacao', 'aditivo', 'encerramento', 'rescisao', 'reajuste'))
    `);
    await queryRunner.query(`ALTER TABLE imovel_contrato_eventos ADD COLUMN IF NOT EXISTS percentual decimal(7,4) NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ total }] = await queryRunner.query(`SELECT count(*)::int AS total FROM imovel_contrato_eventos WHERE tipo = 'reajuste'`);
    if (total > 0) {
      throw new Error(`Não é possível reverter: existem ${total} evento(s) de reajuste em imovel_contrato_eventos. Remova-os antes de reverter.`);
    }
    await queryRunner.query(`ALTER TABLE imovel_contrato_eventos DROP COLUMN IF EXISTS percentual`);
    await queryRunner.query(`ALTER TABLE imovel_contrato_eventos DROP CONSTRAINT IF EXISTS "imovel_contrato_eventos_tipo_check"`);
    await queryRunner.query(`
      ALTER TABLE imovel_contrato_eventos
        ADD CONSTRAINT "imovel_contrato_eventos_tipo_check" CHECK (tipo IN ('renovacao', 'aditivo', 'encerramento', 'rescisao'))
    `);
  }
}
