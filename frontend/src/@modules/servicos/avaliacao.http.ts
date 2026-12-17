import type HttpClient from "../http/httpClient.interface";

export type Avaliacao = {
  uuid: string;
  nota: number;
  comentario: string | null;
  comentarioOculto: boolean;
  criadaEm: string;
  pedido: { uuid: string; titulo: string | null };
  prestador: { uuid: string; nome: string | null };
  clienteNome: string | null;
};

export class AvaliacaoHttp {
  constructor(readonly http: HttpClient) {}

  async listar(filtro: { prestador?: string | undefined; pagina?: number; porPagina?: number }): Promise<{ data: Avaliacao[]; meta: { total: number } }> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filtro)) if (v !== undefined && String(v) !== "") params.set(k, String(v));
    return this.http.get(`servicos/painel/avaliacoes?${params.toString()}`);
  }

  async ocultarComentario(uuid: string) {
    return this.http.post(`servicos/painel/avaliacoes/${uuid}/ocultar-comentario`, {});
  }

  async exibirComentario(uuid: string) {
    return this.http.post(`servicos/painel/avaliacoes/${uuid}/exibir-comentario`, {});
  }
}
