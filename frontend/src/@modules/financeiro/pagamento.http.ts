import type HttpClient from "../http/httpClient.interface";

export class PagamentoHttp {
  constructor(readonly http: HttpClient) {}

  async gerarBoleto(uuid: string, vencimento?: string) {
    return this.http.post(`pagamentos/${uuid}/gerarBoleto`, { vencimento });
  }

  async editar(uuid: string, input: { valor: number; vencimento: string }) {
    return this.http.put(`pagamentos/${uuid}`, input);
  }

  async remover(uuid: string) {
    return this.http.delete(`pagamentos/${uuid}`);
  }

  async pagamentoManual(input: {
    uuid: string;
    valorPago: number;
    pagoEm: string;
    pagoDescricao: string;
  }) {
    return this.http.post(`pagamentos/${input.uuid}/informarPagamentoManual`, input);
  }

  async desfazerPagamentoManual(uuid: string) {
    return this.http.post(`pagamentos/${uuid}/desfazerPagamentoManual`, {});
  }

  async listar(params?: {
    busca?: string | undefined;
    status?: string | undefined;
    pagina?: number;
    porPagina?: number;
  }) {
    const query = new URLSearchParams();
    if (params?.busca) query.set("busca", params.busca);
    if (params?.status) query.set("status", params.status);
    if (params?.pagina) query.set("pagina", String(params.pagina));
    if (params?.porPagina) query.set("porPagina", String(params.porPagina));
    const qs = query.toString();
    return this.http.get(`pagamentos${qs ? `?${qs}` : ""}`);
  }

  async verificarPagamento(uuid: string) {
    return this.http.post(`pagamentos/${uuid}/verificarPagamento`, {});
  }

  async verificarPagamentoPeriodo(dataInicial: string, dataFinal: string) {
    return this.http.post("pagamentos/verificarPagamentoPeriodo", { dataInicial, dataFinal });
  }

  async notificarVencimento(pagamentosUuid: string[]) {
    return this.http.post("pagamentos/notificarVencimento", { pagamentosUuid });
  }
}
