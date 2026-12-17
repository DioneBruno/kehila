import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoArquivos1793000000100 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_arquivos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_arquivos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        dono_tipo varchar(20) NOT NULL,
        dono_uuid uuid NULL,
        midia varchar(10) NOT NULL,
        path varchar(255) NOT NULL,
        mime varchar(100) NULL,
        tamanho_bytes bigint NULL,
        duracao_segundos integer NULL,
        confirmado boolean NOT NULL DEFAULT false,
        enviado_por_pessoa_uuid uuid NULL,
        CONSTRAINT "CK_servico_arquivos_dono_tipo" CHECK (dono_tipo IN ('pedido','portfolio','mensagem','foto_pessoa','icone_app')),
        CONSTRAINT "CK_servico_arquivos_midia" CHECK (midia IN ('foto','video','audio'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_arquivos_dono" ON servico_arquivos (company_uuid, dono_tipo, dono_uuid) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_arquivos`);
  }
}
