import AxiosAdapter from "../http/axiosAdapter";

const http = new AxiosAdapter();

export interface Categoria {
  uuid: string;
  nome: string;
  icone: string | null;
  /** URL temporária da imagem cadastrada no painel; sem imagem, o app usa o ícone. */
  imagemUrl: string | null;
}

export const categoriaHttp = {
  listar: (): Promise<Categoria[]> => http.get("/servicos/publico/categorias"),
};
