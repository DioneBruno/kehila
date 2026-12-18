import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateAuthUserIdentidades1793000001700 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS auth_user_identidades (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_auth_user_identidades" PRIMARY KEY,
        user_uuid uuid NOT NULL REFERENCES auth_users(uuid) ON DELETE CASCADE,
        provedor varchar(20) NOT NULL,
        sub varchar(255) NOT NULL,
        email varchar(150) NULL
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_auth_user_identidades_provedor_sub" ON auth_user_identidades (provedor, sub) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_auth_user_identidades_user_provedor" ON auth_user_identidades (user_uuid, provedor) WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS auth_user_identidades`);
  }
}
