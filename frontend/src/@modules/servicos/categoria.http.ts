import type HttpClient from "../http/httpClient.interface";

export type Categoria = {
  uuid: string;
  nome: string;
  icone: string | null;
  ordem: number;
  ativa: boolean;
  /** Aparece na faixa de categorias do início do app. */
  mostrarNoInicio: boolean;
  imagemArquivoUuid: string | null;
  imagemUrl: string | null;
};

/** `pedeTrajeto`: o pedido informa partida, chegada e km (transporte). `aceitaMidia`: o pedido aceita áudio, fotos e vídeos. */
export type ParametrosServico = { pedeTrajeto: boolean; aceitaMidia: boolean };
/**
 * `icone`: nome do Material Icons; null usa o do pai (serviço → grupo → categoria). `imagemUrl`: imagem (URL
 * temporária) que o app mostra no lugar do ícone. `mostrarNoInicio`: o grupo marcado vira uma lista no início do
 * app, com os seus serviços marcados.
 */
type ItemNo = {
  uuid: string;
  nome: string;
  icone: string | null;
  ordem: number;
  ativo: boolean;
  mostrarNoInicio: boolean;
  imagemArquivoUuid: string | null;
  imagemUrl: string | null;
};
export type ServicoNo = ItemNo & ParametrosServico;
export type GrupoNo = ItemNo & { servicos: ServicoNo[] };
/** Categoria com seus grupos e serviços (o painel recebe a árvore inteira, inclusive inativos). */
export type CategoriaNo = Categoria & { grupos: GrupoNo[] };

/** Grupo e serviço: nome 1..80; não mudam de pai (o pai só vai na inclusão). */
/** O que o catálogo base criou; `existentes` conta itens do catálogo que já existiam e ficaram como estavam. */
export type ResultadoCatalogo = { categorias: number; grupos: number; servicos: number; existentes: number; ligados: number };

/** `imagemArquivoUuid`: ausente mantém a imagem, null remove, uuid troca (arquivo já confirmado). */
export type ItemInput = {
  nome: string;
  icone?: string | null;
  ordem?: number;
  ativo?: boolean;
  mostrarNoInicio?: boolean;
  imagemArquivoUuid?: string | null;
};
export type ServicoInput = ItemInput & Partial<ParametrosServico>;

/** `imagemArquivoUuid`: ausente mantém a imagem, null remove, uuid troca (arquivo já confirmado). */
export type CategoriaInput = {
  nome: string;
  icone?: string | null;
  ordem?: number;
  ativa?: boolean;
  mostrarNoInicio?: boolean;
  imagemArquivoUuid?: string | null;
};

export class CategoriaHttp {
  constructor(readonly http: HttpClient) {}

  async listar(): Promise<{ data: CategoriaNo[] }> {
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

  /** Imagem de grupo ou serviço: mesmo envio da categoria (multipart pelo backend). */
  async enviarImagemItem(tipo: "grupo" | "servico", arquivo: File): Promise<{ uuid: string }> {
    const form = new FormData();
    form.append("arquivo", arquivo);
    return this.http.post(`servicos/painel/${tipo === "grupo" ? "grupos" : "servicos"}/imagem`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  }

  async deletar(uuid: string) {
    return this.http.delete(`servicos/painel/categorias/${uuid}`);
  }

  async incluirGrupo(categoriaUuid: string, input: ItemInput): Promise<{ data: { uuid: string } }> {
    return this.http.post("servicos/painel/grupos", { categoriaUuid, ...input });
  }

  async alterarGrupo(uuid: string, input: ItemInput) {
    return this.http.patch(`servicos/painel/grupos/${uuid}`, input);
  }

  async excluirGrupo(uuid: string) {
    return this.http.delete(`servicos/painel/grupos/${uuid}`);
  }

  /** `ligados`: prestadores que já tinham o grupo inteiro marcado e passam a oferecer o serviço novo. */
  async incluirServico(grupoUuid: string, input: ServicoInput): Promise<{ data: { uuid: string; ligados: number } }> {
    return this.http.post("servicos/painel/servicos", { grupoUuid, ...input });
  }

  async alterarServico(uuid: string, input: ServicoInput) {
    return this.http.patch(`servicos/painel/servicos/${uuid}`, input);
  }

  async excluirServico(uuid: string) {
    return this.http.delete(`servicos/painel/servicos/${uuid}`);
  }

  /** Só admin: cadastra o catálogo base, só acrescentando o que falta. */
  async cadastrarCatalogoBase(): Promise<{ data: ResultadoCatalogo }> {
    return this.http.post("servicos/painel/catalogo-base", {});
  }
}
