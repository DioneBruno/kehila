import { PagamentoEntity } from "./pagamento.entity";

/** Contrato para cada gateway de pagamento (hoje só o Asaas). */
export interface GerarBoletoPagamentoGateway {
  /** Cancela o boleto atual. Deve lançar erro se não houver certeza de que ele deixou de valer. */
  cancelarBoleto(pagamento: PagamentoEntity): Promise<void>;
  gerarBoleto(pagamento: PagamentoEntity): Promise<void>;
}
