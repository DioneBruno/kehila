import { MigrationInterface, QueryRunner } from "typeorm";

/** Forma de pagamento "dinheiro" na baixa do aluguel. */
export class MigrationImovelAlugueisFormaPagamentoDinheiro1792000001600 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE imovel_alugueis DROP CONSTRAINT IF EXISTS "CK_imovel_alugueis_forma_pagamento"`);
    await queryRunner.query(`
      ALTER TABLE imovel_alugueis
        ADD CONSTRAINT "CK_imovel_alugueis_forma_pagamento" CHECK (forma_pagamento IN ('dinheiro', 'boleto', 'pix', 'transferencia', 'deposito'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ total }] = await queryRunner.query(`SELECT count(*)::int AS total FROM imovel_alugueis WHERE forma_pagamento = 'dinheiro'`);
    if (total > 0) {
      throw new Error(`Não é possível reverter: existem ${total} baixa(s) de aluguel em dinheiro. Ajuste-as antes de reverter.`);
    }
    await queryRunner.query(`ALTER TABLE imovel_alugueis DROP CONSTRAINT IF EXISTS "CK_imovel_alugueis_forma_pagamento"`);
    await queryRunner.query(`
      ALTER TABLE imovel_alugueis
        ADD CONSTRAINT "CK_imovel_alugueis_forma_pagamento" CHECK (forma_pagamento IN ('boleto', 'pix', 'transferencia', 'deposito'))
    `);
  }
}
