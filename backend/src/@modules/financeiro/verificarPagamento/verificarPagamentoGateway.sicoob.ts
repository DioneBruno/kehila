import { ApiDate } from "src/@modules/shared/apiDate";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { SicoobClient, seuNumeroSicoob } from "../shared/sicoobClient";
import { PagamentoEntity } from "./pagamento.entity";
import type { VerificarPagamentoOutput } from "./verificarPagamentoGateway";

const MSG_USE_BAIXA_MANUAL = "Confira no Sicoob e informe o pagamento manualmente.";

export class VerificarPagamentoGatewaySicoob {
  constructor(readonly connectionHub: ConnectionHub) {}

  /** A consulta do boleto só diz que ele foi pago; o valor e a data vêm do arquivo de movimentações do dia do pagamento. */
  async verificarPagamento(pagamento: PagamentoEntity): Promise<VerificarPagamentoOutput> {
    const sicoob = new SicoobClient(this.connectionHub);
    const conta = await sicoob.buscarConta(pagamento.companyUuid());
    const boleto = await sicoob.consultarBoleto(conta, pagamento.bancoRef());
    if (boleto?.situacaoBoleto !== "Liquidado") return null;

    const historico = boleto.listaHistorico?.filter((h: any) => /liquida/i.test(h.descricaoHistorico ?? "")).pop();
    if (!historico?.dataHistorico) {
      throw new ApiError(`O boleto foi pago, mas o Sicoob não informou a data. ${MSG_USE_BAIXA_MANUAL}`, 400);
    }
    const dia = String(historico.dataHistorico).slice(0, 10);
    // O histórico pode registrar a liquidação no dia seguinte ao do movimento.
    const liquidacoes = await sicoob.listarLiquidacoes(conta, ApiDate.subtractDay(dia, 1), dia);
    if (!liquidacoes) {
      throw new ApiError("O boleto foi pago, mas o Sicoob ainda está processando os dados do pagamento. Tente de novo em alguns minutos.", 400);
    }
    const liquidacao = liquidacoes.find((l) => l.seuNumero === seuNumeroSicoob(pagamento.uuid()));
    if (!liquidacao) throw new ApiError(`O boleto foi pago, mas o Sicoob não informou o valor. ${MSG_USE_BAIXA_MANUAL}`, 400);
    const { dataPagamento, dataCreditado, valorPago } = liquidacao;
    return { status: "pago", dataPagamento, dataCreditado, valorPago };
  }
}
