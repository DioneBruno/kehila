import type { PedidoStatus } from "./pedido.http";

export const STATUS_PEDIDO: Record<PedidoStatus, { texto: string; cor: string }> = {
  aberto: { texto: "Aberto", cor: "primary" },
  contratado: { texto: "Contratado", cor: "positive" },
  finalizado: { texto: "Finalizado", cor: "teal" },
  avaliado: { texto: "Avaliado", cor: "grey-7" },
  nao_realizado: { texto: "Não realizado", cor: "negative" },
  cancelado: { texto: "Cancelado", cor: "grey-7" },
  expirado: { texto: "Expirado", cor: "grey-7" },
};

export function statusPedido(status: string) {
  return STATUS_PEDIDO[status as PedidoStatus] ?? { texto: status, cor: "grey-7" };
}

const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

/** Só mostra "não foi realizado" depois de 7 dias da contratação; o backend ainda decide (409). */
export function podeInformarNaoRealizado(status: string, contratadoEm: string | null): boolean {
  return status === "contratado" && !!contratadoEm && Date.now() >= new Date(contratadoEm).getTime() + SETE_DIAS_MS;
}
