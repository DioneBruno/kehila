import type HttpClient from "../http/httpClient.interface";

export type OcorrenciaStatus = "aberta" | "resolvida";

export type OcorrenciaResumo = {
  uuid: string;
  tipo: string;
  status: OcorrenciaStatus;
  pedido: { uuid: string; titulo: string | null };
  clienteNome: string | null;
  prestadorNome: string | null;
  criadaEm: string;
  resolvidaEm: string | null;
};

export type OcorrenciaMensagem = {
  uuid: string;
  autorPessoaUuid: string | null;
  sistema: boolean;
  texto: string | null;
  arquivo: { uuid: string; midia: "foto" | "video" | "audio"; duracaoSegundos: number | null } | null;
  criadoEm: string;
};

export type OcorrenciaDetalhe = {
  uuid: string;
  tipo: string;
  status: OcorrenciaStatus;
  relato: string | null;
  criadaEm: string;
  resolvidaEm: string | null;
  observacao: string | null;
  resolvidaPorUuid: string | null;
  pedido: { uuid: string; titulo: string | null; descricao: string | null; status: string | null; contratadoEm: string | null };
  cliente: { uuid: string; nome: string | null; telefone: string | null };
  prestador: { uuid: string; nome: string | null; telefone: string | null };
  mensagens: OcorrenciaMensagem[];
};

export class OcorrenciaHttp {
  constructor(readonly http: HttpClient) {}

  async listar(filtro: { status?: OcorrenciaStatus | undefined; pagina?: number; porPagina?: number }): Promise<{ data: OcorrenciaResumo[]; meta: { total: number } }> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filtro)) if (v !== undefined && String(v) !== "") params.set(k, String(v));
    return this.http.get(`servicos/painel/ocorrencias?${params.toString()}`);
  }

  async buscar(uuid: string): Promise<{ data: OcorrenciaDetalhe }> {
    return this.http.get(`servicos/painel/ocorrencias/${uuid}`);
  }

  async resolver(uuid: string, observacao: string) {
    return this.http.post(`servicos/painel/ocorrencias/${uuid}/resolver`, { observacao });
  }
}
