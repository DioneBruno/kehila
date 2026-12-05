import { ApiError } from "src/@modules/shared/apiError";
import { validarData } from "../contratos/contrato.entity";
import { MSG_COMPETENCIA_INVALIDA, validarDinheiro } from "../contas/conta.entity";
import { AluguelSituacao, DescontoPontualidadeTipo, FORMAS_PAGAMENTO, FormaPagamento, VencimentoCompetencia } from "../shared/imoveis.tipos";

export {
  MSG_COMPETENCIA_INVALIDA,
  MSG_PAGO_EM_FUTURO,
  MSG_PAGO_EM_INVALIDO,
  MSG_VALOR_INVALIDO,
  MSG_VENCIMENTO_INVALIDO,
} from "../contas/conta.entity";

export const MSG_ALUGUEL_NAO_ENCONTRADO = "Lançamento não encontrado";
export const MSG_MES_VENCIMENTO_INVALIDO = "Mês de vencimento inválido";
export const MSG_VENCIMENTO_MUITO_A_FRENTE = "Só é possível gerar aluguéis que vencem até o mês seguinte";
export const MSG_COMPETENCIA_FORA_CONTRATO = "Competência fora do período do contrato";
export const MSG_FORMA_PAGAMENTO_INVALIDA = "Forma de pagamento inválida";
export const MSG_LOCAL_PAGAMENTO_LONGO = "Local do pagamento deve ter no máximo 100 caracteres";
export const MSG_COMPONENTE_INVALIDO = "Multa, juros e desconto devem ser valores maiores ou iguais a zero";
export const MSG_VALOR_PAGO_NEGATIVO = "O desconto não pode ser maior que o valor a pagar";
export const MSG_ALUGUEL_JA_PAGO = "Lançamento já está pago";
export const MSG_ALUGUEL_NAO_PAGO = "Lançamento não está pago";
export const MSG_ALUGUEL_PAGO_SEM_ALTERAR = "Lançamento pago: desfaça a baixa antes";
export const MSG_ALUGUEL_COM_FINANCEIRO = "Este aluguel já tem financeiro gerado";
export const MSG_ALUGUEL_SEM_FINANCEIRO = "Este aluguel não tem financeiro gerado";
export const MSG_ALUGUEL_VENCIDO_FINANCEIRO = "Aluguel vencido: altere o vencimento antes de gerar o financeiro";
export const MSG_CANCELE_FINANCEIRO = "Cancele o financeiro do aluguel antes";
export const MSG_BAIXA_PELO_FINANCEIRO = "Baixa feita pelo financeiro: desfaça o pagamento no financeiro";
export const MSG_BOLETO_JA_PAGO = "O boleto deste aluguel já foi pago: verifique o pagamento no financeiro";
/** competencias em 'YYYY-MM-DD'. */
export const msgAlugueisComFinanceiro = (competencias: string[]) =>
  `Cancele o financeiro dos aluguéis de ${competencias.map((c) => `${c.slice(5, 7)}/${c.slice(0, 4)}`).join(", ")} antes`;
export const MSG_PERCENTUAL_INVALIDO = "O percentual deve estar entre -20 e 100";
export const MSG_DATA_REAJUSTE_INVALIDA = "Data do reajuste inválida";
export const MSG_REAJUSTE_FUTURO = "A data do reajuste não pode passar do mês atual";
export const MSG_VALOR_REAJUSTADO_INVALIDO = "O valor reajustado deve ser maior que zero";

export const msgReajusteAntesDeUmAno = (mes: string) => `Reajuste só é permitido a partir de ${mes.slice(5, 7)}/${mes.slice(0, 4)}`;

const pad = (n: number) => String(n).padStart(2, "0");
const arredondar = (n: number) => Math.round(n * 100) / 100;

/** `YYYY-MM` ou `YYYY-MM-DD` válidos → `YYYY-MM-01`; qualquer outra coisa → ApiError(mensagem). */
export function normalizarMes(valor: unknown, mensagem: string): string {
  if (typeof valor !== "string") throw new ApiError(mensagem);
  const m = /^(\d{4})-(\d{2})$/.exec(valor);
  if (m) {
    if (Number(m[2]) < 1 || Number(m[2]) > 12) throw new ApiError(mensagem);
    return `${m[1]}-${m[2]}-01`;
  }
  return `${validarData(valor, mensagem).slice(0, 7)}-01`;
}

