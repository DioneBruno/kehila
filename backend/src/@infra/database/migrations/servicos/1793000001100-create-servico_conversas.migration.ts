import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoConversas1793000001100 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_conversas (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_conversas" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        pedido_uuid uuid NOT NULL REFERENCES servico_pedidos(uuid),
        prestador_uuid uuid NOT NULL REFERENCES servico_prestadores(uuid),
        status varchar(20) NOT NULL DEFAULT 'ativa',
        ultima_mensagem_em timestamptz NULL,
        CONSTRAINT "CK_servico_conversas_status" CHECK (status IN ('ativa','somente_leitura'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_conversas_par" ON servico_conversas (pedido_uuid, prestador_uuid) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_conversas`);
  }
}
