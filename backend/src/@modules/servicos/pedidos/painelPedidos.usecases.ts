import { ApiError } from "src/@modules/shared/apiError";
import { PedidoStatus } from "../shared/servicos.tipos";
import { PainelPedidosRepository } from "./painelPedidos.repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS: PedidoStatus[] = ["aberto", "contratado", "finalizado", "avaliado", "cancelado", "nao_realizado", "expirado"];
const DATA_ISO = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

function dataIso(valor: unknown, mensagem: string): string | undefined {
  if (valor === undefined || valor === "") return undefined;
  if (typeof valor !== "string" || !DATA_ISO.test(valor) || Number.isNaN(Date.parse(valor))) throw new ApiError(mensagem, 400);
  return valor;
}

export function paginacao(q: { pagina?: unknown; porPagina?: unknown }) {
  return {
    pagina: Number(q.pagina) > 0 ? Math.floor(Number(q.pagina)) : 1,
    porPagina: Number(q.porPagina) > 0 ? Math.min(Math.floor(Number(q.porPagina)), 100) : 20,
  };
}

export class PainelPedidosUsecase {
  constructor(private readonly repository: PainelPedidosRepository) {}

  async listar(companyUuid: string, q: Record<string, unknown>) {
    if (q.status && !STATUS.includes(q.status as PedidoStatus)) throw new ApiError("Status inválido", 400);
    if (q.categoria && (typeof q.categoria !== "string" || !UUID.test(q.categoria))) throw new ApiError("Categoria inválida", 400);
    if (q.cidadeIbge && (typeof q.cidadeIbge !== "string" || !/^\d{1,7}$/.test(q.cidadeIbge))) throw new ApiError("Cidade inválida", 400);
    const de = dataIso(q.de, "Data inicial inválida");
    const ate = dataIso(q.ate, "Data final inválida");
    const { data, total } = await this.repository.listar(companyUuid, {
      status: (q.status || undefined) as PedidoStatus | undefined,
      categoriaUuid: (q.categoria as string) || undefined,
      cidadeIbge: (q.cidadeIbge as string) || undefined,
      de,
      ate,
      ateDiaInteiro: !!ate && ate.length === 10,
      ...paginacao(q),
    });
    return { data, meta: { total } };
  }

  async obter(companyUuid: string, uuid: string) {
    const pedido = UUID.test(uuid) ? await this.repository.detalhe(companyUuid, uuid) : null;
    if (!pedido) throw new ApiError("Pedido não encontrado", 404);
    return pedido;
  }
}
