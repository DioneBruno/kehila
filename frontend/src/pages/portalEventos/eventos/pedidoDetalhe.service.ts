import { useQuasar } from "quasar";
import type { CobrancaHttp, EditarPagadorInput } from "src/@modules/financeiro/cobranca.http";
import type { EventosHttp } from "src/@modules/portalEventos/eventos.http";
import type { PedidoHttp } from "src/@modules/portalEventos/pedido.http";
import { inject } from "vue";

export class PedidoDetalheService {
  private $eventosHttp = inject("eventosHttp") as EventosHttp;
  private $pedidoHttp = inject("pedidoHttp") as PedidoHttp;
  private $cobrancaHttp = inject("cobrancaHttp") as CobrancaHttp;
  private $q = useQuasar();

  async buscar(eventoUuid: string, pedidoUuid: string) {
    const response = await this.executar(() =>
      this.$eventosHttp.buscarPedido(eventoUuid, pedidoUuid),
    );
    return response?.data ?? null;
  }

  async editarIngresso(input: any): Promise<boolean> {
    return !!(await this.executar(() => this.$pedidoHttp.editarFormIngresso(input)));
  }

  async editarPagador(cobrancaUuid: string, input: EditarPagadorInput): Promise<boolean> {
    return !!(await this.executar(() => this.$cobrancaHttp.editarPagador(cobrancaUuid, input)));
  }

  async editarValorCobranca(cobrancaUuid: string, valor: number): Promise<boolean> {
    return !!(await this.executar(() => this.$cobrancaHttp.editarValor(cobrancaUuid, valor)));
  }

  /** Devolve null em caso de erro; o interceptor do axios já notifica. */
  private async executar(acao: () => Promise<any>) {
    try {
      this.$q.loading.show();
      return await acao();
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }
}
