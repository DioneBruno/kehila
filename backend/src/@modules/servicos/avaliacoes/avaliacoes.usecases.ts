import { ApiError } from "src/@modules/shared/apiError";
import { AvaliacoesRepository } from "./avaliacoes.repository";

export const MAX_COMENTARIO = 1000;

export class AvaliarPedidoUsecase {
  constructor(private readonly repository: AvaliacoesRepository) {}

  async execute(companyUuid: string, clienteUuid: string, pedidoUuid: string, body: any) {
    const nota = body?.nota;
    if (typeof nota !== "number" || !Number.isInteger(nota) || nota < 1 || nota > 5) throw new ApiError("Nota deve ser de 1 a 5", 400);
    const comentario = typeof body?.comentario === "string" ? body.comentario.trim() : "";
    if (body?.comentario != null && typeof body.comentario !== "string") throw new ApiError("Comentário inválido", 400);
    if (comentario.length > MAX_COMENTARIO) throw new ApiError(`Comentário deve ter no máximo ${MAX_COMENTARIO} caracteres`, 400);
    const { status } = await this.repository.avaliar(companyUuid, clienteUuid, pedidoUuid, { nota, comentario: comentario || null }, new Date());
    return { status };
  }
}
