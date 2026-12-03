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

  async listar(params?: {
    busca?: string | undefined;
    status?: string | undefined;
    pagina?: number;
    porPagina?: number;
  }) {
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

  /** Pede confirmação; devolve true só se o pagamento foi removido. */
  remover(pagamento: { uuid: string; bancoRef?: string | null }): Promise<boolean> {
    const aviso = pagamento.bancoRef
      ? " O boleto também será cancelado no gateway de pagamento."
      : "";
    return new Promise((resolve) => {
      this.$q
        .dialog({
          title: "Remover pagamento",
          message: `Remover esta parcela? O valor dela será descontado do total da cobrança.${aviso}`,
          cancel: { label: "Não", flat: true, color: "grey" },
          ok: { label: "Remover", unelevated: true, color: "negative" },
          persistent: true,
        })
        .onOk(() => {
          void (async () => {
            try {
              this.$q.loading.show();
              await this.$http.remover(pagamento.uuid);
              resolve(true);
            } catch {
              resolve(false);
            } finally {
              this.$q.loading.hide();
            }
          })();
        })
        .onCancel(() => resolve(false));
    });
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

  /** Pede confirmação; devolve true só se o pagamento manual foi desfeito. */
  desfazerPagamentoManual(uuid: string): Promise<boolean> {
    return new Promise((resolve) => {
      this.$q
        .dialog({
          title: "Desfazer pagamento manual",
          message:
            "A parcela volta a ficar em aberto e os dados do pagamento manual serão apagados.",
          cancel: { label: "Não", flat: true, color: "grey" },
          ok: { label: "Desfazer", unelevated: true, color: "negative" },
          persistent: true,
        })
        .onOk(() => {
          void (async () => {
            try {
              this.$q.loading.show();
              await this.$http.desfazerPagamentoManual(uuid);
              resolve(true);
            } catch {
              resolve(false);
            } finally {
              this.$q.loading.hide();
            }
          })();
        })
        .onCancel(() => resolve(false));
    });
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
