/* eslint-disable no-unsafe-optional-chaining */
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { EncargosBoleto, PagamentoEntity } from "./pagamento.entity";
import { GerarBoletoPagamentoGatewayAsaas } from "./gerarBoletoPagamentoGateway.asaas";
import { GerarBoletoPagamentoGatewaySicoob } from "./gerarBoletoPagamentoGateway.sicoob";
import { GerarBoletoPagamentoGateway } from "./gerarBoletoPagamentoGateway.interface";

export class GerarBoletoPagamentoRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  /** Ponto único de escolha do gateway: com conta do Sicoob (756) ativa o boleto sai por ela; senão, pelo Asaas (461). */
  async buscarGateway(companyUuid: string): Promise<GerarBoletoPagamentoGateway> {
    const [sicoob] = await this.connectionHub.database!.query(
      `SELECT 1 FROM financeiro_contas_bancarias
        WHERE deleted_at IS NULL AND company_uuid = $1 AND status = 'ativo' AND TRIM(banco_numero) = '756' LIMIT 1`,
      [companyUuid],
    );
    if (sicoob) return new GerarBoletoPagamentoGatewaySicoob(this.connectionHub);
    return new GerarBoletoPagamentoGatewayAsaas(this.connectionHub);
  }

  /** Pagamento dono do link público do boleto atual; links de boletos substituídos deixam de valer. */
  async buscarPagamentoPeloLink(pagamentoUuid: string, chave: string) {
    const [dono] = await this.connectionHub.database!.query(
      `SELECT company_uuid FROM financeiro_pagamentos WHERE deleted_at IS NULL AND uuid = $1 AND link_boleto LIKE $2`,
      [pagamentoUuid, `%/boletos/${pagamentoUuid}/${chave}`],
    );
    return dono ? this.buscarPagamento(dono.company_uuid, pagamentoUuid) : null;
  }

  async buscarPagamento(companyUuid: string, pagamentoUuid: string) {
    const [pagamentoModel] = await this.connectionHub.database?.query(
      `SELECT
        pagamentos.uuid,
        pagamentos.company_uuid,
        pagamentos.banco_ref,
        pagamentos.nosso_numero,
        pagamentos.valor,
        pagamentos.valor_com_desc_gateway,
        pagamentos.vencimento,
        pagamentos.link_boleto,
        pagamentos.pix,
        cobrancas.pagador_nome,
        cobrancas.pagador_documento,
        cobrancas.pagador_email,
        cobrancas.pagador_telefone,
        cobrancas.origem_tipo,
        cobrancas.origem_uuid,
        pagamentos.status
      FROM financeiro_pagamentos pagamentos
        INNER JOIN financeiro_cobrancas cobrancas
          ON (pagamentos.cobanca_uuid = cobrancas.uuid)
      WHERE pagamentos.deleted_at IS NULL
        AND pagamentos.uuid = $1
        AND pagamentos.company_uuid = $2`,
      [pagamentoUuid, companyUuid],
    );
    if (!pagamentoModel) return null;

    const pagamento = new PagamentoEntity({
      uuid: pagamentoModel.uuid,
      companyUuid: pagamentoModel.company_uuid,
      pagadorNome: pagamentoModel.pagador_nome,
      pagadorDocumento: pagamentoModel.pagador_documento,
      pagadorEmail: pagamentoModel.pagador_email,
      pagadorTelefone: pagamentoModel.pagador_telefone,
      vencimento: pagamentoModel.vencimento,
      valor: pagamentoModel.valor,
      valorComDescGateway: pagamentoModel.valor_com_desc_gateway,
      status: pagamentoModel.status,
      bancoRef: pagamentoModel.banco_ref,
      nossoNumero: pagamentoModel.nosso_numero,
      linkBoleto: pagamentoModel.link_boleto,
      pix: pagamentoModel.pix,
      encargos: await this.buscarEncargos(companyUuid, pagamentoModel.origem_tipo, pagamentoModel.origem_uuid),
    });
    return pagamento;
  }

  /** Cobrança de aluguel: o boleto leva desconto de pontualidade, multa e juros do lançamento. */
  private async buscarEncargos(companyUuid: string, origemTipo: string | null, origemUuid: string | null): Promise<EncargosBoleto | null> {
    if (origemTipo !== "imovelAluguel" || !origemUuid) return null;
    const [a] = await this.connectionHub.database!.query(
      `SELECT multa_atraso_pct::float8 AS multa, juros_mes_pct::float8 AS juros, desconto_pontualidade_tipo AS tipo,
              desconto_pontualidade_pct::float8 AS pct, desconto_pontualidade_valor::float8 AS valor, TO_CHAR(competencia, 'MM/YYYY') AS competencia
       FROM imovel_alugueis WHERE uuid = $1 AND company_uuid = $2`,
      [origemUuid, companyUuid],
    );
    if (!a) return null;
    return {
      descontoTipo: a.tipo === "valor" ? "valor" : "percentual",
      desconto: a.tipo === "valor" ? a.valor : a.pct,
      multaPct: a.multa,
      jurosMesPct: a.juros,
      descricao: `Aluguel ${a.competencia}`,
    };
  }

  async salvarPagamento(pagamento: PagamentoEntity) {
    await this.connectionHub.database?.query(
      `UPDATE financeiro_pagamentos SET
        banco_ref = $2,
        link_boleto = $3,
        valor = $4,
        valor_com_desc_gateway = $5,
        vencimento = $6,
        nosso_numero = $7,
        pix = $8
      WHERE uuid = $1`,
      [
        pagamento.uuid(),
        pagamento.bancoRef(),
        pagamento.linkBoleto(),
        pagamento.valor(),
        pagamento.valorComDescGateway(),
        pagamento.vencimento(),
        pagamento.nossoNumero(),
        pagamento.pix(),
      ],
    );
  }
}
