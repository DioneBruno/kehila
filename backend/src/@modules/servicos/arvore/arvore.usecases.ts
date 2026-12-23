import { ApiError } from "src/@modules/shared/apiError";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { MSG_CATEGORIA_NAO_ENCONTRADA } from "../categorias/categorias.repository";
import { ArquivosService } from "../arquivos/arquivos.service";
import { MSG_IMAGEM_FORMATO } from "../categorias/categoriaImagem.usecase";
import { comImagemUrl, MSG_IMAGEM_INVALIDA, URL_IMAGEM_EXPIRA_EM_SEGUNDOS } from "../categorias/categorias.usecases";
import { garantirUuid } from "../shared/garantirUuid";
import {
  ArvoreRepository,
  CategoriaNo,
  CategoriaPublicaNo,
  GrupoNo,
  GrupoNoComCaminho,
  ItemDados,
  MSG_GRUPO_NAO_ENCONTRADO,
  MSG_SERVICO_NAO_ENCONTRADO,
} from "./arvore.repository";

export type ItemInput = {
  companyUuid: string;
  nome?: unknown;
  ordem?: unknown;
  ativo?: unknown;
  imagemArquivoUuid?: unknown;
  mostrarInicio?: unknown;
};
type TipoItem = "grupo" | "servico";
export type IncluirGrupoInput = ItemInput & { categoriaUuid?: unknown };
export type IncluirServicoInput = ItemInput & { grupoUuid?: unknown };
export type AlterarItemInput = ItemInput & { uuid?: unknown };
export type DeletarItemInput = { companyUuid: string; uuid?: unknown };
export type ItemCriado = ItemDados & { uuid: string };

const MSG_NOME_GRUPO = "Nome do grupo deve ter entre 1 e 80 caracteres";
const MSG_NOME_SERVICO = "Nome do serviço deve ter entre 1 e 80 caracteres";
const NOME_MAXIMO = 80;
const ORDEM_MINIMA = -32768;
const ORDEM_MAXIMA = 32767;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function exigirEmpresa(companyUuid: string) {
  if (!companyUuid) throw new ApiError("Empresa não identificada", 401);
}

function validarNome(valor: unknown, mensagem: string): string {
  const nome = typeof valor === "string" ? valor.trim() : "";
  if (nome.length < 1 || nome.length > NOME_MAXIMO) throw new ApiError(mensagem);
  return nome;
}

function validarOrdem(valor: unknown): number {
  if (!Number.isInteger(valor) || (valor as number) < ORDEM_MINIMA || (valor as number) > ORDEM_MAXIMA) throw new ApiError("Ordem inválida");
  return valor as number;
}

function validarAtivo(valor: unknown): boolean {
  if (typeof valor !== "boolean") throw new ApiError("Campo ativo deve ser verdadeiro ou falso");
  return valor;
}

function validarMostrarInicio(valor: unknown): boolean {
  if (typeof valor !== "boolean") throw new ApiError("Campo mostrarInicio deve ser verdadeiro ou falso");
  return valor;
}

/** Vazio/nulo remove a imagem; senão precisa ser arquivo do tipo (`grupo` ou `servico`) confirmado da empresa. */
async function validarImagem(repo: ArvoreRepository, companyUuid: string, tipo: TipoItem, valor: unknown): Promise<string | null> {
  if (valor === null || valor === "") return null;
  if (typeof valor !== "string" || !UUID.test(valor)) throw new ApiError(MSG_IMAGEM_INVALIDA, 400);
  const uuid = valor.toLowerCase();
  if (!(await repo.imagemValida(companyUuid, tipo, uuid))) throw new ApiError(MSG_IMAGEM_INVALIDA, 400);
  return uuid;
}

async function dadosNovos(repo: ArvoreRepository, input: ItemInput, tipo: TipoItem, mensagemNome: string): Promise<ItemDados> {
  return {
    nome: validarNome(input.nome, mensagemNome),
    ordem: input.ordem === undefined ? 0 : validarOrdem(input.ordem),
    ativo: input.ativo === undefined ? true : validarAtivo(input.ativo),
    imagemArquivoUuid: input.imagemArquivoUuid === undefined ? null : await validarImagem(repo, input.companyUuid, tipo, input.imagemArquivoUuid),
    mostrarInicio: input.mostrarInicio === undefined ? false : validarMostrarInicio(input.mostrarInicio),
  };
}

async function dadosAlterados(repo: ArvoreRepository, input: ItemInput, atual: ItemDados, tipo: TipoItem, mensagemNome: string): Promise<ItemDados> {
  return {
    nome: input.nome === undefined ? atual.nome : validarNome(input.nome, mensagemNome),
    ordem: input.ordem === undefined ? atual.ordem : validarOrdem(input.ordem),
    ativo: input.ativo === undefined ? atual.ativo : validarAtivo(input.ativo),
    imagemArquivoUuid:
      input.imagemArquivoUuid === undefined ? atual.imagemArquivoUuid : await validarImagem(repo, input.companyUuid, tipo, input.imagemArquivoUuid),
    mostrarInicio: input.mostrarInicio === undefined ? atual.mostrarInicio : validarMostrarInicio(input.mostrarInicio),
  };
}

async function urlDaImagem(storage: StorageInterface, path: string | null): Promise<string | null> {
  return path ? storage.generatePresignerUrl(path, URL_IMAGEM_EXPIRA_EM_SEGUNDOS) : null;
}

