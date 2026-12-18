import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationServicoArvore1793000002100 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const [{ em_uso }] = await queryRunner.query(
      `SELECT EXISTS(SELECT 1 FROM servico_pedidos) OR EXISTS(SELECT 1 FROM servico_prestador_categorias WHERE deleted_at IS NULL) AS em_uso`,
    );
    if (em_uso) throw new Error("servico-arvore: há pedidos ou prestadores ligados a categorias; mapeie para serviços antes de migrar");
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_grupos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_grupos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        categoria_uuid uuid NOT NULL REFERENCES servico_categorias(uuid),
        nome varchar(80) NOT NULL,
        ordem smallint NOT NULL DEFAULT 0,
        ativo boolean NOT NULL DEFAULT true
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_grupos_nome" ON servico_grupos (categoria_uuid, lower(nome)) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_servicos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_servicos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        grupo_uuid uuid NOT NULL REFERENCES servico_grupos(uuid),
        nome varchar(80) NOT NULL,
        ordem smallint NOT NULL DEFAULT 0,
        ativo boolean NOT NULL DEFAULT true
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_servicos_nome" ON servico_servicos (grupo_uuid, lower(nome)) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_prestador_servicos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_prestador_servicos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        prestador_uuid uuid NOT NULL REFERENCES servico_prestadores(uuid),
        servico_uuid uuid NOT NULL REFERENCES servico_servicos(uuid)
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_prestador_servicos_par" ON servico_prestador_servicos (prestador_uuid, servico_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_prestador_servicos_servico" ON servico_prestador_servicos (servico_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD COLUMN IF NOT EXISTS servico_uuid uuid NOT NULL REFERENCES servico_servicos(uuid)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_servico_pedidos_servico" ON servico_pedidos (servico_uuid)`);
    await queryRunner.query(`DROP TABLE IF EXISTS servico_prestador_categorias`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_prestador_categorias (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_prestador_categorias" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        prestador_uuid uuid NOT NULL REFERENCES servico_prestadores(uuid),
        categoria_uuid uuid NOT NULL REFERENCES servico_categorias(uuid)
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_prestador_categorias_par" ON servico_prestador_categorias (prestador_uuid, categoria_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_prestador_categorias_categoria" ON servico_prestador_categorias (categoria_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_servico_pedidos_servico"`);
    await queryRunner.query(`ALTER TABLE servico_pedidos DROP COLUMN IF EXISTS servico_uuid`);
    await queryRunner.query(`DROP TABLE IF EXISTS servico_prestador_servicos`);
    await queryRunner.query(`DROP TABLE IF EXISTS servico_servicos`);
    await queryRunner.query(`DROP TABLE IF EXISTS servico_grupos`);
  }
}
