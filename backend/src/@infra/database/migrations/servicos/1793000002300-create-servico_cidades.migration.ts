import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Cidades atendidas pela empresa, cada uma com um ou mais polígonos (perímetros). Pedido com latitude/longitude cai na
 * cidade cujo polígono contém o ponto. `poligonos` é uma lista de polígonos; cada polígono, uma lista de
 * `{ latitude, longitude }` (sem repetir o primeiro ponto no fim).
 */
export class MigrationCreateServicoCidades1793000002300 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_cidades (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_cidades" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        cidade_ibge varchar(7) NOT NULL,
        cidade varchar(80) NOT NULL,
        uf varchar(2) NOT NULL,
        poligonos jsonb NOT NULL DEFAULT '[]'::jsonb
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_cidades_empresa_ibge" ON servico_cidades (company_uuid, cidade_ibge) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_cidades`);
  }
}
