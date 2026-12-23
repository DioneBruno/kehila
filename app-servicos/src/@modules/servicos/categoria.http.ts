import AxiosAdapter from "../http/axiosAdapter";

const http = new AxiosAdapter();

/** `icone`: nome do Material Icons; null usa o do pai (serviço → grupo → categoria). */
export interface ServicoPublico {
  uuid: string;
  nome: string;
  icone: string | null;
  /** O pedido informa partida e chegada (transporte) e mostra a distância em km. */
  pedeTrajeto: boolean;
  /** O pedido aceita áudio, fotos e vídeos. */
  aceitaMidia: boolean;
}

export interface GrupoPublico {
  uuid: string;
  nome: string;
  icone: string | null;
  servicos: ServicoPublico[];
}

/** Categoria da árvore pública: só vem o que está visível (com ao menos um serviço ativo), já na ordem. */
export interface CategoriaPublica {
  uuid: string;
  nome: string;
  icone: string | null;
  /** URL temporária da imagem cadastrada no painel; sem imagem, o app usa o ícone. */
  imagemUrl: string | null;
  /** Aparece na faixa de categorias do início (parametrizado no painel). */
  mostrarNoInicio: boolean;
  grupos: GrupoPublico[];
}

export const categoriaHttp = {
  listar: (): Promise<CategoriaPublica[]> => http.get("/servicos/publico/categorias"),
};
