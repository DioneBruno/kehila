/**
 * Altera os dados do pagador de uma cobrança.
 * Não altera boletos já emitidos nem o cadastro do cliente no gateway.
 */
import { ApiError } from "src/@modules/shared/apiError";
import { ApiValidate } from "src/@modules/shared/apiValidate";
import { EditarPagadorRepository } from "./editarPagadorRepository";

export type EditarPagadorInput = {
  companyUuid: string;
  cobrancaUuid: string;
  nome: string;
  documento: string;
  email?: string;
  telefone?: string;
};

export class EditarPagadorUsecase {
  constructor(readonly repo: EditarPagadorRepository) {}

  async execute(input: EditarPagadorInput) {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const nome = input.nome?.trim();
    const documento = (input.documento ?? "").replace(/\D/g, "");
    const email = input.email?.trim() || null;
    const telefone = (input.telefone ?? "").replace(/\D/g, "") || null;

    if (!nome) throw new ApiError("Nome do pagador deve ser informado", 400);
    if (!ApiValidate.validateCpfCnpj(documento)) throw new ApiError("CPF/CNPJ inválido", 400);
    if (email && !ApiValidate.validateEmail(email)) throw new ApiError("E-mail inválido", 400);

    const alterou = await this.repo.salvarPagador(input.companyUuid, input.cobrancaUuid, { nome, documento, email, telefone });
    if (!alterou) throw new ApiError("Cobrança não encontrada", 404);
  }
}
