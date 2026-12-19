import { ApiError } from "src/@modules/shared/apiError";
import { garantirUuid } from "../shared/garantirUuid";
import { Cidade, cidadePorIbge } from "./cidades";
import { CidadeAtendida, CidadesAtendidasRepository } from "./cidadesAtendidas.repository";
import { Ponto, pontoNosPoligonos, validarPoligonos } from "./perimetro";

export type CidadeAtendidaInput = { cidadeIbge?: unknown; poligonos?: unknown };

function exigirEmpresa(companyUuid: string) {
  if (!companyUuid) throw new ApiError("Empresa não identificada", 401);
}

function dados(input: CidadeAtendidaInput): Omit<CidadeAtendida, "uuid"> {
  const ibge = Number(input.cidadeIbge);
  const cidade = Number.isInteger(ibge) ? cidadePorIbge(ibge) : null;
  if (!cidade) throw new ApiError("Cidade inválida", 400);
  return { ibge: cidade.ibge, nome: cidade.nome, uf: cidade.uf, poligonos: validarPoligonos(input.poligonos ?? []) };
}

export class ListarCidadesAtendidasUsecase {
  constructor(readonly repo: CidadesAtendidasRepository) {}
  async execute(companyUuid: string): Promise<CidadeAtendida[]> {
    exigirEmpresa(companyUuid);
    return this.repo.listar(companyUuid);
  }
}

export class IncluirCidadeAtendidaUsecase {
  constructor(readonly repo: CidadesAtendidasRepository) {}
  async execute(input: CidadeAtendidaInput & { companyUuid: string }): Promise<CidadeAtendida> {
    exigirEmpresa(input.companyUuid);
    return this.repo.incluir(input.companyUuid, dados(input));
  }
}

export class AlterarCidadeAtendidaUsecase {
  constructor(readonly repo: CidadesAtendidasRepository) {}
  async execute(input: CidadeAtendidaInput & { companyUuid: string; uuid: string }): Promise<void> {
    exigirEmpresa(input.companyUuid);
    garantirUuid(input.uuid, "Cidade não encontrada");
    await this.repo.alterar(input.companyUuid, input.uuid, dados(input));
  }
}

export class DeletarCidadeAtendidaUsecase {
  constructor(readonly repo: CidadesAtendidasRepository) {}
  async execute(input: { companyUuid: string; uuid: string }): Promise<void> {
    exigirEmpresa(input.companyUuid);
    garantirUuid(input.uuid, "Cidade não encontrada");
    await this.repo.deletar(input.companyUuid, input.uuid);
  }
}

/** Cidade atendida cujo perímetro contém o ponto (a primeira, em ordem de UF e nome, se mais de uma contiver). */
export class LocalizarCidadeUsecase {
  constructor(readonly repo: Pick<CidadesAtendidasRepository, "listar">) {}
  async execute(companyUuid: string, ponto: Ponto): Promise<Cidade | null> {
    const cidades = await this.repo.listar(companyUuid);
    const achada = cidades.find((c) => pontoNosPoligonos(ponto, c.poligonos));
    return achada ? { ibge: achada.ibge, nome: achada.nome, uf: achada.uf } : null;
  }
}
