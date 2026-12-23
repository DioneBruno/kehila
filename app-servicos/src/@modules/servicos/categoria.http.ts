import AxiosAdapter from "../http/axiosAdapter";
import { urlApi } from "../http/urlApi";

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
  /** URL fixa da imagem cadastrada no painel (fica em cache no navegador); sem imagem, o app usa o ícone. */
  imagemUrl: string | null;
  /** Aparece na faixa de categorias do início (parametrizado no painel). */
  mostrarNoInicio: boolean;
  grupos: GrupoPublico[];
}

/** A API manda o caminho da imagem (`/servicos/imagens/<uuid>`); o app completa com o endereço da API. */
function urlImagem(imagemUrl: string | null): string | null {
  return imagemUrl?.startsWith("/") ? `${urlApi()}${imagemUrl}` : imagemUrl;
}

/** Use a store `catalogo` nas telas: ela guarda a árvore e evita buscar de novo a cada tela. */
export const categoriaHttp = {
  listar: async (): Promise<CategoriaPublica[]> => {
    const arvore: CategoriaPublica[] = await http.get("/servicos/publico/categorias");
    return arvore.map((c) => ({ ...c, imagemUrl: urlImagem(c.imagemUrl) }));
  },
};
