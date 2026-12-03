/**
 * Painel do organizador: corrige valores, status e data de pagamento do pedido.
 * Não altera cobranças, parcelas nem boletos no gateway.
 */
import { ApiError } from "src/@modules/shared/apiError";
import { EditarPedidoRepository } from "./editarPedidoRepository";

export type EditarPedidoInput = {
  companyUuid: string;
  eventoUuid: string;
  pedidoUuid: string;
  valorBruto: number;
  valorDesconto: number;
  valorLiquido: number;
  status: string;
  /** "YYYY-MM-DD HH:mm" (ou com "T"); vazio limpa a data. */
  pagoEm: string | null;
};

export const STATUS_PEDIDO = ["pendente", "pagamento_gerado", "pago", "cancelado"];

const VALOR_MAXIMO = 99999999.99;

function lerValor(valor: unknown, nome: string): number {
  const numero = valor === null || valor === undefined || valor === "" ? NaN : Math.round(Number(valor) * 100) / 100;
  if (!Number.isFinite(numero) || numero < 0) throw new ApiError(`${nome} deve ser um valor maior ou igual a zero`, 400);
  if (numero > VALOR_MAXIMO) throw new ApiError(`${nome} acima do permitido`, 400);
  return numero;
}

function lerData(valor: string | null | undefined): string | null {
  const texto = String(valor ?? "")
    .trim()
    .replace("T", " ");
  if (!texto) return null;
  const partes = texto.match(/^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2})(?::\d{2})?)?$/);
  if (!partes) throw new ApiError("Data de pagamento inválida", 400);
  const [, ano, mes, dia, hora = "00", minuto = "00"] = partes;
  const data = new Date(Date.UTC(+ano, +mes - 1, +dia, +hora, +minuto));
  const valida = data.getUTCFullYear() === +ano && data.getUTCMonth() === +mes - 1 && data.getUTCDate() === +dia && +hora < 24 && +minuto < 60;
  if (!valida) throw new ApiError("Data de pagamento inválida", 400);
  return `${ano}-${mes}-${dia} ${hora}:${minuto}`;
}

export class EditarPedidoUsecase {
  constructor(readonly repo: EditarPedidoRepository) {}

  async execute(input: EditarPedidoInput): Promise<void> {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const valorBruto = lerValor(input.valorBruto, "Valor bruto");
    const valorDesconto = lerValor(input.valorDesconto, "Valor do desconto");
    const valorLiquido = lerValor(input.valorLiquido, "Valor líquido");
    if (valorDesconto > valorBruto) throw new ApiError("Desconto não pode ser maior que o valor bruto", 400);
    if (!STATUS_PEDIDO.includes(input.status)) throw new ApiError("Status do pedido inválido", 400);
    const pagoEm = lerData(input.pagoEm);

    const alterou = await this.repo.salvar({
      companyUuid: input.companyUuid,
      eventoUuid: input.eventoUuid,
      pedidoUuid: input.pedidoUuid,
      valorBruto,
      valorDesconto,
      valorLiquido,
      status: input.status,
      pagoEm,
    });
    if (!alterou) throw new ApiError("Pedido não encontrado", 404);
  }
}
