import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { textoOpcional } from "../pessoas/pessoa.entity";
import { garantirUuid } from "../shared/garantirUuid";
import {
  DESCONTO_PONTUALIDADE_TIPOS,
  DescontoPontualidadeTipo,
  GARANTIA_TIPOS,
  GarantiaTipo,
  INDICES_REAJUSTE,
  IndiceReajuste,
  MULTA_RESCISORIA_TIPOS,
  MultaRescisoriaTipo,
  VENCIMENTOS_COMPETENCIA,
  VencimentoCompetencia,
} from "../shared/imoveis.tipos";

export const MSG_IMOVEL_NAO_ENCONTRADO = "Imóvel não encontrado";
export const MSG_INQUILINO_NAO_ENCONTRADO = "Inquilino não encontrado";
export const MSG_FIADOR_NAO_ENCONTRADO = "Fiador não encontrado";
export const MSG_CONTRATO_NAO_ENCONTRADO = "Contrato não encontrado";
export const MSG_CONTRATO_NAO_VIGENTE = "Contrato não está vigente";
export const MSG_IMOVEL_NAO_LIVRE = "Imóvel não está livre para locação";
export const MSG_INQUILINO_PROPRIETARIO = "Inquilino não pode ser o proprietário do imóvel";
export const MSG_INFORME_FIADOR = "Informe o fiador";
export const MSG_FIADOR_INQUILINO = "Fiador não pode ser o inquilino";
export const MSG_VENCIMENTO_COMPETENCIA_INVALIDO = "Vencimento da competência inválido";
export const MSG_FIM_ANTES_INICIO = "A data de fim deve ser posterior ao início";
export const MSG_MULTA_RESCISORIA_TIPO_INVALIDO = "Tipo de multa rescisória inválido";
export const MSG_INFORME_MULTA_RESCISORIA_MESES = "Informe a quantidade de meses da multa rescisória";
export const MSG_INFORME_MULTA_RESCISORIA_PCT = "Informe o percentual da multa rescisória";
export const MSG_MULTA_RESCISORIA_PCT_INVALIDO = "Percentual da multa rescisória deve ser maior que 0 e no máximo 100";

/** Nome do índice único parcial que garante um contrato vigente por imóvel (rede de segurança do lock). */
export const UQ_CONTRATO_VIGENTE = "UQ_imovel_contratos_imovel_vigente";

const DATA_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Valida 'YYYY-MM-DD' (data real do calendário) e devolve a própria string; comparável lexicograficamente. */
export function validarData(valor: unknown, mensagem: string): string {
  if (typeof valor !== "string") throw new ApiError(mensagem);
  const m = DATA_REGEX.exec(valor);
  if (!m) throw new ApiError(mensagem);
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) throw new ApiError(mensagem);
  return valor;
}

export function validarFimPosteriorInicio(inicio: string, fim: string): void {
  if (!(fim > inicio)) throw new ApiError(MSG_FIM_ANTES_INICIO);
}

/** Número >= 0 abaixo de `limite`, arredondado em `casas` casas decimais. */
function validarNumero(valor: unknown, mensagem: string, limite: number, casas: number): number {
  if (valor === null || valor === undefined || valor === "" || typeof valor === "boolean") throw new ApiError(mensagem);
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero < 0 || numero >= limite) throw new ApiError(mensagem);
  const fator = 10 ** casas;
  return Math.round(numero * fator) / fator;
}

function numeroOpcional(valor: unknown, mensagem: string, limite: number, casas: number): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  return validarNumero(valor, mensagem, limite, casas);
}

