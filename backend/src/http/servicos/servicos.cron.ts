import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { ExpirarPedidosUsecase } from "src/@modules/servicos/pedidos/acoesPedido.usecases";

@Injectable()
export class ServicosCron {
  private readonly logger = new Logger(ServicosCron.name);

  constructor(private readonly expirar: ExpirarPedidosUsecase) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async expirarPedidos() {
    try {
      await this.expirar.execute();
    } catch (e: any) {
      this.logger.error(`Falha ao expirar pedidos: ${e?.message}`);
    }
  }
}
