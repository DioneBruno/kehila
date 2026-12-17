import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoMensagens1793000001200 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_mensagens (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_mensagens" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        conversa_uuid uuid NOT NULL REFERENCES servico_conversas(uuid),
        autor_pessoa_uuid uuid NULL REFERENCES servico_pessoas(uuid),
        texto text NULL,
        arquivo_uuid uuid NULL REFERENCES servico_arquivos(uuid),
        sistema boolean NOT NULL DEFAULT false,
        lida_em timestamptz NULL,
        CONSTRAINT "CK_servico_mensagens_conteudo" CHECK (texto IS NOT NULL OR arquivo_uuid IS NOT NULL OR sistema)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_mensagens_conversa" ON servico_mensagens (conversa_uuid, created_at) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_mensagens`);
  }
}