export const validarValorAluguel = (valor: unknown) => validarNumero(valor, "Valor do aluguel inválido", 1e10, 2);
export const validarGarantiaValor = (valor: unknown) => numeroOpcional(valor, "Valor da garantia inválido", 1e10, 2);
export const validarMultaAtraso = (valor: unknown) => validarNumero(valor, "Multa por atraso inválida", 1000, 2);
export const validarJurosMes = (valor: unknown) => validarNumero(valor, "Juros ao mês inválidos", 1000, 2);
export const MSG_DESCONTO_PONTUALIDADE_INVALIDO = "Desconto de pontualidade deve ser de 0 a 100%";
/** Percentual de 0 a 100 (100 = aluguel de graça se pago em dia); vazio = sem desconto. */
export function validarDescontoPontualidade(valor: unknown): number | null {
  const pct = numeroOpcional(valor, MSG_DESCONTO_PONTUALIDADE_INVALIDO, 1000, 2);
  if (pct !== null && pct > 100) throw new ApiError(MSG_DESCONTO_PONTUALIDADE_INVALIDO);
  return pct;
}
export const MSG_DESCONTO_PONTUALIDADE_TIPO_INVALIDO = "Tipo de desconto de pontualidade inválido";
export const MSG_DESCONTO_PONTUALIDADE_VALOR_INVALIDO = "Valor do desconto de pontualidade inválido";
export const MSG_DESCONTO_PONTUALIDADE_MAIOR_ALUGUEL = "Desconto de pontualidade não pode ser maior que o valor do aluguel";

export type DescontoPontualidade = { tipo: DescontoPontualidadeTipo; pct: number | null; valor: number | null };

/**
 * Normaliza tipo + valor do desconto de pontualidade: só o campo do tipo escolhido fica preenchido (o outro vira null).
 * Sem tipo informado, infere 'valor' quando vier valor e 'percentual' nos demais casos (clientes antigos).
 * O valor fixo não pode passar do valor do aluguel.
 */
export function resolverDescontoPontualidade(tipo: unknown, pct: unknown, valor: unknown, valorAluguel: number): DescontoPontualidade {
  let tipoFinal: DescontoPontualidadeTipo;
  if (!vazio(tipo)) {
    if (!DESCONTO_PONTUALIDADE_TIPOS.includes(tipo as DescontoPontualidadeTipo)) throw new ApiError(MSG_DESCONTO_PONTUALIDADE_TIPO_INVALIDO);
    tipoFinal = tipo as DescontoPontualidadeTipo;
  } else tipoFinal = !vazio(valor) && vazio(pct) ? "valor" : "percentual";

  if (tipoFinal === "valor") {
    const v = numeroOpcional(valor, MSG_DESCONTO_PONTUALIDADE_VALOR_INVALIDO, 1e10, 2);
    if (v !== null && v > valorAluguel) throw new ApiError(MSG_DESCONTO_PONTUALIDADE_MAIOR_ALUGUEL);
    return { tipo: "valor", pct: null, valor: v };
  }
  return { tipo: "percentual", pct: validarDescontoPontualidade(pct), valor: null };
}

export const validarMultaRescisoria = (valor: unknown) => numeroOpcional(valor, "Multa rescisória inválida", 1000, 1);

export type MultaRescisoria = { tipo: MultaRescisoriaTipo | null; meses: number | null; pct: number | null };

const vazio = (v: unknown) => v === null || v === undefined || v === "";

/**
 * Normaliza tipo + valor da multa rescisória: só o valor do tipo escolhido fica preenchido (o outro vira null).
 * Sem tipo informado, infere 'meses' quando vierem meses (clientes antigos) e 'percentual' quando vier percentual.
 */
export function resolverMultaRescisoria(tipo: unknown, meses: unknown, pct: unknown): MultaRescisoria {
  let tipoFinal: MultaRescisoriaTipo | null;
  if (!vazio(tipo)) {
    if (!MULTA_RESCISORIA_TIPOS.includes(tipo as MultaRescisoriaTipo)) throw new ApiError(MSG_MULTA_RESCISORIA_TIPO_INVALIDO);
    tipoFinal = tipo as MultaRescisoriaTipo;
  } else if (tipo === undefined && !vazio(meses)) tipoFinal = "meses";
  else if (tipo === undefined && !vazio(pct)) tipoFinal = "percentual";
  else tipoFinal = null;

  if (tipoFinal === "meses") {
    if (vazio(meses)) throw new ApiError(MSG_INFORME_MULTA_RESCISORIA_MESES);
    return { tipo: "meses", meses: validarMultaRescisoria(meses), pct: null };
  }
  if (tipoFinal === "percentual") {
    if (vazio(pct)) throw new ApiError(MSG_INFORME_MULTA_RESCISORIA_PCT);
    const valor = validarNumero(pct, MSG_MULTA_RESCISORIA_PCT_INVALIDO, 1000, 2);
    if (valor <= 0 || valor > 100) throw new ApiError(MSG_MULTA_RESCISORIA_PCT_INVALIDO);
    return { tipo: "percentual", meses: null, pct: valor };
  }
  return { tipo: null, meses: null, pct: null };
}

