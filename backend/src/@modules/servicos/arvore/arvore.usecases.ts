import { ApiError } from "src/@modules/shared/apiError";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { MSG_CATEGORIA_NAO_ENCONTRADA } from "../categorias/categorias.repository";
import { comImagemUrl } from "../categorias/categorias.usecases";
import { garantirUuid } from "../shared/garantirUuid";
import {
  ArvoreRepository,
  CategoriaNo,
  CategoriaPublicaNo,
  ItemDados,
  MSG_GRUPO_NAO_ENCONTRADO,
  MSG_SERVICO_NAO_ENCONTRADO,
} from "./arvore.repository";

export type ItemInput = { companyUuid: string; nome?: unknown; ordem?: unknown; ativo?: unknown };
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

function dadosNovos(input: ItemInput, mensagemNome: string): ItemDados {
  return {
    nome: validarNome(input.nome, mensagemNome),
    ordem: input.ordem === undefined ? 0 : validarOrdem(input.ordem),
    ativo: input.ativo === undefined ? true : validarAtivo(input.ativo),
  };
}

function dadosAlterados(input: ItemInput, atual: ItemDados, mensagemNome: string): ItemDados {
  return {
    nome: input.nome === undefined ? atual.nome : validarNome(input.nome, mensagemNome),
    ordem: input.ordem === undefined ? atual.ordem : validarOrdem(input.ordem),
    ativo: input.ativo === undefined ? atual.ativo : validarAtivo(input.ativo),
  };
}

/** Árvore completa do painel (inclui inativos e ramos vazios), com a URL assinada da imagem da categoria. */
export class ArvorePainelUsecase {
  constructor(
    readonly repo: ArvoreRepository,
    readonly storage: StorageInterface,
  ) {}
  async execute(companyUuid: string): Promise<CategoriaNo[]> {
    exigirEmpresa(companyUuid);
    const arvore = await this.repo.arvore(companyUuid, false);
    return Promise.all(arvore.map(async ({ grupos, ...categoria }) => ({ ...(await comImagemUrl(this.storage, categoria)), grupos })));
  }
}

/** Árvore da vitrine: só o visível, com os campos que o app usa. */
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
        grupos: categoria.grupos.map((g) => ({ uuid: g.uuid, nome: g.nome, servicos: g.servicos.map((s) => ({ uuid: s.uuid, nome: s.nome })) })),
      })),
    );
  }
}

export class IncluirGrupoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: IncluirGrupoInput): Promise<ItemCriado> {
    exigirEmpresa(input.companyUuid);
    const categoriaUuid = garantirUuid(input.categoriaUuid, MSG_CATEGORIA_NAO_ENCONTRADA);
    const dados = dadosNovos(input, MSG_NOME_GRUPO);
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
    await this.repo.alterarGrupo(input.companyUuid, uuid, dadosAlterados(input, atual, MSG_NOME_GRUPO));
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
    const dados = dadosNovos(input, MSG_NOME_SERVICO);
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
    await this.repo.alterarServico(input.companyUuid, uuid, dadosAlterados(input, atual, MSG_NOME_SERVICO));
  }
}

export class DeletarServicoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: DeletarItemInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    await this.repo.deletarServico(input.companyUuid, garantirUuid(input.uuid, MSG_SERVICO_NAO_ENCONTRADO));
  }
}
