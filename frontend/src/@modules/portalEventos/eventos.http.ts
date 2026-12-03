import type HttpClient from "../http/httpClient.interface";

export type CriarEventoInput = {
  titulo: string;
  descricao?: string;
  bannerUrl?: string;
  dataInicio: string;
  dataFim?: string;
  capacidadeTotal?: number;
  localNome?: string;
  localEndereco?: string;
  localLat?: number;
  localLng?: number;
  online?: boolean;
  linkOnline?: string;
  suporteEmail?: string;
  suporteTelefone?: string;
};

export type ListarPedidosDoEventoInput = {
  status?: string | null;
  usuarioNome?: string | null;
  usuarioCpf?: string | null;
  pessoaNome?: string | null;
  pessoaEmail?: string | null;
  pessoaDocumento?: string | null;
  pagina: number;
  porPagina: number;
};

export type EditarPedidoDoEventoInput = {
  valorBruto: number;
  valorDesconto: number;
  valorLiquido: number;
  status: string;
  /** "YYYY-MM-DD HH:mm"; null limpa a data. */
  pagoEm: string | null;
};

export class EventosHttp {
  constructor(readonly http: HttpClient) {}

  async listar(params?: {
    status?: string | undefined;
    busca?: string | undefined;
    pagina?: number;
    porPagina?: number;
  }) {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.busca) query.set("busca", params.busca);
    if (params?.pagina) query.set("pagina", String(params.pagina));
    if (params?.porPagina) query.set("porPagina", String(params.porPagina));
    const qs = query.toString();
    return this.http.get(`eventos${qs ? `?${qs}` : ""}`);
  }

  async buscarPorUuid(uuid: string) {
    return this.http.get(`eventos/${uuid}`);
  }

  async listarPedidos(uuid: string, input: ListarPedidosDoEventoInput) {
    return this.http.post(`eventos/${uuid}/pedidos/listar`, input);
  }

  async buscarPedido(uuid: string, pedidoUuid: string) {
    return this.http.get(`eventos/${uuid}/pedidos/${pedidoUuid}`);
  }

  async editarPedido(uuid: string, pedidoUuid: string, input: EditarPedidoDoEventoInput) {
    return this.http.put(`eventos/${uuid}/pedidos/${pedidoUuid}`, input);
  }

  async criar(input: CriarEventoInput) {
    return this.http.post("eventos", input);
  }

  async editar(uuid: string, input: Partial<CriarEventoInput>) {
    return this.http.put(`eventos/${uuid}`, input);
  }

  async publicar(uuid: string) {
    return this.http.patch(`eventos/${uuid}/publicar`, {});
  }

  async cancelar(uuid: string) {
    return this.http.patch(`eventos/${uuid}/cancelar`, {});
  }

  async encerrar(uuid: string) {
    return this.http.patch(`eventos/${uuid}/encerrar`, {});
  }
}
