import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoPessoas1793000000500 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_pessoas (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_pessoas" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        user_uuid uuid NOT NULL REFERENCES auth_users(uuid),
        tipo varchar(2) NOT NULL,
        documento varchar(14) NULL,
        nome varchar(150) NOT NULL,
        nome_fantasia varchar(150) NULL,
        telefone varchar(11) NOT NULL,
        email varchar(150) NULL,
        cep varchar(8) NULL,
        logradouro varchar(150) NULL,
        numero varchar(20) NULL,
        complemento varchar(80) NULL,
        bairro varchar(80) NULL,
        cidade varchar(80) NULL,
        uf varchar(2) NULL,
        cidade_ibge varchar(7) NULL,
        eh_cliente boolean NOT NULL DEFAULT false,
        eh_prestador boolean NOT NULL DEFAULT false,
        foto_arquivo_uuid uuid NULL REFERENCES servico_arquivos(uuid),
        CONSTRAINT "CK_servico_pessoas_tipo" CHECK (tipo IN ('PF','PJ'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_pessoas_user" ON servico_pessoas (company_uuid, user_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_pessoas_telefone" ON servico_pessoas (company_uuid, telefone) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_pessoas_documento" ON servico_pessoas (company_uuid, documento) WHERE deleted_at IS NULL AND documento IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE servico_arquivos ADD CONSTRAINT "FK_servico_arquivos_enviado_por" FOREIGN KEY (enviado_por_pessoa_uuid) REFERENCES servico_pessoas(uuid)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_arquivos DROP CONSTRAINT IF EXISTS "FK_servico_arquivos_enviado_por"`);
    await queryRunner.query(`DROP TABLE IF EXISTS servico_pessoas`);
  }
}
