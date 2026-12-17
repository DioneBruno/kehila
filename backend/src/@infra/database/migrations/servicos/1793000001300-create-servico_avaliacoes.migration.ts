import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoAvaliacoes1793000001300 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_avaliacoes (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_avaliacoes" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        pedido_uuid uuid NOT NULL REFERENCES servico_pedidos(uuid),
        prestador_uuid uuid NOT NULL REFERENCES servico_prestadores(uuid),
        cliente_uuid uuid NOT NULL REFERENCES servico_pessoas(uuid),
        nota smallint NOT NULL,
        comentario text NULL,
        comentario_oculto boolean NOT NULL DEFAULT false,
        CONSTRAINT "CK_servico_avaliacoes_nota" CHECK (nota BETWEEN 1 AND 5)
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_avaliacoes_pedido" ON servico_avaliacoes (pedido_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_avaliacoes_prestador" ON servico_avaliacoes (prestador_uuid) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_avaliacoes`);
  }
}
