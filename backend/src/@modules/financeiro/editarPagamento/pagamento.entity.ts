import { ApiDate } from "src/@modules/shared/apiDate";
import { ApiError } from "src/@modules/shared/apiError";

export type PagamentoProps = {
  uuid: string;
  companyUuid: string;
  formaPagamento: string;
  status: string;
  valor: number;
  valorComDescGateway: number;
  vencimento: string;
  bancoRef?: string | null;
  nossoNumero?: string | null;
  linkBoleto?: string | null;
};

/** Status em aberto no vocabulário interno e no do gateway. Qualquer outro não pode ser editado. */
const STATUS_EDITAVEIS = ["pendente", "vencido", "PENDING", "OVERDUE"];

export class PagamentoEntity {
  constructor(readonly props: PagamentoProps) {}

  uuid(): string {
    return this.props.uuid;
  }
  companyUuid(): string {
    return this.props.companyUuid;
  }
  valor(): number {
    return this.props.valor;
  }
  valorComDescGateway(): number {
    return this.props.valorComDescGateway;
  }
  vencimento(): string {
    return this.props.vencimento;
  }
  status(): string {
    return this.props.status;
  }
  bancoRef(): string | null {
    return this.props.bancoRef ?? null;
  }
  nossoNumero(): string | null {
    return this.props.nossoNumero ?? null;
  }
  linkBoleto(): string | null {
    return this.props.linkBoleto ?? null;
  }

  /** Só boleto já emitido existe no gateway; os demais são alterados apenas no sistema. */
  deveEditarNoGateway(): boolean {
    return this.props.formaPagamento === "boleto" && !!this.props.bancoRef;
  }

  editar(input: { valor: number; vencimento: string }) {
    if (!STATUS_EDITAVEIS.includes(this.props.status)) throw new ApiError("Só é possível editar pagamento em aberto", 400);

    const valor = Math.round(Number(input.valor) * 100) / 100;
    if (!Number.isFinite(valor) || valor <= 0) throw new ApiError("Valor deve ser maior que zero", 400);

    if (!ApiDate.isValid(input.vencimento, ["YYYY-MM-DD"])) throw new ApiError("Data de vencimento inválida", 400);
    if (input.vencimento < ApiDate.now("YYYY-MM-DD")) throw new ApiError("Data de vencimento não pode ser anterior a hoje", 400);

    this.props.valor = valor;
    this.props.vencimento = input.vencimento;
  }

  setDadosGateway(dados: { valorComDescGateway?: number; nossoNumero?: string; linkBoleto?: string; status?: string }) {
    this.props.valorComDescGateway = dados.valorComDescGateway ?? this.props.valorComDescGateway;
    this.props.nossoNumero = dados.nossoNumero ?? this.props.nossoNumero;
    this.props.linkBoleto = dados.linkBoleto ?? this.props.linkBoleto;
    this.props.status = dados.status ?? this.props.status;
  }
}
