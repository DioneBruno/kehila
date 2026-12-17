import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoAvisos1793000001000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_avisos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_avisos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        pedido_uuid uuid NOT NULL REFERENCES servico_pedidos(uuid),
        prestador_uuid uuid NOT NULL REFERENCES servico_prestadores(uuid),
        liberar_em timestamptz NOT NULL,
        enviado_em timestamptz NULL,
        canal varchar(5) NULL,
        erro text NULL,
        CONSTRAINT "CK_servico_avisos_canal" CHECK (canal IS NULL OR canal IN ('email','sms'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_avisos_par" ON servico_avisos (pedido_uuid, prestador_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_avisos_pendentes" ON servico_avisos (liberar_em) WHERE enviado_em IS NULL AND deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_avisos_prestador_liberar" ON servico_avisos (prestador_uuid, liberar_em) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_avisos`);
  }
}
