import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoPrestadorCategorias1793000000700 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_prestador_categorias (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_prestador_categorias" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        prestador_uuid uuid NOT NULL REFERENCES servico_prestadores(uuid),
        categoria_uuid uuid NOT NULL REFERENCES servico_categorias(uuid)
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_prestador_categorias_par" ON servico_prestador_categorias (prestador_uuid, categoria_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_prestador_categorias_categoria" ON servico_prestador_categorias (categoria_uuid) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_prestador_categorias`);
  }
}
