import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateImovelDocumentoVersoes1792000001100 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS imovel_documento_versoes (
        created_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_imovel_documento_versoes" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        documento_uuid uuid NOT NULL REFERENCES imovel_documentos(uuid),
        validade date NULL,
        nome_arquivo varchar(255) NOT NULL,
        caminho varchar NOT NULL,
        content_type varchar NOT NULL,
        tamanho integer NOT NULL,
        enviado_por_uuid uuid NULL REFERENCES auth_users(uuid) ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_imovel_documento_versoes_documento" ON imovel_documento_versoes (documento_uuid, created_at DESC) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS imovel_documento_versoes`);
  }
}
