import type HttpClient from "../http/httpClient.interface";

export type Ponto = { latitude: number; longitude: number };
/** Contorno fechado: o último ponto liga no primeiro (não é repetido). */
export type Poligono = Ponto[];

export type Municipio = { ibge: number; nome: string; uf: string };

export type CidadeAtendida = Municipio & { uuid: string; poligonos: Poligono[] };

export type CidadeAtendidaInput = { cidadeIbge: number; poligonos: Poligono[] };

export class CidadeHttp {
  constructor(readonly http: HttpClient) {}

  async listar(): Promise<{ data: CidadeAtendida[] }> {
    return this.http.get("servicos/painel/cidades");
  }

  async incluir(input: CidadeAtendidaInput): Promise<{ data: CidadeAtendida }> {
    return this.http.post("servicos/painel/cidades", input);
  }

  async alterar(uuid: string, input: CidadeAtendidaInput) {
    return this.http.patch(`servicos/painel/cidades/${uuid}`, input);
  }

  async deletar(uuid: string) {
    return this.http.delete(`servicos/painel/cidades/${uuid}`);
  }

  async buscarMunicipios(busca: string): Promise<{ data: Municipio[] }> {
    return this.http.get(`servicos/painel/municipios?busca=${encodeURIComponent(busca)}`);
  }
}
