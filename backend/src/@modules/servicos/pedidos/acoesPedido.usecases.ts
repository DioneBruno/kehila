import { AvisaPessoa } from "../avisos/avisarPessoa";
import { ApiError } from "src/@modules/shared/apiError";
import { ServicosNotificador } from "../eventos/servicosEventos";
import { PedidosRepository, PrestadorAfetado } from "./pedidos.repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  /**
   * `aberto` com `expira_em` vencido vira `expirado` (mesmo efeito do cancelamento nas conversas).
   * `empresas` restringe a essas empresas (só testes; o cron não usa).
   */
  async execute(empresas?: string[]): Promise<void> {
    avisarPrestadores(this.notificador, await this.repository.expirarVencidos(new Date(), empresas));
  }
}

export class ContratarPrestadorUsecase {
  constructor(
    private readonly repository: PedidosRepository,
    private readonly notificador: ServicosNotificador,
    private readonly avisos: AvisaPessoa,
  ) {}

  /** Só o cliente dono, só `aberto`, só quem já conversou. Avisos saem depois do commit e nunca derrubam a contratação. */
  async execute(companyUuid: string, clienteUuid: string, pedidoUuid: string, body: any): Promise<{ status: "contratado" }> {
    const prestadorUuid = body?.prestadorUuid;
    if (typeof prestadorUuid !== "string" || !UUID.test(prestadorUuid)) throw new ApiError("Prestador inválido", 400);
    const c = await this.repository.contratar(companyUuid, clienteUuid, pedidoUuid, prestadorUuid, new Date());
    for (const pessoaUuid of c.prestadoresPessoaUuids) {
      this.notificador.emitirParaPessoa(companyUuid, pessoaUuid, "pedido:atualizado", { pedidoUuid, status: c.status });
    }
    await this.avisos.avisar(companyUuid, c.contratadoPessoaUuid, { titulo: "Você foi contratado!", texto: `você foi contratado para ${c.titulo}!` });
    return { status: "contratado" };
  }
}

export class FinalizarServicoUsecase {
  constructor(
    private readonly repository: PedidosRepository,
    private readonly notificador: ServicosNotificador,
    private readonly avisos: AvisaPessoa,
  ) {}

  /** Só o prestador contratado, só `contratado`. O cliente é avisado para avaliar. */
  async execute(companyUuid: string, pessoaUuid: string, pedidoUuid: string): Promise<{ status: "finalizado" }> {
    const f = await this.repository.finalizar(companyUuid, pessoaUuid, pedidoUuid, new Date());
    this.notificador.emitirParaPessoa(companyUuid, f.clienteUuid, "pedido:atualizado", { pedidoUuid, status: f.status });
    await this.avisos.avisar(companyUuid, f.clienteUuid, { titulo: "Serviço finalizado", texto: `${f.prestadorNome} informou que terminou o serviço. Avalie!` });
    return { status: "finalizado" };
  }
}
