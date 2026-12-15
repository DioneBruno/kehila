import { MigrationInterface, QueryRunner } from "typeorm";

/** Boleto híbrido: com gerar_pix o boleto sai com QR Code Pix (hoje só o Sicoob usa). */
export class AddGerarPixContaBancaria1784900000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE financeiro_contas_bancarias ADD COLUMN IF NOT EXISTS gerar_pix boolean NOT NULL DEFAULT false`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE financeiro_contas_bancarias DROP COLUMN IF EXISTS gerar_pix`);
  }
}