/** Soma `n` meses (pode ser negativo) a um mês `YYYY-MM-01`. */
export function somarMeses(mes: string, n: number): string {
  const total = Number(mes.slice(0, 4)) * 12 + (Number(mes.slice(5, 7)) - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}-01`;
}

/**
 * Competências do contrato de `inicio` a `fim` (datas 'YYYY-MM-DD'): uma por período mensal que começa até o fim.
 * O período de cada competência começa no dia do início (último dia do mês se ele não tiver esse dia).
 * Ex.: 15/03/2026 a 14/03/2027 -> 2026-03 ... 2027-02 (12 competências).
 */
export function competenciasDoContrato(inicio: string, fim: string): string[] {
  const dia = Number(inicio.slice(8, 10));
  const lista: string[] = [];
  for (let c = `${inicio.slice(0, 7)}-01`; ; c = somarMeses(c, 1)) {
    const ultimoDia = new Date(Date.UTC(Number(c.slice(0, 4)), Number(c.slice(5, 7)), 0)).getUTCDate();
    const inicioPeriodo = `${c.slice(0, 8)}${pad(Math.min(dia, ultimoDia))}`;
    if (inicioPeriodo > fim) return lista;
    lista.push(c);
  }
}

/** Dia de vencimento no mês da competência (`mesmo_mes`) ou no seguinte; mês sem o dia usa o último dia. */
export function vencimentoDaCompetencia(competencia: string, diaVencimento: number, modo: VencimentoCompetencia): string {
  const mes = somarMeses(competencia, modo === "mes_seguinte" ? 1 : 0);
  const ano = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7));
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return `${mes.slice(0, 8)}${pad(Math.min(diaVencimento, ultimo))}`;
}

/** Competência cujo vencimento cai em `mesVencimento`. */
export function competenciaDoMesVencimento(mesVencimento: string, modo: VencimentoCompetencia): string {
  return modo === "mes_seguinte" ? somarMeses(mesVencimento, -1) : mesVencimento;
}

export type RegrasBaixa = {
  valor: number;
  vencimento: string;
  multaAtrasoPct: number;
  jurosMesPct: number;
  descontoPontualidadePct: number | null;
  /** Ausente = 'percentual' (lançamentos antigos). */
  descontoPontualidadeTipo?: DescontoPontualidadeTipo | null;
  descontoPontualidadeValor?: number | null;
};

export type CalculoBaixa = { diasAtraso: number; multaValor: number; jurosValor: number; descontoValor: number; valorPago: number };

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000);

/** Multa, juros (simples, pro rata dia) e desconto de pontualidade sugeridos para pagar em `pagoEm`. */
export function calcularBaixa(r: RegrasBaixa, pagoEm: string): CalculoBaixa {
  const diasAtraso = Math.max(0, diasEntre(r.vencimento, pagoEm));
  let multaValor = 0;
  let jurosValor = 0;
  let descontoValor = 0;
  if (diasAtraso > 0) {
    multaValor = arredondar((r.valor * r.multaAtrasoPct) / 100);
    jurosValor = arredondar(((r.valor * r.jurosMesPct) / 100 / 30) * diasAtraso);
  } else {
    descontoValor =
      r.descontoPontualidadeTipo === "valor"
        ? Math.min(r.valor, r.descontoPontualidadeValor ?? 0) // valor fixo, nunca maior que o aluguel
        : arredondar((r.valor * (r.descontoPontualidadePct ?? 0)) / 100);
  }
  return { diasAtraso, multaValor, jurosValor, descontoValor, valorPago: arredondar(r.valor + multaValor + jurosValor - descontoValor) };
}

/**
 * Componentes de um pagamento recebido pelo financeiro com `valorPago` (o gateway só informa o total).
 * Diferença negativa vira desconto; positiva vira multa até a sugerida para `pagoEm` e o resto, juros.
 */
export function componentesPorValorPago(r: RegrasBaixa, pagoEm: string, valorPago: number): CalculoBaixa {
  const { diasAtraso, multaValor: multaSugerida } = calcularBaixa(r, pagoEm);
  const diferenca = arredondar(valorPago - r.valor);
  if (diferenca <= 0) return { diasAtraso, multaValor: 0, jurosValor: 0, descontoValor: -diferenca || 0, valorPago };
  const multaValor = Math.min(multaSugerida, diferenca);
  return { diasAtraso, multaValor, jurosValor: arredondar(diferenca - multaValor), descontoValor: 0, valorPago };
}

/** Componentes informados substituem os sugeridos (ausente/null = sugerido); recalcula `valorPago`. */
export function validarComponentesBaixa(
  input: { multaValor?: unknown; jurosValor?: unknown; descontoValor?: unknown },
  sugerido: CalculoBaixa,
  valor: number,
): CalculoBaixa {
  const ler = (v: unknown, padrao: number) => (v === undefined || v === null ? padrao : validarDinheiro(v, MSG_COMPONENTE_INVALIDO, true));
  const multaValor = ler(input.multaValor, sugerido.multaValor);
  const jurosValor = ler(input.jurosValor, sugerido.jurosValor);
  const descontoValor = ler(input.descontoValor, sugerido.descontoValor);
  const valorPago = arredondar(valor + multaValor + jurosValor - descontoValor);
  if (valorPago < 0) throw new ApiError(MSG_VALOR_PAGO_NEGATIVO);
  return { diasAtraso: sugerido.diasAtraso, multaValor, jurosValor, descontoValor, valorPago };
}

export function situacaoAluguel(a: { pagoEm: string | null; vencimento: string }, hoje: string): AluguelSituacao {
  if (a.pagoEm) return "pago";
  return a.vencimento < hoje ? "atrasado" : "a_vencer";
}

/** Percentual de -20 a 100 (number ou string numérica com ponto), até 4 casas. */
export function validarPercentual(valor: unknown): number {
  if (typeof valor === "string" ? !/^-?\d+(\.\d+)?$/.test(valor.trim()) : typeof valor !== "number") throw new ApiError(MSG_PERCENTUAL_INVALIDO);
  const numero = Number(valor);
  if (!Number.isFinite(numero)) throw new ApiError(MSG_PERCENTUAL_INVALIDO);
  const p = Math.round(numero * 10000) / 10000;
  if (p < -20 || p > 100) throw new ApiError(MSG_PERCENTUAL_INVALIDO);
  return p;
}

/**
 * Valor × (1 + percentual/100) em aritmética inteira (centavos × percentual com 4 casas), arredondando
 * meio centavo para longe do zero: mesma semântica do `ROUND(numeric, 2)` do Postgres usado nos lançamentos.
 */
export function aplicarPercentual(valor: number, percentual: number): number {
  const centavos = Math.round(valor * 100);
  const escala = 1_000_000 + Math.round(percentual * 10000);
  const produto = Math.abs(centavos * escala);
  const arredondado = Math.floor((produto + 500_000) / 1_000_000);
  return (centavos < 0 ? -arredondado : arredondado) / 100;
}

/** Primeiro mês (`YYYY-MM-01`) em que um novo reajuste é permitido: mês da data base + 12. */
export function mesMinimoReajuste(ultimoReajuste: string | null, inicio: string): string {
  const base = ultimoReajuste ?? inicio;
  return somarMeses(`${base.slice(0, 7)}-01`, 12);
}

/** Forma de pagamento da baixa: opcional (null/vazio = não informada). */
export function validarFormaPagamento(valor: unknown): FormaPagamento | null {
  if (valor === undefined || valor === null || valor === "") return null;
  if (!FORMAS_PAGAMENTO.includes(valor as FormaPagamento)) throw new ApiError(MSG_FORMA_PAGAMENTO_INVALIDA);
  return valor as FormaPagamento;
}

/** Local do pagamento (nome do banco ou "Em espécie"): texto livre opcional, até 100 caracteres. */
export function validarLocalPagamento(valor: unknown): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") throw new ApiError(MSG_LOCAL_PAGAMENTO_LONGO);
  const texto = valor.trim().replace(/\s+/g, " ");
  if (texto.length > 100) throw new ApiError(MSG_LOCAL_PAGAMENTO_LONGO);
  return texto || null;
}
