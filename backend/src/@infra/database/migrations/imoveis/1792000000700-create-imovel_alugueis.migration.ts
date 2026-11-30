import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateImovelAlugueis1792000000700 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS imovel_alugueis (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_imovel_alugueis" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        contrato_uuid uuid NOT NULL REFERENCES imovel_contratos(uuid),
        competencia date NOT NULL,
        vencimento date NOT NULL,
        valor decimal(12,2) NOT NULL CHECK (valor > 0),
        multa_atraso_pct decimal(5,2) NOT NULL,
        juros_mes_pct decimal(5,2) NOT NULL,
        desconto_pontualidade_pct decimal(5,2) NULL,
        pago_em date NULL,
        valor_pago decimal(12,2) NULL CHECK (valor_pago >= 0),
        multa_valor decimal(12,2) NULL CHECK (multa_valor >= 0),
        juros_valor decimal(12,2) NULL CHECK (juros_valor >= 0),
        desconto_valor decimal(12,2) NULL CHECK (desconto_valor >= 0),
        observacoes text NULL,
        criado_por_uuid uuid NULL REFERENCES auth_users(uuid) ON DELETE SET NULL,
        CONSTRAINT "CK_imovel_alugueis_pagamento" CHECK ((pago_em IS NULL) = (valor_pago IS NULL)),
        CONSTRAINT "CK_imovel_alugueis_componentes" CHECK (pago_em IS NOT NULL OR (multa_valor IS NULL AND juros_valor IS NULL AND desconto_valor IS NULL))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_imovel_alugueis_contrato_competencia" ON imovel_alugueis (contrato_uuid, competencia) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_imovel_alugueis_vencimento" ON imovel_alugueis (company_uuid, vencimento) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_imovel_alugueis_competencia" ON imovel_alugueis (company_uuid, competencia) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS imovel_alugueis`);
  }
}
