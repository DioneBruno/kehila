import type HttpClient from "../http/httpClient.interface";

export type DocumentoSituacao = "vencido" | "vence_em_breve" | "em_dia" | "sem_validade";
export type DocumentoDonoTipo = "imovel" | "pessoa" | "contrato";

export type Documento = {
  uuid: string;
  nome: string;
  observacoes: string | null;
  donoTipo: DocumentoDonoTipo;
  imovelUuid: string | null;
  /** Em documento de contrato, é o imóvel do contrato (e `imovelUuid` vem nulo). */
  imovelIdentificacao: string | null;
  pessoaUuid: string | null;
  pessoaNome: string | null;
  contratoUuid: string | null;
  contratoNumero: string | null;
  inquilinoNome: string | null;
  proprietarioUuid: string;
  proprietarioNome: string;
  validade: string | null;
  situacao: DocumentoSituacao;
  versaoAtualUuid: string;
  nomeArquivo: string;
  enviadoEm: string;
  versoes: number;
  createdAt: string;
};

export type DocumentoVersao = {
  uuid: string;
  validade: string | null;
  nomeArquivo: string;
  contentType: string;
  tamanho: number;
  enviadoEm: string;
  enviadoPorNome: string | null;
};

export type DocumentoDetalhe = Documento & { historico: DocumentoVersao[] };

export type ListarDocumentosFiltro = {
  imovelUuid?: string | undefined;
  pessoaUuid?: string | undefined;
  contratoUuid?: string | undefined;
  proprietarioUuid?: string | undefined;
  situacao?: DocumentoSituacao | undefined;
  busca?: string | undefined;
  pagina?: number | undefined;
  porPagina?: number | undefined;
};

/** Inclusão: o documento é de um só: imóvel, pessoa ou contrato. */
export type DocumentoInput = {
  nome: string;
  imovelUuid?: string | null;
  pessoaUuid?: string | null;
  contratoUuid?: string | null;
  validade?: string | null;
  observacoes?: string | null;
};

/** Alteração: `validade` é a da versão atual; `null` limpa a validade. */
export type DocumentoEditavelInput = {
  nome?: string;
  observacoes?: string | null;
  validade?: string | null;
};

export type DocumentosLista = {
  success: boolean;
  data: Documento[];
  meta: { total: number; vencidos: number; vencendo: number };
};

export class DocumentoHttp {
  constructor(readonly http: HttpClient) {}

  async listar(filtro: ListarDocumentosFiltro = {}): Promise<DocumentosLista> {
    return this.http.get("imoveis/documentos", { params: filtro });
  }

  async buscar(uuid: string): Promise<{ data: DocumentoDetalhe }> {
    return this.http.get(`imoveis/documentos/${uuid}`);
  }

  async nomes(): Promise<{ data: string[] }> {
    return this.http.get("imoveis/documentos/nomes");
  }

  async incluir(input: DocumentoInput, arquivo: File): Promise<{ data: { uuid: string } }> {
    const form = new FormData();
    form.append("nome", input.nome);
    if (input.imovelUuid) form.append("imovelUuid", input.imovelUuid);
    if (input.pessoaUuid) form.append("pessoaUuid", input.pessoaUuid);
    if (input.contratoUuid) form.append("contratoUuid", input.contratoUuid);
    if (input.validade) form.append("validade", input.validade);
    if (input.observacoes) form.append("observacoes", input.observacoes);
    form.append("arquivo", arquivo);
    return this.http.post("imoveis/documentos", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  }

  async alterar(uuid: string, input: DocumentoEditavelInput) {
    return this.http.patch(`imoveis/documentos/${uuid}`, input);
  }

  async deletar(uuid: string) {
    return this.http.delete(`imoveis/documentos/${uuid}`);
  }

  async novaVersao(
    uuid: string,
    arquivo: File,
    validade?: string | null,
  ): Promise<{ data: { uuid: string } }> {
    const form = new FormData();
    if (validade) form.append("validade", validade);
    form.append("arquivo", arquivo);
    return this.http.post(`imoveis/documentos/${uuid}/versoes`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  }

  async urlVersao(
    uuid: string,
    versaoUuid: string,
  ): Promise<{ data: { url: string; nomeArquivo: string } }> {
    return this.http.get(`imoveis/documentos/${uuid}/versoes/${versaoUuid}/url`);
  }

  async removerVersao(uuid: string, versaoUuid: string) {
    return this.http.delete(`imoveis/documentos/${uuid}/versoes/${versaoUuid}`);
  }
}
