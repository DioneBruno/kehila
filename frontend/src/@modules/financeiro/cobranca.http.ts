import type HttpClient from "../http/httpClient.interface";

export type EditarPagadorInput = { nome: string; documento: string; email: string; telefone: string };

export class CobrancaHttp {
  constructor(readonly http: HttpClient) {}

  async editarPagador(uuid: string, input: EditarPagadorInput) {
    return this.http.put(`cobrancas/${uuid}/pagador`, input);
  }

  async editarValor(uuid: string, valor: number) {
    return this.http.put(`cobrancas/${uuid}/valor`, { valor });
  }

  async listar(params?: { busca?: string | undefined; status?: string | undefined; pagina?: number; porPagina?: number }) {
    const query = new URLSearchParams();
    if (params?.busca) query.set("busca", params.busca);
    if (params?.status) query.set("status", params.status);
    if (params?.pagina) query.set("pagina", String(params.pagina));
    if (params?.porPagina) query.set("porPagina", String(params.porPagina));
    const qs = query.toString();
    return this.http.get(`cobrancas${qs ? `?${qs}` : ""}`);
  }
}