export const MSG_MULTA_RESCISORIA_VALOR_INVALIDO = "Valor da multa rescisória inválido";
export const validarMultaRescisoriaValor = (valor: unknown) => validarNumero(valor, MSG_MULTA_RESCISORIA_VALOR_INVALIDO, 1e10, 2);

const arredondar2 = (n: number) => Math.round(n * 100) / 100;
const dataUtc = (d: string) => new Date(`${d}T00:00:00Z`);
const DIA_MS = 86_400_000;

/** Soma meses mantendo o dia; se o mês não tem o dia (31/02), usa o último dia do mês. */
function somarMeses(d: Date, meses: number): Date {
  const ano = d.getUTCFullYear();
  const mes = d.getUTCMonth() + meses;
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes, Math.min(d.getUTCDate(), ultimoDia)));
}

/**
 * Meses de contrato que faltam de `data` (inclusive) até `fim` (inclusive): meses cheios + fração pro rata dia
 * do mês incompleto. Ex.: início 15/03/2026 e fim 14/03/2027 dão 12 meses.
 */
export function mesesRestantes(data: string, fim: string): number {
  const de = dataUtc(data);
  const ate = new Date(dataUtc(fim).getTime() + DIA_MS); // fim exclusivo
  if (de >= ate) return 0;
  let meses = (ate.getUTCFullYear() - de.getUTCFullYear()) * 12 + (ate.getUTCMonth() - de.getUTCMonth());
  while (meses > 0 && somarMeses(de, meses) > ate) meses--;
  const inicioParcial = somarMeses(de, meses);
  const fimParcial = somarMeses(de, meses + 1);
  const fracao = (ate.getTime() - inicioParcial.getTime()) / (fimParcial.getTime() - inicioParcial.getTime());
  return meses + fracao;
}

export type CalculoMultaRescisoria = {
  tipo: MultaRescisoriaTipo | null;
  meses: number | null;
  pct: number | null;
  valorAluguel: number;
  /** Meses que faltam até o fim do contrato, arredondado em 2 casas (só informativo). */
  mesesRestantes: number;
  /** Duração total do contrato em meses, arredondada em 2 casas (só informativo). */
  duracaoMeses: number;
  /** Soma dos aluguéis que faltam até o fim: base da multa percentual. */
  valorRestante: number;
  multaValor: number;
};

/**
 * Multa rescisória sugerida para rescindir em `data`:
 * - 'meses': meses × aluguel atual, proporcional ao tempo que falta (× meses restantes / duração do contrato, art. 4º da Lei 8.245);
 * - 'percentual': % sobre os aluguéis que ainda faltam até o fim (aluguel atual × meses restantes, pro rata dia);
 * - sem tipo: zero.
 */
export function calcularMultaRescisoria(
  c: {
    multaRescisoriaTipo: MultaRescisoriaTipo | null;
    multaRescisoriaMeses: number | null;
    multaRescisoriaPct: number | null;
    valorAluguel: number;
    inicio: string;
    fim: string;
  },
  data: string,
): CalculoMultaRescisoria {
  const restantes = mesesRestantes(data > c.inicio ? data : c.inicio, c.fim);
  const duracao = mesesRestantes(c.inicio, c.fim);
  const valorRestante = arredondar2(c.valorAluguel * restantes);
  let multaValor = 0;
  if (c.multaRescisoriaTipo === "meses" && duracao > 0) {
    multaValor = arredondar2((c.valorAluguel * (c.multaRescisoriaMeses ?? 0) * restantes) / duracao);
  } else if (c.multaRescisoriaTipo === "percentual") multaValor = arredondar2((valorRestante * (c.multaRescisoriaPct ?? 0)) / 100);
  return {
    tipo: c.multaRescisoriaTipo,
    meses: c.multaRescisoriaMeses,
    pct: c.multaRescisoriaPct,
    valorAluguel: c.valorAluguel,
    mesesRestantes: arredondar2(restantes),
    duracaoMeses: arredondar2(duracao),
    valorRestante,
    multaValor,
  };
}

