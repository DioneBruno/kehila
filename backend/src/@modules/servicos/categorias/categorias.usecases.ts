import { ApiError } from "src/@modules/shared/apiError";
import { garantirUuid } from "../shared/garantirUuid";
import { Categoria, CategoriaDados, CategoriasRepository, MSG_CATEGORIA_NAO_ENCONTRADA } from "./categorias.repository";

export type CategoriaInput = { nome?: unknown; icone?: unknown; ordem?: unknown; ativa?: unknown };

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

function validarAtiva(valor: unknown): boolean {
  if (typeof valor !== "boolean") throw new ApiError("Campo ativa deve ser verdadeiro ou falso");
  return valor;
}

export class ListarCategoriasUsecase {
  constructor(readonly repo: CategoriasRepository) {}
  async execute(companyUuid: string): Promise<Categoria[]> {
    exigirEmpresa(companyUuid);
    return this.repo.listar(companyUuid);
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
