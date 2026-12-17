import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationIndexServicoConversasPrestador1793000001600 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_conversas_prestador" ON servico_conversas (prestador_uuid) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_servico_conversas_prestador"`);
  }
}
