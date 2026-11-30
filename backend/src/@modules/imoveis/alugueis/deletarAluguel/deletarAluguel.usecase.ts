import { ApiError } from "src/@modules/shared/apiError";
import { garantirUuid } from "../../shared/garantirUuid";
import { MSG_ALUGUEL_NAO_ENCONTRADO } from "../aluguel.entity";
import { DeletarAluguelRepository } from "./deletarAluguelRepository";

export type DeletarAluguelInput = { companyUuid: string; uuid: string };

export class DeletarAluguelUsecase {
  constructor(readonly repo: DeletarAluguelRepository) {}

  async execute(input: DeletarAluguelInput): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const uuid = garantirUuid(input.uuid, MSG_ALUGUEL_NAO_ENCONTRADO);
    await this.repo.deletar(input.companyUuid, uuid);
  }
}
