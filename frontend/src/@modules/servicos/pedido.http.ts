import type HttpClient from "../http/httpClient.interface";

export type PedidoStatus = "aberto" | "contratado" | "finalizado" | "avaliado" | "cancelado" | "nao_realizado" | "expirado";

export type PedidoResumo = {
  uuid: string;
  titulo: string;
  status: PedidoStatus;
  categoriaNome: string | null;
  servico: { uuid: string; nome: string | null };
  clienteNome: string | null;
  cidade: string;
  uf: string;
  cidadeIbge: string;
  criadoEm: string;
};

export type PedidoDetalhe = {
  uuid: string;
  titulo: string;
  descricao: string | null;
  quando: string | null;
  status: PedidoStatus;
  categoria: { uuid: string; nome: string | null };
  servico: { uuid: string; nome: string | null };
  cliente: { uuid: string; nome: string | null; telefone: string | null; email: string | null };
  endereco: {
    cep: string | null;
    logradouro: string | null;
    numero: string | null;
    complemento: string | null;
    bairro: string | null;
    cidade: string;
    uf: string;
    cidadeIbge: string;
    latitude: number | null;
    longitude: number | null;
  };
  /** Serviço com trajeto: o endereço é a partida; aqui a chegada e a distância em linha reta. */
  trajeto: {
    distanciaKm: number;
    destino: { cidade: string | null; uf: string | null; latitude: number | null; longitude: number | null };
  } | null;
  criadoEm: string;
  contratadoEm: string | null;
  finalizadoEm: string | null;
  canceladoEm: string | null;
  expiraEm: string | null;
  contratado: { uuid: string; nome: string | null; telefone: string | null } | null;
  arquivos: { uuid: string; midia: "foto" | "video" | "audio"; duracaoSegundos: number | null }[];
  interessados: { uuid: string; nome: string | null; conversaStatus: string }[];
};

export type ListarPedidosFiltro = {
  status?: PedidoStatus | undefined;
  categoria?: string | undefined;
  servico?: string | undefined;
  cidadeIbge?: string | undefined;
  de?: string | undefined;
  ate?: string | undefined;
  pagina?: number;
  porPagina?: number;
};

export class PedidoHttp {
  constructor(readonly http: HttpClient) {}

  async listar(filtro: ListarPedidosFiltro): Promise<{ data: PedidoResumo[]; meta: { total: number } }> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filtro)) if (v !== undefined && String(v) !== "") params.set(k, String(v));
    return this.http.get(`servicos/painel/pedidos?${params.toString()}`);
  }

  async buscar(uuid: string): Promise<{ data: PedidoDetalhe }> {
    return this.http.get(`servicos/painel/pedidos/${uuid}`);
  }

  async urlArquivo(uuid: string): Promise<{ url: string }> {
    return this.http.get(`servicos/app/arquivos/${uuid}/url`);
  }
}
