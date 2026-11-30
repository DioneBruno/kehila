import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateImovelDocumentos1792000001000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS imovel_documentos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_imovel_documentos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        imovel_uuid uuid NULL REFERENCES imovel_imoveis(uuid),
        pessoa_uuid uuid NULL REFERENCES imovel_pessoas(uuid),
        nome varchar(120) NOT NULL,
        observacoes text NULL,
        CONSTRAINT "CK_imovel_documentos_dono" CHECK ((imovel_uuid IS NULL) <> (pessoa_uuid IS NULL))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_imovel_documentos_imovel_uuid" ON imovel_documentos (imovel_uuid) WHERE deleted_at IS NULL AND imovel_uuid IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_imovel_documentos_pessoa_uuid" ON imovel_documentos (pessoa_uuid) WHERE deleted_at IS NULL AND pessoa_uuid IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_imovel_documentos_company_nome" ON imovel_documentos (company_uuid, nome) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS imovel_documentos`);
  }
}
