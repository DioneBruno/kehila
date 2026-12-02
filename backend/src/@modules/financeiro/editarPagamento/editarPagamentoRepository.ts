import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { EditarPagamentoGatewayAsaas } from "./editarPagamentoGateway.asaas";
import { EditarPagamentoGateway } from "./editarPagamentoGateway.interface";
import { PagamentoEntity } from "./pagamento.entity";

export class EditarPagamentoRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  /** Ponto único de escolha do gateway: novos gateways entram aqui. */
  buscarGateway(): EditarPagamentoGateway {
    return new EditarPagamentoGatewayAsaas(this.connectionHub);
  }

  async buscarPagamento(companyUuid: string, pagamentoUuid: string): Promise<PagamentoEntity | null> {
    const [pagamentoModel] = await this.connectionHub.database!.query(
      `SELECT
        uuid,
        company_uuid,
        forma_pagamento,
        status,
        valor,
        valor_com_desc_gateway,
        vencimento,
        banco_ref,
        nosso_numero,
        link_boleto
      FROM financeiro_pagamentos
      WHERE deleted_at IS NULL
        AND uuid = $1
        AND company_uuid = $2`,
      [pagamentoUuid, companyUuid],
    );
    if (!pagamentoModel) return null;
    return new PagamentoEntity({
      uuid: pagamentoModel.uuid,
      companyUuid: pagamentoModel.company_uuid,
      formaPagamento: pagamentoModel.forma_pagamento,
      status: pagamentoModel.status,
      valor: pagamentoModel.valor,
      valorComDescGateway: pagamentoModel.valor_com_desc_gateway,
      vencimento: pagamentoModel.vencimento,
      bancoRef: pagamentoModel.banco_ref,
      nossoNumero: pagamentoModel.nosso_numero,
      linkBoleto: pagamentoModel.link_boleto,
    });
  }

  /** Salva a parcela e aplica a diferença de valor no total da cobrança, em um único comando. */
  async salvarPagamento(pagamento: PagamentoEntity): Promise<void> {
    await this.connectionHub.database!.query(
      `WITH anterior AS (
        SELECT uuid, cobanca_uuid, valor
        FROM financeiro_pagamentos
        WHERE uuid = $1 AND company_uuid = $2
        FOR UPDATE
      ), parcela AS (
        UPDATE financeiro_pagamentos pagamentos SET
          valor = $3::float8,
          valor_com_desc_gateway = $4,
          vencimento = $5,
          nosso_numero = $6,
          link_boleto = $7,
          status = $8,
          updated_at = now()
        FROM anterior
        WHERE pagamentos.uuid = anterior.uuid
        RETURNING anterior.cobanca_uuid, ($3::float8 - anterior.valor)::numeric AS diferenca
      )
      UPDATE financeiro_cobrancas cobrancas SET
        valor = cobrancas.valor + parcela.diferenca,
        updated_at = now()
      FROM parcela
      WHERE cobrancas.uuid = parcela.cobanca_uuid`,
      [
        pagamento.uuid(),
        pagamento.companyUuid(),
        pagamento.valor(),
        pagamento.valorComDescGateway(),
        pagamento.vencimento(),
        pagamento.nossoNumero(),
        pagamento.linkBoleto(),
        pagamento.status(),
      ],
    );
  }
}
