import { ApiError } from "src/@modules/shared/apiError";
import { garantirUuid } from "../shared/garantirUuid";
import { MSG_PLANO_NAO_ENCONTRADO, Plano, PlanoDados, PlanosRepository } from "./planos.repository";

export type PlanoInput = {
  nome?: unknown;
  prioridade?: unknown;
  atrasoAvisoMinutos?: unknown;
  valorMensal?: unknown;
  diasGratis?: unknown;
  ativo?: unknown;
};

const MAX_ATRASO_MINUTOS = 10080;

function exigirEmpresa(companyUuid: string) {
  if (!companyUuid) throw new ApiError("Empresa não identificada", 401);
}

function validarNome(valor: unknown): string {
  const nome = typeof valor === "string" ? valor.trim() : "";
  if (nome.length < 1 || nome.length > 60) throw new ApiError("Nome do plano deve ter entre 1 e 60 caracteres");
  return nome;
}

function validarPrioridade(valor: unknown): number {
  if (!Number.isInteger(valor) || (valor as number) < 1 || (valor as number) > 32767)
    throw new ApiError("Prioridade deve ser um inteiro maior ou igual a 1");
  return valor as number;
}

function validarAtraso(valor: unknown): number {
  if (!Number.isInteger(valor) || (valor as number) < 0 || (valor as number) > MAX_ATRASO_MINUTOS) {
    throw new ApiError(`Atraso do aviso deve ser entre 0 e ${MAX_ATRASO_MINUTOS} minutos`);
  }
  return valor as number;
}

function validarValor(valor: unknown): number {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0 || valor > 9999999999) throw new ApiError("Valor mensal inválido");
  return Math.round(valor * 100) / 100;
}

function validarDiasGratis(valor: unknown): number {
  if (!Number.isInteger(valor) || (valor as number) < 0 || (valor as number) > 2147483647) throw new ApiError("Dias grátis inválido");
  return valor as number;
}

function validarAtivo(valor: unknown): boolean {
  if (typeof valor !== "boolean") throw new ApiError("Campo ativo deve ser verdadeiro ou falso");
  return valor;
}

export class ListarPlanosUsecase {
  constructor(readonly repo: PlanosRepository) {}
  async execute(companyUuid: string): Promise<Plano[]> {
    exigirEmpresa(companyUuid);
    return this.repo.listar(companyUuid);
  }
}

export class IncluirPlanoUsecase {
  constructor(readonly repo: PlanosRepository) {}
  async execute(input: PlanoInput & { companyUuid: string }): Promise<Plano> {
    exigirEmpresa(input.companyUuid);
    const dados: PlanoDados = {
      nome: validarNome(input.nome),
      prioridade: validarPrioridade(input.prioridade),
      atrasoAvisoMinutos: validarAtraso(input.atrasoAvisoMinutos),
      valorMensal: validarValor(input.valorMensal),
      diasGratis: validarDiasGratis(input.diasGratis),
      ativo: input.ativo === undefined ? true : validarAtivo(input.ativo),
    };
    return this.repo.incluir(input.companyUuid, dados);
  }
}

export class AlterarPlanoUsecase {
  constructor(readonly repo: PlanosRepository) {}
  async execute(input: PlanoInput & { companyUuid: string; uuid: string }): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const uuid = garantirUuid(input.uuid, MSG_PLANO_NAO_ENCONTRADO);
    const atual = await this.repo.buscar(input.companyUuid, uuid);
    if (!atual) throw new ApiError(MSG_PLANO_NAO_ENCONTRADO, 404);
    const dados: PlanoDados = {
      nome: input.nome === undefined ? atual.nome : validarNome(input.nome),
      prioridade: input.prioridade === undefined ? atual.prioridade : validarPrioridade(input.prioridade),
      atrasoAvisoMinutos: input.atrasoAvisoMinutos === undefined ? atual.atrasoAvisoMinutos : validarAtraso(input.atrasoAvisoMinutos),
      valorMensal: input.valorMensal === undefined ? atual.valorMensal : validarValor(input.valorMensal),
      diasGratis: input.diasGratis === undefined ? atual.diasGratis : validarDiasGratis(input.diasGratis),
      ativo: input.ativo === undefined ? atual.ativo : validarAtivo(input.ativo),
    };
    await this.repo.alterar(input.companyUuid, uuid, dados);
  }
}

export class DeletarPlanoUsecase {
  constructor(readonly repo: PlanosRepository) {}
  async execute(input: { companyUuid: string; uuid: string }): Promise<void> {
    exigirEmpresa(input.companyUuid);
    await this.repo.deletar(input.companyUuid, garantirUuid(input.uuid, MSG_PLANO_NAO_ENCONTRADO));
  }
}