export function validarDiaVencimento(valor: unknown): number {
  const numero = Number(valor);
  if (valor === null || valor === "" || typeof valor === "boolean" || !Number.isInteger(numero) || numero < 1 || numero > 31) {
    throw new ApiError("Dia de vencimento inválido");
  }
  return numero;
}

export function validarIndiceReajuste(valor: unknown): IndiceReajuste {
  if (!INDICES_REAJUSTE.includes(valor as IndiceReajuste)) throw new ApiError("Índice de reajuste inválido");
  return valor as IndiceReajuste;
}

export function validarMesReajuste(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const numero = Number(valor);
  if (typeof valor === "boolean" || !Number.isInteger(numero) || numero < 1 || numero > 12) throw new ApiError("Mês de reajuste inválido");
  return numero;
}

export function validarVencimentoCompetencia(valor: unknown): VencimentoCompetencia {
  if (!VENCIMENTOS_COMPETENCIA.includes(valor as VencimentoCompetencia)) throw new ApiError(MSG_VENCIMENTO_COMPETENCIA_INVALIDO);
  return valor as VencimentoCompetencia;
}

export function validarGarantiaTipo(valor: unknown): GarantiaTipo {
  if (!GARANTIA_TIPOS.includes(valor as GarantiaTipo)) throw new ApiError("Tipo de garantia inválido");
  return valor as GarantiaTipo;
}

/** Mês do início, usado como mês de reajuste padrão quando há índice. */
export const mesDoInicio = (inicio: string) => Number(inicio.slice(5, 7));

/** Fiador só existe com garantia 'fiador': obrigatório e diferente do inquilino. Nas demais garantias, fica nulo. */
export function resolverFiador(garantiaTipo: GarantiaTipo, fiadorUuid: unknown, inquilinoUuid: string): string | null {
  if (garantiaTipo !== "fiador") return null;
  if (fiadorUuid === null || fiadorUuid === undefined || fiadorUuid === "") throw new ApiError(MSG_INFORME_FIADOR);
  const uuid = garantirUuid(fiadorUuid, MSG_FIADOR_NAO_ENCONTRADO);
  if (uuid === inquilinoUuid) throw new ApiError(MSG_FIADOR_INQUILINO);
  return uuid;
}

export type ContratoProps = {
  uuid: string;
  companyUuid: string;
  imovelUuid: string;
  inquilinoUuid: string;
  numero: string | null;
  inicio: string;
  fim: string;
  valorAluguel: number;
  diaVencimento: number;
  vencimentoCompetencia: VencimentoCompetencia;
  indiceReajuste: IndiceReajuste;
  mesReajuste: number | null;
  multaAtrasoPct: number;
  jurosMesPct: number;
  descontoPontualidadeTipo: DescontoPontualidadeTipo;
  descontoPontualidadePct: number | null;
  descontoPontualidadeValor: number | null;
  multaRescisoriaTipo: MultaRescisoriaTipo | null;
  multaRescisoriaMeses: number | null;
  multaRescisoriaPct: number | null;
  garantiaTipo: GarantiaTipo;
  garantiaValor: number | null;
  fiadorUuid: string | null;
  observacoes: string | null;
};

