import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoEmailEnvios1793000001500 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_email_envios (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_email_envios" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        conversa_uuid uuid NOT NULL REFERENCES servico_conversas(uuid),
        destinatario_pessoa_uuid uuid NOT NULL REFERENCES servico_pessoas(uuid),
        enviado_em timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_email_envios_par" ON servico_email_envios (conversa_uuid, destinatario_pessoa_uuid)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_email_envios`);
  }
}
