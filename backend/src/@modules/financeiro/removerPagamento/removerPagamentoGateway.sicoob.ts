import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { SicoobClient } from "../shared/sicoobClient";
import { RemoverPagamentoGateway } from "./removerPagamentoGateway.interface";

export class RemoverPagamentoGatewaySicoob implements RemoverPagamentoGateway {
  constructor(readonly connectionHub: ConnectionHub) {}

  async cancelarBoleto(input: { companyUuid: string; bancoRef: string }): Promise<void> {
    const sicoob = new SicoobClient(this.connectionHub);
    await sicoob.cancelarBoleto(
      await sicoob.buscarConta(input.companyUuid),
      input.bancoRef,
      "O boleto não está mais em aberto no Sicoob. Verifique o pagamento antes de removê-lo.",
    );
  }
}
