import { MigrationInterface, QueryRunner } from "typeorm";

/** Local exato do serviço (opcional), marcado no mapa ou pela localização do aparelho. Os dois juntos ou nenhum. */
export class MigrationServicoPedidosLatitudeLongitude1793000002200 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD COLUMN IF NOT EXISTS latitude numeric(9,6) NULL`);
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD COLUMN IF NOT EXISTS longitude numeric(9,6) NULL`);
    await queryRunner.query(`
      ALTER TABLE servico_pedidos ADD CONSTRAINT "CK_servico_pedidos_lat_lng"
        CHECK ((latitude IS NULL AND longitude IS NULL)
            OR (latitude IS NOT NULL AND longitude IS NOT NULL AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_pedidos DROP CONSTRAINT IF EXISTS "CK_servico_pedidos_lat_lng"`);
    await queryRunner.query(`ALTER TABLE servico_pedidos DROP COLUMN IF EXISTS longitude`);
    await queryRunner.query(`ALTER TABLE servico_pedidos DROP COLUMN IF EXISTS latitude`);
  }
}
