import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoOcorrencias1793000001400 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_ocorrencias (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_ocorrencias" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        pedido_uuid uuid NOT NULL REFERENCES servico_pedidos(uuid),
        prestador_uuid uuid NOT NULL REFERENCES servico_prestadores(uuid),
        cliente_uuid uuid NOT NULL REFERENCES servico_pessoas(uuid),
        tipo varchar(20) NOT NULL DEFAULT 'nao_realizado',
        relato text NULL,
        status varchar(20) NOT NULL DEFAULT 'aberta',
        resolvida_por_uuid uuid NULL REFERENCES auth_users(uuid),
        resolvida_em timestamptz NULL,
        observacao_empresa text NULL,
        CONSTRAINT "CK_servico_ocorrencias_tipo" CHECK (tipo IN ('nao_realizado')),
        CONSTRAINT "CK_servico_ocorrencias_status" CHECK (status IN ('aberta','resolvida'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_ocorrencias_pedido" ON servico_ocorrencias (pedido_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_ocorrencias_status" ON servico_ocorrencias (company_uuid, status) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_ocorrencias`);
  }
}
