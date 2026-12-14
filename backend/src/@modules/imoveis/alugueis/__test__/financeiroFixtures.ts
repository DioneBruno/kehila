import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";

/** Dados de teste para aluguel + financeiro. Cada arquivo de teste usa a própria empresa. */
export function fixturesFinanceiro(companyUuid: string, userUuid: string, tenant: string) {
  let seq = 0;
  const doc = () => String(40000000000 + Math.floor(Math.random() * 1e9) + ++seq);

  async function preparar() {
    await dataSource.query(
      `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Financeiro Aluguel', '00000000000000') ON CONFLICT DO NOTHING`,
      [companyUuid, tenant],
    );
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Usuário Teste Financeiro') ON CONFLICT DO NOTHING`, [userUuid]);
  }

  async function limpar() {
    await dataSource.query(`DELETE FROM financeiro_pagamentos WHERE company_uuid = $1`, [companyUuid]);
    await dataSource.query(`DELETE FROM financeiro_cobrancas WHERE company_uuid = $1`, [companyUuid]);
    await dataSource.query(`DELETE FROM financeiro_contas_bancarias WHERE company_uuid = $1`, [companyUuid]);
    for (const tabela of ["imovel_contrato_eventos", "imovel_alugueis", "imovel_contratos", "imovel_imoveis", "imovel_pessoas"]) {
      await dataSource.query(`DELETE FROM ${tabela} WHERE company_uuid = $1`, [companyUuid]);
    }
  }

  async function encerrar() {
    await limpar();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = $1`, [companyUuid]);
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = $1`, [userUuid]);
  }

  async function contaBancaria(nome = "Asaas Teste"): Promise<string> {
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO financeiro_contas_bancarias (uuid, company_uuid, nome, banco_numero, chave_api, status) VALUES ($1, $2, $3, '461', 'CHAVE_TESTE', 'ativo')`,
      [uuid, companyUuid, nome],
    );
    return uuid;
  }

  type OpcoesAluguel = {
    valor?: number;
    vencimento?: string;
    competencia?: string;
    multa?: number;
    juros?: number;
    descontoTipo?: "percentual" | "valor";
    desconto?: number | null;
    contratoFim?: string;
    contratoInicio?: string;
  };

  /** Contrato vigente (inquilino com e-mail/telefone) e um aluguel em aberto. */
  async function aluguel(
    o: OpcoesAluguel = {},
  ): Promise<{ aluguelUuid: string; contratoUuid: string; inquilinoUuid: string; inquilinoDocumento: string }> {
    const dono = randomUUID();
    const inquilino = randomUUID();
    const inquilinoDocumento = doc();
    await dataSource.query(
      `INSERT INTO imovel_pessoas (uuid, company_uuid, tipo, documento, nome, eh_proprietario) VALUES ($1, $2, 'PF', $3, 'Dono', true)`,
      [dono, companyUuid, doc()],
    );
    await dataSource.query(
      `INSERT INTO imovel_pessoas (uuid, company_uuid, tipo, documento, nome, email, telefone, eh_inquilino)
       VALUES ($1, $2, 'PF', $3, 'Inquilino Teste', 'inquilino@teste.com', '65999990000', true)`,
      [inquilino, companyUuid, inquilinoDocumento],
    );
    const imovel = randomUUID();
    await dataSource.query(
      `INSERT INTO imovel_imoveis (uuid, company_uuid, proprietario_uuid, identificacao, tipo, finalidade, situacao)
       VALUES ($1, $2, $3, 'Casa Financeiro', 'casa', 'residencial', 'alugado')`,
      [imovel, companyUuid, dono],
    );
    const contratoUuid = randomUUID();
    await dataSource.query(
      `INSERT INTO imovel_contratos (uuid, company_uuid, imovel_uuid, inquilino_uuid, inicio, fim, valor_aluguel, dia_vencimento, indice_reajuste, garantia_tipo,
         status, multa_atraso_pct, juros_mes_pct, desconto_pontualidade_pct)
       VALUES ($1, $2, $3, $4, $7, $5, $6, 10, 'IGPM', 'nenhuma', 'vigente', 2, 1, 5)`,
      [contratoUuid, companyUuid, imovel, inquilino, o.contratoFim ?? "2027-12-31", o.valor ?? 1500, o.contratoInicio ?? "2026-01-01"],
    );
    const aluguelUuid = randomUUID();
    const descontoTipo = o.descontoTipo ?? "percentual";
    const desconto = o.desconto === undefined ? 5 : o.desconto;
    await dataSource.query(
      `INSERT INTO imovel_alugueis (uuid, company_uuid, contrato_uuid, competencia, vencimento, valor, multa_atraso_pct, juros_mes_pct,
         desconto_pontualidade_tipo, desconto_pontualidade_pct, desconto_pontualidade_valor)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        aluguelUuid,
        companyUuid,
        contratoUuid,
        o.competencia ?? "2026-07-01",
        o.vencimento ?? "2026-07-10",
        o.valor ?? 1500,
        o.multa ?? 2,
        o.juros ?? 1,
        descontoTipo,
        descontoTipo === "percentual" ? desconto : null,
        descontoTipo === "valor" ? desconto : null,
      ],
    );
    return { aluguelUuid, contratoUuid, inquilinoUuid: inquilino, inquilinoDocumento };
  }

  /** Cobrança + pagamento de boleto ligados a uma origem (sem passar pelo gateway). */
  async function cobranca(
    origemUuid: string | null,
    o: { origemTipo?: string; valor?: number; vencimento?: string; bancoRef?: string | null; status?: string; contaBancariaUuid?: string } = {},
  ): Promise<{ cobrancaUuid: string; pagamentoUuid: string }> {
    const cobrancaUuid = randomUUID();
    const pagamentoUuid = randomUUID();
    await dataSource.query(
      `INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, origem_tipo, origem_uuid, pagador_nome, pagador_documento, pagador_email, pagador_telefone, valor)
       VALUES ($1, $2, $3, $4, $5, 'Inquilino Teste', '88247744317', 'inquilino@teste.com', '65999990000', $6)`,
      [cobrancaUuid, companyUuid, userUuid, o.origemTipo ?? "imovelAluguel", origemUuid, o.valor ?? 1500],
    );
    await dataSource.query(
      `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, banco_ref, status, conta_bancaria_uuid)
       VALUES ($1, $2, $3, $4, 'boleto', $5, $6, $7, $8, $9)`,
      [
        pagamentoUuid,
        companyUuid,
        userUuid,
        cobrancaUuid,
        o.vencimento ?? "2026-07-10",
        o.valor ?? 1500,
        o.bancoRef ?? null,
        o.status ?? "pendente",
        o.contaBancariaUuid ?? null,
      ],
    );
    return { cobrancaUuid, pagamentoUuid };
  }

  return { preparar, limpar, encerrar, contaBancaria, aluguel, cobranca };
}

export async function erro(p: Promise<unknown>): Promise<any> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error("não lançou");
}
