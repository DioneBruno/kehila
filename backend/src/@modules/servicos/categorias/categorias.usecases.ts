import { ApiError } from "src/@modules/shared/apiError";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { garantirUuid } from "../shared/garantirUuid";
import { Categoria, CategoriaComCaminho, CategoriaDados, CategoriasRepository, MSG_CATEGORIA_NAO_ENCONTRADA } from "./categorias.repository";

export type CategoriaInput = {
  nome?: unknown;
  icone?: unknown;
  ordem?: unknown;
  ativa?: unknown;
  mostrarNoInicio?: unknown;
  imagemArquivoUuid?: unknown;
};
export type CategoriaComImagem = Categoria & { imagemUrl: string | null };

export const MSG_IMAGEM_INVALIDA = "Imagem inválida";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Mesma validade das URLs do layout (ícone do app): a lista fica em tela por bastante tempo. */
export const URL_IMAGEM_EXPIRA_EM_SEGUNDOS = 24 * 60 * 60;

/** Troca o caminho interno do storage por uma URL assinada de leitura. */
export async function comImagemUrl(storage: StorageInterface, categoria: CategoriaComCaminho): Promise<CategoriaComImagem> {
  const { imagemPath, ...resto } = categoria;
  const imagemUrl = imagemPath ? await storage.generatePresignerUrl(imagemPath, URL_IMAGEM_EXPIRA_EM_SEGUNDOS) : null;
  return { ...resto, imagemUrl };
}

function exigirEmpresa(companyUuid: string) {
  if (!companyUuid) throw new ApiError("Empresa não identificada", 401);
}

function validarNome(valor: unknown): string {
  const nome = typeof valor === "string" ? valor.trim() : "";
  if (nome.length < 1 || nome.length > 80) throw new ApiError("Nome da categoria deve ter entre 1 e 80 caracteres");
  return nome;
}

function validarIcone(valor: unknown): string | null {
  if (valor === undefined || valor === null || valor === "") return null;
  if (typeof valor !== "string" || valor.trim().length > 60) throw new ApiError("Ícone deve ter no máximo 60 caracteres");
  return valor.trim();
}

function validarOrdem(valor: unknown): number {
  if (!Number.isInteger(valor) || (valor as number) < -32768 || (valor as number) > 32767) throw new ApiError("Ordem inválida");
  return valor as number;
}

/** Vazio/nulo remove a imagem; senão precisa ser arquivo `categoria` confirmado da empresa. */
async function validarImagem(repo: CategoriasRepository, companyUuid: string, valor: unknown): Promise<string | null> {
  if (valor === null || valor === "") return null;
  if (typeof valor !== "string" || !UUID.test(valor)) throw new ApiError(MSG_IMAGEM_INVALIDA, 400);
  const uuid = valor.toLowerCase();
  if (!(await repo.imagemValida(companyUuid, uuid))) throw new ApiError(MSG_IMAGEM_INVALIDA, 400);
  return uuid;
}

function validarAtiva(valor: unknown): boolean {
  if (typeof valor !== "boolean") throw new ApiError("Campo ativa deve ser verdadeiro ou falso");
  return valor;
}

function validarMostrarNoInicio(valor: unknown): boolean {
  if (typeof valor !== "boolean") throw new ApiError("Campo mostrar no início deve ser verdadeiro ou falso");
  return valor;
}

export class ListarCategoriasUsecase {
  constructor(
    readonly repo: CategoriasRepository,
    readonly storage: StorageInterface,
  ) {}
  async execute(companyUuid: string): Promise<CategoriaComImagem[]> {
    exigirEmpresa(companyUuid);
    const categorias = await this.repo.listar(companyUuid);
    return Promise.all(categorias.map((c) => comImagemUrl(this.storage, c)));
  }
}

export class IncluirCategoriaUsecase {
  constructor(readonly repo: CategoriasRepository) {}
  async execute(input: CategoriaInput & { companyUuid: string }): Promise<Categoria> {
    exigirEmpresa(input.companyUuid);
    const dados: CategoriaDados = {
      nome: validarNome(input.nome),
      icone: validarIcone(input.icone),
      ordem: input.ordem === undefined ? 0 : validarOrdem(input.ordem),
      ativa: input.ativa === undefined ? true : validarAtiva(input.ativa),
      mostrarNoInicio: input.mostrarNoInicio === undefined ? true : validarMostrarNoInicio(input.mostrarNoInicio),
      imagemArquivoUuid: input.imagemArquivoUuid === undefined ? null : await validarImagem(this.repo, input.companyUuid, input.imagemArquivoUuid),
    };
    return this.repo.incluir(input.companyUuid, dados);
  }
}

export class AlterarCategoriaUsecase {
  constructor(readonly repo: CategoriasRepository) {}
  async execute(input: CategoriaInput & { companyUuid: string; uuid: string }): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const uuid = garantirUuid(input.uuid, MSG_CATEGORIA_NAO_ENCONTRADA);
    const atual = await this.repo.buscar(input.companyUuid, uuid);
    if (!atual) throw new ApiError(MSG_CATEGORIA_NAO_ENCONTRADA, 404);
    const dados: CategoriaDados = {
      nome: input.nome === undefined ? atual.nome : validarNome(input.nome),
      icone: input.icone === undefined ? atual.icone : validarIcone(input.icone),
      ordem: input.ordem === undefined ? atual.ordem : validarOrdem(input.ordem),
      ativa: input.ativa === undefined ? atual.ativa : validarAtiva(input.ativa),
      mostrarNoInicio: input.mostrarNoInicio === undefined ? atual.mostrarNoInicio : validarMostrarNoInicio(input.mostrarNoInicio),
      imagemArquivoUuid:
        input.imagemArquivoUuid === undefined ? atual.imagemArquivoUuid : await validarImagem(this.repo, input.companyUuid, input.imagemArquivoUuid),
    };
    await this.repo.alterar(input.companyUuid, uuid, dados);
  }
}

export class DeletarCategoriaUsecase {
  constructor(readonly repo: CategoriasRepository) {}
  async execute(input: { companyUuid: string; uuid: string }): Promise<void> {
    exigirEmpresa(input.companyUuid);
    await this.repo.deletar(input.companyUuid, garantirUuid(input.uuid, MSG_CATEGORIA_NAO_ENCONTRADA));
  }
}
