import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { EnviarAvisosUsecase } from "src/@modules/servicos/avisos/enviarAvisos.usecase";
import { ExpirarPedidosUsecase } from "src/@modules/servicos/pedidos/acoesPedido.usecases";

@Injectable()
export class ServicosCron {
  private readonly logger = new Logger(ServicosCron.name);

  constructor(
    private readonly expirar: ExpirarPedidosUsecase,
    private readonly enviarAvisos: EnviarAvisosUsecase,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async enviarAvisosVencidos() {
    try {
      const enviados = await this.enviarAvisos.execute(new Date());
      if (enviados) this.logger.log(`Avisos de pedido enviados: ${enviados}`);
    } catch (e: any) {
      this.logger.error(`Falha ao enviar avisos de pedido: ${e?.message}`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async expirarPedidos() {
    try {
      await this.expirar.execute();
    } catch (e: any) {
      this.logger.error(`Falha ao expirar pedidos: ${e?.message}`);
    }
  }
}
