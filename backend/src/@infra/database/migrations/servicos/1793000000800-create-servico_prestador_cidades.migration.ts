import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoPrestadorCidades1793000000800 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_prestador_cidades (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_prestador_cidades" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        prestador_uuid uuid NOT NULL REFERENCES servico_prestadores(uuid),
        cidade_ibge varchar(7) NOT NULL,
        cidade varchar(80) NOT NULL,
        uf varchar(2) NOT NULL
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_prestador_cidades_par" ON servico_prestador_cidades (prestador_uuid, cidade_ibge) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_prestador_cidades_ibge" ON servico_prestador_cidades (company_uuid, cidade_ibge) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_prestador_cidades`);
  }
}
