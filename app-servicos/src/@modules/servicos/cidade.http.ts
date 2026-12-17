import AxiosAdapter from "../http/axiosAdapter";

const http = new AxiosAdapter();

export interface Cidade {
  ibge: number;
  nome: string;
  uf: string;
}

export const cidadeHttp = {
  buscar: (busca: string): Promise<Cidade[]> => http.get("/servicos/publico/cidades", { params: { busca }, silencioso: true }),
};
