/** Contrato para cada gateway de pagamento (hoje só o Asaas). */
export interface RemoverPagamentoGateway {
  /** Cancela o boleto; não faz nada se ele já foi removido no gateway e falha se ele já foi pago. */
  cancelarBoleto(input: { companyUuid: string; bancoRef: string }): Promise<void>;
}
