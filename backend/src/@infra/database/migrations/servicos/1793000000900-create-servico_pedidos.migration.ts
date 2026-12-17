import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoPedidos1793000000900 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_pedidos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_pedidos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        cliente_uuid uuid NOT NULL REFERENCES servico_pessoas(uuid),
        categoria_uuid uuid NOT NULL REFERENCES servico_categorias(uuid),
        titulo varchar(120) NOT NULL,
        descricao text NULL,
        quando varchar(60) NULL,
        cep varchar(8) NULL,
        logradouro varchar(150) NULL,
        numero varchar(20) NULL,
        complemento varchar(80) NULL,
        bairro varchar(80) NULL,
        cidade varchar(80) NULL,
        uf varchar(2) NULL,
        cidade_ibge varchar(7) NULL,
        status varchar(20) NOT NULL DEFAULT 'aberto',
        prestador_contratado_uuid uuid NULL REFERENCES servico_prestadores(uuid),
        contratado_em timestamptz NULL,
        finalizado_em timestamptz NULL,
        cancelado_em timestamptz NULL,
        expira_em timestamptz NULL,
        CONSTRAINT "CK_servico_pedidos_status" CHECK (status IN ('aberto','contratado','finalizado','avaliado','cancelado','nao_realizado','expirado'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_pedidos_busca" ON servico_pedidos (company_uuid, status, categoria_uuid, cidade_ibge) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_servico_pedidos_cliente" ON servico_pedidos (cliente_uuid) WHERE deleted_at IS NULL`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_pedidos_prestador" ON servico_pedidos (prestador_contratado_uuid) WHERE deleted_at IS NULL AND prestador_contratado_uuid IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_pedidos`);
  }
}
