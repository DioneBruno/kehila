import { ApiError } from "src/@modules/shared/apiError";
import { paginacao } from "../pedidos/painelPedidos.usecases";
import { AvaliacoesRepository, MinhasAvaliacoesRepository, PainelAvaliacoesRepository } from "./avaliacoes.repository";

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class PainelAvaliacoesUsecase {
  constructor(private readonly repository: PainelAvaliacoesRepository) {}

  async listar(companyUuid: string, q: { prestador?: unknown; pagina?: unknown; porPagina?: unknown }) {
    if (q.prestador && (typeof q.prestador !== "string" || !UUID.test(q.prestador))) throw new ApiError("Prestador inválido", 400);
    const { data, total } = await this.repository.listar(companyUuid, { prestadorUuid: (q.prestador as string) || undefined, ...paginacao(q) });
    return { data, meta: { total } };
  }

  async ocultarComentario(companyUuid: string, uuid: string) {
    await this.definir(companyUuid, uuid, true);
  }

  async exibirComentario(companyUuid: string, uuid: string) {
    await this.definir(companyUuid, uuid, false);
  }

  private async definir(companyUuid: string, uuid: string, oculto: boolean) {
    const existe = UUID.test(uuid) && (await this.repository.definirComentarioOculto(companyUuid, uuid, oculto));
    if (!existe) throw new ApiError("Avaliação não encontrada", 404);
  }
}

export class MinhasAvaliacoesUsecase {
  constructor(private readonly repository: MinhasAvaliacoesRepository) {}

  async execute(companyUuid: string, pessoaUuid: string, q: { pagina?: unknown; porPagina?: unknown }) {
    const r = await this.repository.doPrestador(companyUuid, pessoaUuid, paginacao(q));
    if (!r) throw new ApiError("Você ainda não é prestador", 403);
    const { data, total, notaMedia } = r;
    return { data, meta: { total, notaMedia } };
  }
}
