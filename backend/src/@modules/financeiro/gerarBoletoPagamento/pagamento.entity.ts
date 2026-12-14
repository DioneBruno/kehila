import { ApiError } from "src/@modules/shared/apiError";

/** Regras de uma origem (hoje só aluguel) levadas ao boleto: desconto até o vencimento, multa e juros depois. */
export type EncargosBoleto = {
  descontoTipo: "percentual" | "valor";
  desconto: number | null;
  multaPct: number;
  jurosMesPct: number;
  descricao: string;
};

export type PagamentoProps = {
  uuid: string;
  companyUuid: string;
  pagadorNome: string;
  pagadorDocumento: string;
  pagadorEmail: string;
  pagadorTelefone: string;
  vencimento: string;
  valor: number;
  valorComDescGateway: number;
  status: string;
  bancoRef?: string | null;
  nossoNumero?: string | null;
  linkBoleto?: string | null;
  /** Pix copia e cola do boleto (boleto híbrido). */
  pix?: string | null;
  bancoNumero?: string | null;
  encargos?: EncargosBoleto | null;
};

/** Status em aberto no vocabulário interno e no do gateway. */
const STATUS_EM_ABERTO = ["pendente", "vencido", "PENDING", "OVERDUE"];

export class PagamentoEntity {
  constructor(readonly props: PagamentoProps) {}

  uuid(): string {
    return this.props.uuid;
  }
  companyUuid(): string {
    return this.props.companyUuid;
  }
  pagadorNome(): string {
    return this.props.pagadorNome;
  }
  pagadorDocumento(): string {
    return this.props.pagadorDocumento;
  }
  pagadorEmail(): string {
    return this.props.pagadorEmail;
  }
  pagadorTelefone(): string {
    return this.props.pagadorTelefone;
  }
  vencimento(): string {
    return this.props.vencimento;
  }
  setVencimento(vencimento: string) {
    this.props.vencimento = vencimento;
  }
  valor(): number {
    return this.props.valor;
  }
  valorComDescGateway(): number {
    return this.props.valorComDescGateway;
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

  pix(): string | null {
    return this.props.pix ?? null;
  }

  bancoNumero(): string | null {
    return this.props.bancoNumero ?? null;
  }

  encargos(): EncargosBoleto | null {
    return this.props.encargos ?? null;
  }

  validarEmAberto() {
    if (!STATUS_EM_ABERTO.includes(this.props.status)) throw new ApiError("Só é possível gerar boleto de pagamento em aberto", 400);
  }

  /** O boleto foi cancelado no gateway: a parcela fica sem boleto até um novo ser gerado. */
  removerBoleto() {
    this.props.bancoRef = null;
    this.props.nossoNumero = null;
    this.props.linkBoleto = null;
    this.props.pix = null;
  }

  setDadosBanco(input: {
    bancoRef: string;
    nossoNumero?: string;
    linkBoleto: string;
    pix?: string | null;
    valor: number;
    valorComDescGateway: number;
    status: string;
  }) {
    this.props.bancoRef = input.bancoRef;
    this.props.nossoNumero = input.nossoNumero;
    this.props.linkBoleto = input.linkBoleto;
    // O Pix do boleto anterior deixa de valer junto com ele.
    this.props.pix = input.pix ?? null;
    this.props.valor = input.valor;
    this.props.valorComDescGateway = input.valorComDescGateway;
    this.props.status = input.status;
  }
}