export type CriarContratoProps = {
  companyUuid: string;
  imovelUuid: string;
  inquilinoUuid: string;
  inicio: string;
  fim: string;
  valorAluguel: number;
  diaVencimento: number;
  vencimentoCompetencia?: VencimentoCompetencia | null;
  indiceReajuste: IndiceReajuste;
  mesReajuste?: number | null;
  multaAtrasoPct?: number | null;
  jurosMesPct?: number | null;
  descontoPontualidadeTipo?: DescontoPontualidadeTipo | null;
  descontoPontualidadePct?: number | null;
  descontoPontualidadeValor?: number | null;
  multaRescisoriaTipo?: MultaRescisoriaTipo | null;
  multaRescisoriaMeses?: number | null;
  multaRescisoriaPct?: number | null;
  garantiaTipo: GarantiaTipo;
  garantiaValor?: number | null;
  fiadorUuid?: string | null;
  numero?: string | null;
  observacoes?: string | null;
};

export class ContratoEntity {
  constructor(readonly props: ContratoProps) {}

  static criar(input: CriarContratoProps): ContratoEntity {
    if (!input.companyUuid) throw new ApiError("Empresa não identificada", 401);
    const imovelUuid = garantirUuid(input.imovelUuid, MSG_IMOVEL_NAO_ENCONTRADO);
    const inquilinoUuid = garantirUuid(input.inquilinoUuid, MSG_INQUILINO_NAO_ENCONTRADO);
    const inicio = validarData(input.inicio, "Data de início inválida");
    const fim = validarData(input.fim, "Data de fim inválida");
    validarFimPosteriorInicio(inicio, fim);
    const indiceReajuste = validarIndiceReajuste(input.indiceReajuste);
    const mesInformado = validarMesReajuste(input.mesReajuste);
    const garantiaTipo = validarGarantiaTipo(input.garantiaTipo);
    const multaRescisoria = resolverMultaRescisoria(input.multaRescisoriaTipo, input.multaRescisoriaMeses, input.multaRescisoriaPct);
    const valorAluguel = validarValorAluguel(input.valorAluguel);
    const desconto = resolverDescontoPontualidade(
      input.descontoPontualidadeTipo,
      input.descontoPontualidadePct,
      input.descontoPontualidadeValor,
      valorAluguel,
    );

    return new ContratoEntity({
      uuid: randomUUID(),
      companyUuid: input.companyUuid,
      imovelUuid,
      inquilinoUuid,
      numero: textoOpcional(input.numero),
      inicio,
      fim,
      valorAluguel,
      diaVencimento: validarDiaVencimento(input.diaVencimento),
      vencimentoCompetencia:
        input.vencimentoCompetencia === undefined || input.vencimentoCompetencia === null
          ? "mesmo_mes"
          : validarVencimentoCompetencia(input.vencimentoCompetencia),
      indiceReajuste,
      mesReajuste: mesInformado ?? (indiceReajuste !== "nenhum" ? mesDoInicio(inicio) : null),
      multaAtrasoPct: input.multaAtrasoPct === undefined || input.multaAtrasoPct === null ? 2 : validarMultaAtraso(input.multaAtrasoPct),
      jurosMesPct: input.jurosMesPct === undefined || input.jurosMesPct === null ? 1 : validarJurosMes(input.jurosMesPct),
      descontoPontualidadeTipo: desconto.tipo,
      descontoPontualidadePct: desconto.pct,
      descontoPontualidadeValor: desconto.valor,
      multaRescisoriaTipo: multaRescisoria.tipo,
      multaRescisoriaMeses: multaRescisoria.meses,
      multaRescisoriaPct: multaRescisoria.pct,
      garantiaTipo,
      garantiaValor: validarGarantiaValor(input.garantiaValor),
      fiadorUuid: resolverFiador(garantiaTipo, input.fiadorUuid, inquilinoUuid),
      observacoes: textoOpcional(input.observacoes),
    });
  }

  get uuid() {
    return this.props.uuid;
  }
}

/** pg 23505 no índice único de contrato vigente (QueryFailedError do TypeORM copia os campos do driver). */
export function ehViolacaoContratoVigente(erro: any): boolean {
  const code = erro?.code ?? erro?.driverError?.code;
  const constraint = erro?.constraint ?? erro?.driverError?.constraint;
  return code === "23505" && constraint === UQ_CONTRATO_VIGENTE;
}
