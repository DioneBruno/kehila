import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Parâmetros do serviço e trajeto do pedido (serviços de transporte).
 * - `servico_servicos.pede_trajeto`: o pedido informa partida e chegada e guarda a distância.
 * - `servico_servicos.aceita_midia`: o pedido aceita áudio, fotos e vídeos.
 * - Em pedido com trajeto, latitude/longitude (e a cidade) são a partida; `destino_*` é a chegada e `distancia_km`
 *   a distância em linha reta. Destino: as duas coordenadas e a distância juntas ou nada. Cidade/UF do destino só
 *   quando a chegada cai numa cidade atendida.
 */
export class MigrationServicoTrajetoMidia1793000002400 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_servicos ADD COLUMN IF NOT EXISTS pede_trajeto boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE servico_servicos ADD COLUMN IF NOT EXISTS aceita_midia boolean NOT NULL DEFAULT true`);
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD COLUMN IF NOT EXISTS destino_latitude numeric(9,6) NULL`);
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD COLUMN IF NOT EXISTS destino_longitude numeric(9,6) NULL`);
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD COLUMN IF NOT EXISTS destino_cidade varchar(80) NULL`);
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD COLUMN IF NOT EXISTS destino_uf varchar(2) NULL`);
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD COLUMN IF NOT EXISTS distancia_km numeric(8,1) NULL`);
    await queryRunner.query(`
      ALTER TABLE servico_pedidos ADD CONSTRAINT "CK_servico_pedidos_destino"
        CHECK ((destino_latitude IS NULL AND destino_longitude IS NULL AND distancia_km IS NULL AND destino_cidade IS NULL AND destino_uf IS NULL)
            OR (destino_latitude IS NOT NULL AND destino_longitude IS NOT NULL AND distancia_km IS NOT NULL AND distancia_km >= 0
                AND destino_latitude BETWEEN -90 AND 90 AND destino_longitude BETWEEN -180 AND 180))`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_pedidos DROP CONSTRAINT IF EXISTS "CK_servico_pedidos_destino"`);
    for (const coluna of ["distancia_km", "destino_uf", "destino_cidade", "destino_longitude", "destino_latitude"]) {
      await queryRunner.query(`ALTER TABLE servico_pedidos DROP COLUMN IF EXISTS ${coluna}`);
    }
    await queryRunner.query(`ALTER TABLE servico_servicos DROP COLUMN IF EXISTS aceita_midia`);
    await queryRunner.query(`ALTER TABLE servico_servicos DROP COLUMN IF EXISTS pede_trajeto`);
  }
}
