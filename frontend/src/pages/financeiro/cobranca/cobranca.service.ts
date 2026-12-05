import { useQuasar } from "quasar";
import type { CobrancaHttp } from "src/@modules/financeiro/cobranca.http";
import type { PagamentoHttp } from "src/@modules/financeiro/pagamento.http";
import { inject } from "vue";

const ORIGENS: Record<string, string> = {
  imovelAluguel: "Aluguel",
  eventoPedido: "Evento",
  eventoIngresso: "Ingresso",
};

/** De onde veio a cobrança: "Aluguel", "Evento", "Ingresso", o próprio texto ou "—". */
export const labelOrigem = (origemTipo: string | null | undefined) =>
  origemTipo ? (ORIGENS[origemTipo] ?? origemTipo) : "—";

export const STATUS_LABELS: Record<string, string> = {
  pendente: "Pendente",
  pago: "Pago",
  vencido: "Vencido",
  cancelado: "Cancelado",
};

export const STATUS_CORES: Record<string, string> = {
  pendente: "orange",
  pago: "positive",
  vencido: "negative",
  cancelado: "grey-6",
};

export class CobrancaService {
  private $cobrancaHttp = inject("cobrancaHttp") as CobrancaHttp;
  private $pagamentoHttp = inject("pagamentoHttp") as PagamentoHttp;
  private $q = useQuasar();

  async listar(params?: { busca?: string | undefined; status?: string | undefined; pagina?: number; porPagina?: number }) {
    try {
      this.$q.loading.show();
      const response = await this.$cobrancaHttp.listar(params);
      return response;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async pagamentoManual(input: {
    uuid: string;
    valorPago: number;
    pagoEm: string;
    pagoDescricao: string;
  }) {
    try {
      this.$q.loading.show();
      await this.$pagamentoHttp.pagamentoManual(input);
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async pagamentoGerarBoleto(uuid: string, vencimento?: string) {
    try {
      this.$q.loading.show();
      const response = await this.$pagamentoHttp.gerarBoleto(uuid, vencimento);
      return response;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }
}
