import { MigrationInterface, QueryRunner } from "typeorm";

/** Pagamento do financeiro que deu a baixa no aluguel (baixa automática); nulo quando a baixa foi feita no aluguel. */
export class MigrationImovelAlugueisFinanceiroPagamento1792000001800 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE imovel_alugueis ADD COLUMN IF NOT EXISTS financeiro_pagamento_uuid uuid NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE imovel_alugueis DROP COLUMN IF EXISTS financeiro_pagamento_uuid`);
  }
}
