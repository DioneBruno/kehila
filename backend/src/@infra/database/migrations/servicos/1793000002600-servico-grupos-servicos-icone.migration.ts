import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Ícone (nome do Material Icons) em grupos e serviços, como já existe na categoria. Vazio: o app usa o ícone do
 * pai (serviço → grupo → categoria).
 */
export class MigrationServicoGruposServicosIcone1793000002600 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_grupos ADD COLUMN IF NOT EXISTS icone varchar(60) NULL`);
    await queryRunner.query(`ALTER TABLE servico_servicos ADD COLUMN IF NOT EXISTS icone varchar(60) NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_servicos DROP COLUMN IF EXISTS icone`);
    await queryRunner.query(`ALTER TABLE servico_grupos DROP COLUMN IF EXISTS icone`);
  }
}
