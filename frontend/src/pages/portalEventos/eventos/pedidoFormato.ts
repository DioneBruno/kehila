import { ApiDate } from "src/shared/apiDate.service";

/** Rótulos e formatação usados nas telas de pedidos do painel do organizador. */
export const STATUS_PEDIDO: Record<string, { label: string; cor: string }> = {
  pendente: { label: "Pendente", cor: "orange-8" },
  pagamento_gerado: { label: "Cobrança gerada", cor: "primary" },
  pago: { label: "Pago", cor: "positive" },
  cancelado: { label: "Cancelado", cor: "negative" },
};

export function statusPedido(status: string) {
  return STATUS_PEDIDO[status] ?? { label: status, cor: "grey" };
}

// Parcelas misturam o vocabulário interno com o do Asaas.
const STATUS_PAGAMENTO: Record<string, { label: string; cor: string }> = {
  pendente: { label: "Pendente", cor: "orange-8" },
  PENDING: { label: "Pendente", cor: "orange-8" },
  OVERDUE: { label: "Vencido", cor: "negative" },
  vencido: { label: "Vencido", cor: "negative" },
  pago: { label: "Pago", cor: "positive" },
  CONFIRMED: { label: "Pago", cor: "positive" },
  RECEIVED: { label: "Pago", cor: "positive" },
  cancelado: { label: "Cancelado", cor: "grey-6" },
};

export function statusPagamento(status: string) {
  return STATUS_PAGAMENTO[status] ?? { label: status, cor: "grey" };
}

export function pagamentoPago(status: string) {
  return ["pago", "CONFIRMED", "RECEIVED"].includes(status);
}

export function formatarData(valor: string | null, formato = "DD/MM/YYYY HH:mm") {
  return ApiDate.format(valor, formato) ?? "-";
}

export function formatarMoeda(valor: number | string | null) {
  return Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatarDocumento(documento: string | null) {
  if (!documento) return "não informado";
  return documento
    .replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4")
    .replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}
