import { ServicosNotificador } from "../eventos/servicosEventos";
import { PedidosRepository, PrestadorAfetado } from "./pedidos.repository";

function avisarPrestadores(notificador: ServicosNotificador, afetados: PrestadorAfetado[]) {
  for (const a of afetados) {
    notificador.emitirParaPessoa(a.companyUuid, a.pessoaUuid, "pedido:atualizado", { pedidoUuid: a.pedidoUuid, status: a.status });
  }
}

export class CancelarPedidoUsecase {
  constructor(
    private readonly repository: PedidosRepository,
    private readonly notificador: ServicosNotificador,
  ) {}

  /** Só o cliente dono; só `aberto` (depois de contratado o caminho é finalizar ou "não realizado"). */
  async execute(companyUuid: string, clienteUuid: string, pedidoUuid: string): Promise<{ status: "cancelado" }> {
    const afetados = await this.repository.cancelar(companyUuid, clienteUuid, pedidoUuid, new Date());
    avisarPrestadores(this.notificador, afetados);
    return { status: "cancelado" };
  }
}

export class ExpirarPedidosUsecase {
  constructor(
    private readonly repository: PedidosRepository,
    private readonly notificador: ServicosNotificador,
  ) {}

  /** `aberto` com `expira_em` vencido vira `expirado` (mesmo efeito do cancelamento nas conversas). */
  async execute(): Promise<void> {
    avisarPrestadores(this.notificador, await this.repository.expirarVencidos(new Date()));
  }
}
