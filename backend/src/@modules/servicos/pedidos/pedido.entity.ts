import { ApiError } from "src/@modules/shared/apiError";
import { PedidoStatus } from "../shared/servicos.tipos";

export type AcaoPedido = "contratar" | "cancelar" | "finalizar" | "avaliar" | "nao_realizado" | "expirar";

export const DIAS_PARA_NAO_REALIZADO = 7;
const DIA_MS = 24 * 60 * 60 * 1000;

/** Estados do §4: aberto → contratado → finalizado → avaliado; aberto → cancelado/expirado; contratado → nao_realizado. */
const TRANSICOES: Record<PedidoStatus, Partial<Record<AcaoPedido, PedidoStatus>>> = {
  aberto: { contratar: "contratado", cancelar: "cancelado", expirar: "expirado" },
  contratado: { finalizar: "finalizado", nao_realizado: "nao_realizado" },
  finalizado: { avaliar: "avaliado" },
  avaliado: {},
  cancelado: {},
  nao_realizado: {},
  expirado: {},
};

export class PedidoEntity {
  constructor(
    readonly status: PedidoStatus,
    readonly contratadoEm: Date | null,
  ) {}

  transicionar(acao: AcaoPedido, agora: Date): PedidoStatus {
    const destino = TRANSICOES[this.status]?.[acao];
    if (!destino) {
      if (acao === "contratar" || acao === "cancelar") throw new ApiError("Pedido não está mais aberto", 409);
      throw new ApiError(`Ação não permitida para pedido ${this.status}`, 409);
    }
    if (acao === "nao_realizado") {
      const liberaEm = this.contratadoEm ? this.contratadoEm.getTime() + DIAS_PARA_NAO_REALIZADO * DIA_MS : Infinity;
      if (agora.getTime() < liberaEm) throw new ApiError("Só é possível informar após 7 dias da contratação", 409);
    }
    return destino;
  }
}
