import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoConfig1793000000200 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_config (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_config" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        nome_app varchar(60) NOT NULL,
        cor_primaria varchar(7) NULL,
        icone_arquivo_uuid uuid NULL REFERENCES servico_arquivos(uuid),
        CONSTRAINT "CK_servico_config_cor_primaria" CHECK (cor_primaria ~ '^#[0-9a-fA-F]{6}$')
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_config_company" ON servico_config (company_uuid)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_config`);
  }
}
