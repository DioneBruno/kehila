import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationServicoConfigGoogleClientId1793000001900 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_config ADD COLUMN IF NOT EXISTS google_client_id varchar(200) NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_config DROP COLUMN IF EXISTS google_client_id`);
  }
}
