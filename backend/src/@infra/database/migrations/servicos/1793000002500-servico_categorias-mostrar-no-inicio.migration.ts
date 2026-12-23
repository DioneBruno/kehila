import { MigrationInterface, QueryRunner } from "typeorm";

/** `servico_categorias.mostrar_no_inicio`: a categoria aparece na faixa de categorias do início do app. */
export class MigrationServicoCategoriasMostrarNoInicio1793000002500 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_categorias ADD COLUMN IF NOT EXISTS mostrar_no_inicio boolean NOT NULL DEFAULT true`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_categorias DROP COLUMN IF EXISTS mostrar_no_inicio`);
  }
}
