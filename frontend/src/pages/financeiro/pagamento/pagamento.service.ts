import { useQuasar } from "quasar";
import type { PagamentoHttp } from "src/@modules/financeiro/pagamento.http";
import { inject } from "vue";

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

export class PagamentoService {
  private $http = inject("pagamentoHttp") as PagamentoHttp;
  private $q = useQuasar();

  async listar(params?: { busca?: string | undefined; status?: string | undefined; pagina?: number; porPagina?: number }) {
    try {
      this.$q.loading.show();
      const response = await this.$http.listar(params);
      return response;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async gerarBoleto(uuid: string, vencimento?: string) {
    try {
      this.$q.loading.show();
      await this.$http.gerarBoleto(uuid, vencimento);
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async editar(uuid: string, input: { valor: number; vencimento: string }) {
    try {
      this.$q.loading.show();
      await this.$http.editar(uuid, input);
      return true;
    } catch {
      return false;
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
      await this.$http.pagamentoManual(input);
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async verificarPagamento(uuid: string) {
    try {
      this.$q.loading.show();
      await this.$http.verificarPagamento(uuid);
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async verificarPagamentoPeriodo(dataInicial: string, dataFinal: string) {
    try {
      this.$q.loading.show();
      await this.$http.verificarPagamentoPeriodo(dataInicial, dataFinal);
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async notificarVencimento(pagamentosUuid: string[]) {
    try {
      this.$q.loading.show();
      await this.$http.notificarVencimento(pagamentosUuid);
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }
}
