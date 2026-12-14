import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ContaBancariaAtiva } from "./verificarPagamentoPeriodoGateway";
import { VerificarPagamentoUsecase } from "../verificarPagamento/verificarPagamento.usecase";
import { VerificarPagamentoRepostiory } from "../verificarPagamento/verificarPagamentoRepository";
import { VerificarPagamentoGateway } from "../verificarPagamento/verificarPagamentoGateway";
import { LiquidacaoSicoob, SicoobClient } from "../shared/sicoobClient";

export class VerificarPagamentoPeriodoRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  async buscarContasBancariasAtivas(companyUuid: string): Promise<ContaBancariaAtiva[]> {
    const contas = await this.connectionHub.database!.query<{ company_uuid: string; chave_api: string; ambiente: string }[]>(
      `SELECT company_uuid, chave_api, ambiente
      FROM financeiro_contas_bancarias
      WHERE deleted_at IS NULL
        AND company_uuid = $1
        AND status = 'ativo'
        AND COALESCE(TRIM(banco_numero), '') <> '756'`,
      [companyUuid],
    );
    return contas.map((conta) => ({
      companyUuid: conta.company_uuid,
      chaveApi: conta.chave_api,
      ambiente: conta.ambiente,
    }));
  }

  async verificarPagamento(companyUuid, pagamentoGatewayId: string) {
    const [pagamentoModel] = await this.connectionHub.database?.query(`SELECT uuid FROM financeiro_pagamentos WHERE banco_ref = $1`, [
      pagamentoGatewayId,
    ]);
    if (!pagamentoModel) return;
    const repo = new VerificarPagamentoRepostiory(this.connectionHub);
    const gateway = new VerificarPagamentoGateway(this.connectionHub);
    const usecase = new VerificarPagamentoUsecase(repo, gateway);
    const input = {
      companyUuid,
      pagamentoUuid: pagamentoModel.uuid,
    };
    await usecase.execute(input);
  }

  /** Boletos pagos no Sicoob no período; vazio se a empresa não tem conta ativa nele. */
  async listarLiquidacoesSicoob(companyUuid: string, dataInicial: string, dataFinal: string): Promise<LiquidacaoSicoob[]> {
    const [conta] = await this.connectionHub.database.query(
      `SELECT 1 FROM financeiro_contas_bancarias
        WHERE deleted_at IS NULL AND company_uuid = $1 AND status = 'ativo' AND TRIM(banco_numero) = '756' LIMIT 1`,
      [companyUuid],
    );
    if (!conta) return [];
    const sicoob = new SicoobClient(this.connectionHub);
    // null = arquivo não ficou pronto ou não há pagamentos: a próxima execução consulta o período de novo.
    return (await sicoob.listarLiquidacoes(await sicoob.buscarConta(companyUuid), dataInicial, dataFinal)) ?? [];
  }

  async receberLiquidacaoSicoob(companyUuid: string, liquidacao: LiquidacaoSicoob): Promise<void> {
    const [pagamentoModel] = await this.connectionHub.database.query(
      `SELECT uuid FROM financeiro_pagamentos
        WHERE deleted_at IS NULL AND company_uuid = $1 AND forma_pagamento = 'boleto' AND LEFT(REPLACE(uuid::text, '-', ''), 18) = $2`,
      [companyUuid, liquidacao.seuNumero],
    );
    if (!pagamentoModel) return;
    const { dataPagamento, dataCreditado, valorPago } = liquidacao;
    const gateway = { verificarPagamento: () => Promise.resolve({ status: "pago", dataPagamento, dataCreditado, valorPago }) };
    const usecase = new VerificarPagamentoUsecase(new VerificarPagamentoRepostiory(this.connectionHub), gateway);
    await usecase.execute({ companyUuid, pagamentoUuid: pagamentoModel.uuid });
  }
}
