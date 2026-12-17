import type HttpClient from "../http/httpClient.interface";

export type Categoria = { uuid: string; nome: string; icone: string | null; ordem: number; ativa: boolean };
export type CategoriaInput = { nome: string; icone?: string | null; ordem?: number; ativa?: boolean };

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

  async deletar(uuid: string) {
    return this.http.delete(`servicos/painel/categorias/${uuid}`);
  }
}
