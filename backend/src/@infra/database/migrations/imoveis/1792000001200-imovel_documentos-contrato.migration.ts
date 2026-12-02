import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationImovelDocumentosContrato1792000001200 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE imovel_documentos ADD COLUMN IF NOT EXISTS contrato_uuid uuid NULL REFERENCES imovel_contratos(uuid)`);
    await queryRunner.query(`ALTER TABLE imovel_documentos DROP CONSTRAINT IF EXISTS "CK_imovel_documentos_dono"`);
    await queryRunner.query(
      `ALTER TABLE imovel_documentos ADD CONSTRAINT "CK_imovel_documentos_dono" CHECK (num_nonnulls(imovel_uuid, pessoa_uuid, contrato_uuid) = 1)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_imovel_documentos_contrato_uuid" ON imovel_documentos (contrato_uuid) WHERE deleted_at IS NULL AND contrato_uuid IS NOT NULL`,
    );
  }

  // Falha de propósito se houver documentos de contrato: a regra antiga não os aceita e apagá-los perderia dados.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE imovel_documentos DROP CONSTRAINT IF EXISTS "CK_imovel_documentos_dono"`);
    await queryRunner.query(
      `ALTER TABLE imovel_documentos ADD CONSTRAINT "CK_imovel_documentos_dono" CHECK ((imovel_uuid IS NULL) <> (pessoa_uuid IS NULL))`,
    );
    await queryRunner.query(`ALTER TABLE imovel_documentos DROP COLUMN IF EXISTS contrato_uuid`);
  }
}
