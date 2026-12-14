import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { GerarBoletoPagamentoGateway } from "./gerarBoletoPagamentoGateway.interface";
import { PagamentoEntity } from "./pagamento.entity";

export class GerarBoletoPagamentoGatewaySicoob implements GerarBoletoPagamentoGateway {
  constructor(readonly connections: ConnectionHub) {}

  cancelarBoleto(pagamento: PagamentoEntity): Promise<void> {
    throw new Error("Method not implemented.");
  }
  gerarBoleto(pagamento: PagamentoEntity): Promise<void> {
    throw new Error("Method not implemented.");
  }
}
