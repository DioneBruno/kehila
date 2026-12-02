import { PagamentoEntity } from "./pagamento.entity";

export type EditarPagamentoGatewayOutput = {
  valorComDescGateway?: number;
  nossoNumero?: string;
  linkBoleto?: string;
  status?: string;
};

/** Contrato para cada gateway de pagamento (hoje só o Asaas). */
export interface EditarPagamentoGateway {
  editarBoleto(pagamento: PagamentoEntity): Promise<EditarPagamentoGatewayOutput>;
}
