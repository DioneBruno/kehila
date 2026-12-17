import { ApiError } from "src/@modules/shared/apiError";
import { paginacao } from "../pedidos/painelPedidos.usecases";
import { OcorrenciasRepository, PainelOcorrenciasRepository } from "./ocorrencias.repository";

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

export const MAX_OBSERVACAO = 2000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class PainelOcorrenciasUsecase {
  constructor(private readonly repository: PainelOcorrenciasRepository) {}

  async listar(companyUuid: string, q: { status?: unknown; pagina?: unknown; porPagina?: unknown }) {
    if (q.status && q.status !== "aberta" && q.status !== "resolvida") throw new ApiError("Status inválido", 400);
    const { data, total } = await this.repository.listar(companyUuid, { status: (q.status || undefined) as "aberta" | "resolvida" | undefined, ...paginacao(q) });
    return { data, meta: { total } };
  }

  async obter(companyUuid: string, uuid: string) {
    const ocorrencia = UUID.test(uuid) ? await this.repository.detalhe(companyUuid, uuid) : null;
    if (!ocorrencia) throw new ApiError("Ocorrência não encontrada", 404);
    return ocorrencia;
  }

  async resolver(companyUuid: string, uuid: string, usuarioUuid: string | null, body: any) {
    if (typeof body?.observacao !== "string") throw new ApiError("Informe a observação (até 2000 caracteres)", 400);
    const observacao = body.observacao.trim();
    if (!observacao || observacao.length > MAX_OBSERVACAO) throw new ApiError("Informe a observação (até 2000 caracteres)", 400);
    const resolvida = UUID.test(uuid) ? await this.repository.resolver(companyUuid, uuid, usuarioUuid, observacao) : null;
    if (resolvida === null) throw new ApiError("Ocorrência não encontrada", 404);
    if (!resolvida) throw new ApiError("Ocorrência já resolvida", 409);
  }
}
