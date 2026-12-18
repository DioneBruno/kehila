import AxiosAdapter from "../http/axiosAdapter";

const http = new AxiosAdapter();

export interface ServicoPublico {
  uuid: string;
  nome: string;
}

export interface GrupoPublico {
  uuid: string;
  nome: string;
  servicos: ServicoPublico[];
}

/** Categoria da árvore pública: só vem o que está visível (com ao menos um serviço ativo), já na ordem. */
export interface CategoriaPublica {
  uuid: string;
  nome: string;
  icone: string | null;
  /** URL temporária da imagem cadastrada no painel; sem imagem, o app usa o ícone. */
  imagemUrl: string | null;
  grupos: GrupoPublico[];
}

/** Nome antigo, ainda usado pelo novo pedido e pelo perfil do prestador. */
export type Categoria = CategoriaPublica;

export const categoriaHttp = {
  listar: (): Promise<CategoriaPublica[]> => http.get("/servicos/publico/categorias"),
};
