import { MigrationInterface, QueryRunner } from "typeorm";

/** Forma de pagamento e local (banco ou "Em espécie") informados na baixa do aluguel. */
export class MigrationImovelAlugueisFormaLocalPagamento1792000001500 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE imovel_alugueis
        ADD COLUMN IF NOT EXISTS forma_pagamento varchar NULL
          CONSTRAINT "CK_imovel_alugueis_forma_pagamento" CHECK (forma_pagamento IN ('boleto', 'pix', 'transferencia', 'deposito')),
        ADD COLUMN IF NOT EXISTS local_pagamento varchar(100) NULL,
        ADD CONSTRAINT "CK_imovel_alugueis_pagamento_detalhes" CHECK (pago_em IS NOT NULL OR (forma_pagamento IS NULL AND local_pagamento IS NULL))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE imovel_alugueis DROP CONSTRAINT IF EXISTS "CK_imovel_alugueis_pagamento_detalhes"`);
    await queryRunner.query(`ALTER TABLE imovel_alugueis DROP COLUMN IF EXISTS local_pagamento`);
    await queryRunner.query(`ALTER TABLE imovel_alugueis DROP COLUMN IF EXISTS forma_pagamento`);
  }
}