/** Troca o caminho da imagem do grupo e de cada serviço pela URL assinada. */
async function gruposComImagemUrl(storage: StorageInterface, grupos: GrupoNoComCaminho[]): Promise<GrupoNo[]> {
  return Promise.all(
    grupos.map(async ({ imagemPath, servicos, ...grupo }) => ({
      ...grupo,
      imagemUrl: await urlDaImagem(storage, imagemPath),
      servicos: await Promise.all(servicos.map(async ({ imagemPath: caminho, ...s }) => ({ ...s, imagemUrl: await urlDaImagem(storage, caminho) }))),
    })),
  );
}

/** Imagem de grupo ou serviço enviada pelo painel: passa pelo servidor, só JPG, PNG ou WebP (como a da categoria). */
export class ItemImagemUsecase {
  constructor(private readonly arquivos: ArquivosService) {}

  enviar(companyUuid: string, tipo: TipoItem, buffer: unknown): Promise<{ uuid: string }> {
    return this.arquivos.gravarDaEmpresa(companyUuid, tipo, buffer, ["image/jpeg", "image/png", "image/webp"], MSG_IMAGEM_FORMATO);
  }
}

/** Árvore completa do painel (inclui inativos e ramos vazios), com a URL assinada das imagens. */
export class ArvorePainelUsecase {
  constructor(
    readonly repo: ArvoreRepository,
    readonly storage: StorageInterface,
  ) {}
  async execute(companyUuid: string): Promise<CategoriaNo[]> {
    exigirEmpresa(companyUuid);
    const arvore = await this.repo.arvore(companyUuid, false);
    return Promise.all(
      arvore.map(async ({ grupos, ...categoria }) => ({
        ...(await comImagemUrl(this.storage, categoria)),
        grupos: await gruposComImagemUrl(this.storage, grupos),
      })),
    );
  }
}

/** Árvore da vitrine: só o visível, com os campos que o app usa (inclusive o destaque no início). */
export class ArvorePublicaUsecase {
  constructor(
    readonly repo: ArvoreRepository,
    readonly storage: StorageInterface,
  ) {}
  async execute(companyUuid: string): Promise<CategoriaPublicaNo[]> {
    exigirEmpresa(companyUuid);
    const arvore = await this.repo.arvore(companyUuid, true);
    return Promise.all(
      arvore.map(async (categoria) => ({
        uuid: categoria.uuid,
        nome: categoria.nome,
        icone: categoria.icone,
        imagemUrl: (await comImagemUrl(this.storage, categoria)).imagemUrl,
        grupos: (await gruposComImagemUrl(this.storage, categoria.grupos)).map((g) => ({
          uuid: g.uuid,
          nome: g.nome,
          imagemUrl: g.imagemUrl,
          mostrarInicio: g.mostrarInicio,
          servicos: g.servicos.map((s) => ({ uuid: s.uuid, nome: s.nome, imagemUrl: s.imagemUrl, mostrarInicio: s.mostrarInicio })),
        })),
      })),
    );
  }
}

export class IncluirGrupoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: IncluirGrupoInput): Promise<ItemCriado> {
    exigirEmpresa(input.companyUuid);
    const categoriaUuid = garantirUuid(input.categoriaUuid, MSG_CATEGORIA_NAO_ENCONTRADA);
    const dados = await dadosNovos(this.repo, input, "grupo", MSG_NOME_GRUPO);
    const { uuid } = await this.repo.incluirGrupo(input.companyUuid, categoriaUuid, dados);
    return { uuid, ...dados };
  }
}

export class AlterarGrupoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: AlterarItemInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const uuid = garantirUuid(input.uuid, MSG_GRUPO_NAO_ENCONTRADO);
    const atual = await this.repo.buscarGrupo(input.companyUuid, uuid);
    if (!atual) throw new ApiError(MSG_GRUPO_NAO_ENCONTRADO, 404);
    await this.repo.alterarGrupo(input.companyUuid, uuid, await dadosAlterados(this.repo, input, atual, "grupo", MSG_NOME_GRUPO));
  }
}

export class DeletarGrupoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: DeletarItemInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    await this.repo.deletarGrupo(input.companyUuid, garantirUuid(input.uuid, MSG_GRUPO_NAO_ENCONTRADO));
  }
}

/** `ligados`: quantos prestadores receberam o serviço novo por já terem o grupo inteiro marcado. */
export class IncluirServicoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: IncluirServicoInput): Promise<ItemCriado & { ligados: number }> {
    exigirEmpresa(input.companyUuid);
    const grupoUuid = garantirUuid(input.grupoUuid, MSG_GRUPO_NAO_ENCONTRADO);
    const dados = await dadosNovos(this.repo, input, "servico", MSG_NOME_SERVICO);
    const { uuid, ligados } = await this.repo.incluirServico(input.companyUuid, grupoUuid, dados);
    return { uuid, ...dados, ligados };
  }
}

export class AlterarServicoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: AlterarItemInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const uuid = garantirUuid(input.uuid, MSG_SERVICO_NAO_ENCONTRADO);
    const atual = await this.repo.buscarServico(input.companyUuid, uuid);
    if (!atual) throw new ApiError(MSG_SERVICO_NAO_ENCONTRADO, 404);
    await this.repo.alterarServico(input.companyUuid, uuid, await dadosAlterados(this.repo, input, atual, "servico", MSG_NOME_SERVICO));
  }
}

export class DeletarServicoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: DeletarItemInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    await this.repo.deletarServico(input.companyUuid, garantirUuid(input.uuid, MSG_SERVICO_NAO_ENCONTRADO));
  }
}
