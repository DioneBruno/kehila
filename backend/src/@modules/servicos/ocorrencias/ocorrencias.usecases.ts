import { ApiError } from "src/@modules/shared/apiError";
import { OcorrenciasRepository } from "./ocorrencias.repository";

export const MAX_RELATO = 2000;

export class RegistrarNaoRealizadoUsecase {
  constructor(private readonly repository: OcorrenciasRepository) {}

  async execute(companyUuid: string, clienteUuid: string, pedidoUuid: string, body: any) {
    if (body?.relato != null && typeof body.relato !== "string") throw new ApiError("Relato inválido", 400);
    const relato = (body?.relato ?? "").trim();
    if (relato.length > MAX_RELATO) throw new ApiError(`Relato deve ter no máximo ${MAX_RELATO} caracteres`, 400);
    return this.repository.registrarNaoRealizado(companyUuid, clienteUuid, pedidoUuid, relato || null, new Date());
  }
}
