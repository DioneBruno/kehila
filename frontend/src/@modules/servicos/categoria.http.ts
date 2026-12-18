import type HttpClient from "../http/httpClient.interface";

export type Categoria = {
  uuid: string;
  nome: string;
  icone: string | null;
  ordem: number;
  ativa: boolean;
  imagemArquivoUuid: string | null;
  imagemUrl: string | null;
};
/** `imagemArquivoUuid`: ausente mantém a imagem, null remove, uuid troca (arquivo já confirmado). */
export type CategoriaInput = {
  nome: string;
  icone?: string | null;
  ordem?: number;
  ativa?: boolean;
  imagemArquivoUuid?: string | null;
};

export class CategoriaHttp {
  constructor(readonly http: HttpClient) {}

  async listar(): Promise<{ data: Categoria[] }> {
    return this.http.get("servicos/painel/categorias");
  }

  async incluir(input: CategoriaInput): Promise<{ data: Categoria }> {
    return this.http.post("servicos/painel/categorias", input);
  }

  async alterar(uuid: string, input: CategoriaInput) {
    return this.http.patch(`servicos/painel/categorias/${uuid}`, input);
  }

  /** Envia a imagem ao backend (multipart, como no Imóveis); ele grava no storage e devolve o uuid. */
  async enviarImagem(arquivo: File): Promise<{ uuid: string }> {
    const form = new FormData();
    form.append("arquivo", arquivo);
    return this.http.post("servicos/painel/categorias/imagem", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  }

  async deletar(uuid: string) {
    return this.http.delete(`servicos/painel/categorias/${uuid}`);
  }
}
