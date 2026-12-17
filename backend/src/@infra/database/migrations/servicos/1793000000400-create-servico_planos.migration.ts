import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoPlanos1793000000400 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_planos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_planos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        nome varchar(60) NOT NULL,
        prioridade smallint NOT NULL,
        atraso_aviso_minutos integer NOT NULL DEFAULT 0,
        valor_mensal decimal(12,2) NOT NULL DEFAULT 0,
        dias_gratis integer NOT NULL DEFAULT 0,
        ativo boolean NOT NULL DEFAULT true
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_planos_prioridade" ON servico_planos (company_uuid, prioridade) WHERE deleted_at IS NULL AND ativo`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_planos`);
  }
}
