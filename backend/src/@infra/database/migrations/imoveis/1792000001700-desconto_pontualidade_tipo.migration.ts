import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Desconto de pontualidade passa a ter tipo: 'percentual' (% do aluguel, em desconto_pontualidade_pct) ou
 * 'valor' (valor fixo em reais, em desconto_pontualidade_valor). Vale para o contrato e para o lançamento,
 * que copia as regras do contrato.
 */
export class MigrationDescontoPontualidadeTipo1792000001700 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const tabela of ["imovel_contratos", "imovel_alugueis"]) {
      await queryRunner.query(`
        ALTER TABLE ${tabela}
          ADD COLUMN IF NOT EXISTS desconto_pontualidade_tipo varchar NOT NULL DEFAULT 'percentual'
            CONSTRAINT "CK_${tabela}_desconto_pontualidade_tipo" CHECK (desconto_pontualidade_tipo IN ('percentual', 'valor')),
          ADD COLUMN IF NOT EXISTS desconto_pontualidade_valor decimal(12,2) NULL
      `);
      await queryRunner.query(`
        ALTER TABLE ${tabela}
          ADD CONSTRAINT "CK_${tabela}_desconto_pontualidade" CHECK (
            (desconto_pontualidade_tipo = 'percentual' AND desconto_pontualidade_valor IS NULL)
            OR (desconto_pontualidade_tipo = 'valor' AND desconto_pontualidade_pct IS NULL)
          )
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const tabela of ["imovel_contratos", "imovel_alugueis"]) {
      const [{ total }] = await queryRunner.query(`SELECT count(*)::int AS total FROM ${tabela} WHERE desconto_pontualidade_tipo = 'valor'`);
      if (total > 0) {
        throw new Error(
          `Não é possível reverter: ${tabela} tem ${total} registro(s) com desconto de pontualidade em valor. Ajuste-os antes de reverter.`,
        );
      }
    }
    for (const tabela of ["imovel_contratos", "imovel_alugueis"]) {
      await queryRunner.query(`ALTER TABLE ${tabela} DROP CONSTRAINT IF EXISTS "CK_${tabela}_desconto_pontualidade"`);
      await queryRunner.query(`ALTER TABLE ${tabela} DROP COLUMN IF EXISTS desconto_pontualidade_valor`);
      await queryRunner.query(`ALTER TABLE ${tabela} DROP COLUMN IF EXISTS desconto_pontualidade_tipo`);
    }
  }
}
