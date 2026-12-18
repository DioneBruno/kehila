import type HttpClient from "../http/httpClient.interface";

export type PrestadorStatus = "pendente" | "aprovado" | "recusado" | "suspenso";

export type PrestadorResumo = {
  uuid: string;
  status: PrestadorStatus;
  nome: string;
  nomeFantasia: string | null;
  documento: string;
  telefone: string | null;
  email: string | null;
  plano: { uuid: string; nome: string } | null;
  notaMedia: number | null;
  avaliacoesQtd: number;
  createdAt: string;
};

export type PrestadorAvaliacao = {
  uuid: string;
  nota: number;
  comentario: string | null;
  comentarioOculto: boolean;
  cliente: string | null;
  createdAt: string;
};

export type PrestadorDetalhe = {
  uuid: string;
  status: PrestadorStatus;
  motivoStatus: string | null;
  descricao: string | null;
  aprovadoEm: string | null;
  createdAt: string;
  notaMedia: number | null;
  avaliacoesQtd: number;
  plano: { uuid: string; nome: string } | null;
  pessoa: {
    uuid: string;
    tipo: "PF" | "PJ";
    documento: string;
    nome: string;
    nomeFantasia: string | null;
    telefone: string | null;
    email: string | null;
    fotoArquivoUuid: string | null;
  };
  /** Só os serviços visíveis (serviço, grupo e categoria ativos). */
  servicos: { uuid: string; nome: string }[];
  cidades: { ibge: number; nome: string; uf: string }[];
  portfolioUuids: string[];
  avaliacoes: PrestadorAvaliacao[];
};

export type ListarPrestadoresFiltro = {
  status?: PrestadorStatus | undefined;
  categoria?: string | undefined;
  servico?: string | undefined;
  cidadeIbge?: number | string | undefined;
  busca?: string | undefined;
  pagina?: number;
  porPagina?: number;
};

export class PrestadorHttp {
  constructor(readonly http: HttpClient) {}

  async listar(filtro: ListarPrestadoresFiltro): Promise<{ data: PrestadorResumo[]; meta: { total: number } }> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filtro)) if (v !== undefined && String(v) !== "") params.set(k, String(v));
    return this.http.get(`servicos/painel/prestadores?${params.toString()}`);
  }

  async buscar(uuid: string): Promise<{ data: PrestadorDetalhe }> {
    return this.http.get(`servicos/painel/prestadores/${uuid}`);
  }

  async aprovar(uuid: string, planoUuid: string) {
    return this.http.post(`servicos/painel/prestadores/${uuid}/aprovar`, { planoUuid });
  }

  async recusar(uuid: string, motivo: string) {
    return this.http.post(`servicos/painel/prestadores/${uuid}/recusar`, { motivo });
  }

  async suspender(uuid: string, motivo: string) {
    return this.http.post(`servicos/painel/prestadores/${uuid}/suspender`, { motivo });
  }

  async reativar(uuid: string) {
    return this.http.post(`servicos/painel/prestadores/${uuid}/reativar`, {});
  }

  async alterarPlano(uuid: string, planoUuid: string) {
    return this.http.patch(`servicos/painel/prestadores/${uuid}/plano`, { planoUuid });
  }

  /** URL temporária de leitura de um arquivo (portfólio, foto). A rota é a do app, que aceita a equipe interna. */
  async urlArquivo(uuid: string): Promise<{ url: string }> {
    return this.http.get(`servicos/app/arquivos/${uuid}/url`);
  }
}
