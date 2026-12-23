import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Imagem e destaque no início do app para grupo e serviço: novos donos de arquivo `grupo` e `servico`,
 * colunas `imagem_arquivo_uuid` e `mostrar_inicio` em `servico_grupos` e `servico_servicos`.
 */
export class MigrationServicoGruposServicosImagemInicio1793000002400 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_arquivos DROP CONSTRAINT IF EXISTS "CK_servico_arquivos_dono_tipo"`);
    await queryRunner.query(
      `ALTER TABLE servico_arquivos ADD CONSTRAINT "CK_servico_arquivos_dono_tipo" CHECK (dono_tipo IN ('pedido','portfolio','mensagem','foto_pessoa','icone_app','categoria','grupo','servico'))`,
    );
    for (const tabela of ["servico_grupos", "servico_servicos"]) {
      await queryRunner.query(`ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS imagem_arquivo_uuid uuid NULL REFERENCES servico_arquivos(uuid)`);
      await queryRunner.query(`ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS mostrar_inicio boolean NOT NULL DEFAULT false`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const tabela of ["servico_grupos", "servico_servicos"]) {
      await queryRunner.query(`ALTER TABLE ${tabela} DROP COLUMN IF EXISTS mostrar_inicio`);
      await queryRunner.query(`ALTER TABLE ${tabela} DROP COLUMN IF EXISTS imagem_arquivo_uuid`);
    }
    await queryRunner.query(`DELETE FROM servico_arquivos WHERE dono_tipo IN ('grupo','servico')`);
    await queryRunner.query(`ALTER TABLE servico_arquivos DROP CONSTRAINT IF EXISTS "CK_servico_arquivos_dono_tipo"`);
    await queryRunner.query(
      `ALTER TABLE servico_arquivos ADD CONSTRAINT "CK_servico_arquivos_dono_tipo" CHECK (dono_tipo IN ('pedido','portfolio','mensagem','foto_pessoa','icone_app','categoria'))`,
    );
  }
}
