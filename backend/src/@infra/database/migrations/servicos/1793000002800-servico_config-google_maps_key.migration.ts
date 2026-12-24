import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationServicoConfigGoogleMapsKey1793000002800 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_config ADD COLUMN IF NOT EXISTS google_maps_key varchar(100) NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_config DROP COLUMN IF EXISTS google_maps_key`);
  }
}
