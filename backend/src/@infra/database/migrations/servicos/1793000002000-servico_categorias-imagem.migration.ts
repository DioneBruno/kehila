import { MigrationInterface, QueryRunner } from "typeorm";

/** Imagem da categoria: novo dono de arquivo `categoria` e a coluna que aponta para ele. */
export class MigrationServicoCategoriasImagem1793000002000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_arquivos DROP CONSTRAINT IF EXISTS "CK_servico_arquivos_dono_tipo"`);
    await queryRunner.query(
      `ALTER TABLE servico_arquivos ADD CONSTRAINT "CK_servico_arquivos_dono_tipo" CHECK (dono_tipo IN ('pedido','portfolio','mensagem','foto_pessoa','icone_app','categoria'))`,
    );
    await queryRunner.query(
      `ALTER TABLE servico_categorias ADD COLUMN IF NOT EXISTS imagem_arquivo_uuid uuid NULL REFERENCES servico_arquivos(uuid)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_categorias DROP COLUMN IF EXISTS imagem_arquivo_uuid`);
    await queryRunner.query(`ALTER TABLE servico_arquivos DROP CONSTRAINT IF EXISTS "CK_servico_arquivos_dono_tipo"`);
    await queryRunner.query(
      `ALTER TABLE servico_arquivos ADD CONSTRAINT "CK_servico_arquivos_dono_tipo" CHECK (dono_tipo IN ('pedido','portfolio','mensagem','foto_pessoa','icone_app'))`,
    );
  }
}
