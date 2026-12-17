import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoPrestadores1793000000600 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_prestadores (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_prestadores" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        pessoa_uuid uuid NOT NULL REFERENCES servico_pessoas(uuid),
        descricao text NULL,
        status varchar(20) NOT NULL DEFAULT 'pendente',
        motivo_status text NULL,
        plano_uuid uuid NULL REFERENCES servico_planos(uuid),
        aprovado_em timestamptz NULL,
        aprovado_por_uuid uuid NULL REFERENCES auth_users(uuid),
        nota_media decimal(3,2) NULL,
        avaliacoes_qtd integer NOT NULL DEFAULT 0,
        CONSTRAINT "CK_servico_prestadores_status" CHECK (status IN ('pendente','aprovado','recusado','suspenso'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_prestadores_pessoa" ON servico_prestadores (pessoa_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_prestadores_company_status" ON servico_prestadores (company_uuid, status) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_prestadores`);
  }
}
