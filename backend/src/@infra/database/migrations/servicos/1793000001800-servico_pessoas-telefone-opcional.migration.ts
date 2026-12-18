import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationServicoPessoasTelefoneOpcional1793000001800 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_pessoas ALTER COLUMN telefone DROP NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_pessoas ALTER COLUMN telefone SET NOT NULL`);
  }
}
