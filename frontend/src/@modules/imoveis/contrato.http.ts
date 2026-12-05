import type HttpClient from "../http/httpClient.interface";
import type { ListaPaginada } from "./pessoa.http";

export type IndiceReajuste = "IGPM" | "IPCA" | "INPC" | "IGPDI" | "nenhum";
export type GarantiaTipo =
  | "fiador"
  | "caucao"
  | "seguro_fianca"
  | "titulo_capitalizacao"
  | "nenhuma";
export type ContratoStatus = "vigente" | "encerrado" | "rescindido";
export type VencimentoCompetencia = "mesmo_mes" | "mes_seguinte";
/** "meses": N meses de aluguel; "percentual": % sobre os aluguéis que ainda faltam até o fim do contrato. */
export type MultaRescisoriaTipo = "meses" | "percentual";
export type DescontoPontualidadeTipo = "percentual" | "valor";
/** Eventos que o usuário registra pelo diálogo genérico; "reajuste" tem fluxo próprio. */
export type ContratoEventoManualTipo = "renovacao" | "aditivo" | "encerramento" | "rescisao";
export type ContratoEventoTipo = ContratoEventoManualTipo | "reajuste";

export type Contrato = {
  uuid: string;
  numero: string | null;
  imovelUuid: string;
  imovelIdentificacao: string;
  proprietarioUuid: string;
  proprietarioNome: string;
  inquilinoUuid: string;
  inquilinoNome: string;
  fiadorUuid: string | null;
  fiadorNome: string | null;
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
  status: ContratoStatus;
  encerradoEm: string | null;
  observacoes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ContratoEvento = {
  uuid: string;
  contratoUuid: string;
  tipo: ContratoEventoTipo;
  data: string;
  descricao: string;
  valorAnterior: number | null;
  valorNovo: number | null;
  percentual: number | null;
  /** Multa rescisória cobrada (só em rescisão). */
  multaValor: number | null;
  fimAnterior: string | null;
  fimNovo: string | null;
  criadoPorUuid: string | null;
  criadoPorNome: string | null;
  createdAt: string;
};

/** Campos editáveis depois de criado. fim, valorAluguel, status, imóvel e inquilino só mudam por evento. */
export type ContratoEditavelInput = {
  numero?: string | null;
  inicio?: string;
  diaVencimento?: number;
  vencimentoCompetencia?: VencimentoCompetencia;
  indiceReajuste?: IndiceReajuste;
  mesReajuste?: number | null;
  multaAtrasoPct?: number;
  jurosMesPct?: number;
  descontoPontualidadeTipo?: DescontoPontualidadeTipo;
  descontoPontualidadePct?: number | null;
  descontoPontualidadeValor?: number | null;
  multaRescisoriaTipo?: MultaRescisoriaTipo | null;
  multaRescisoriaMeses?: number | null;
  multaRescisoriaPct?: number | null;
  garantiaTipo?: GarantiaTipo;
  garantiaValor?: number | null;
  fiadorUuid?: string | null;
  observacoes?: string | null;
};

export type ContratoInput = ContratoEditavelInput & {
  imovelUuid: string;
  inquilinoUuid: string;
  inicio: string;
  fim: string;
  valorAluguel: number;
};

export type ContratoEventoInput = {
  tipo: ContratoEventoManualTipo;
  data: string;
  descricao: string;
  valorNovo?: number | null;
  fimNovo?: string | null;
  /** Só na rescisão; ausente, o backend usa a multa calculada pelo contrato. */
  multaValor?: number | null;
};

/** Multa rescisória sugerida para uma data de rescisão. */
export type CalculoMultaRescisoria = {
  tipo: MultaRescisoriaTipo | null;
  meses: number | null;
  pct: number | null;
  valorAluguel: number;
  mesesRestantes: number;
  duracaoMeses: number;
  /** Soma dos aluguéis que faltam até o fim: base da multa percentual. */
  valorRestante: number;
  multaValor: number;
};

export type ReajusteInput = { percentual: number; data: string; descricao?: string | null };
export type ReajusteAplicado = {
  eventoUuid: string;
  valorAnterior: number;
  valorNovo: number;
  lancamentosAtualizados: number;
};

export type ListarContratosFiltro = {
  proprietarioUuid?: string | undefined;
  imovelUuid?: string | undefined;
  inquilinoUuid?: string | undefined;
  status?: ContratoStatus | undefined;
  busca?: string | undefined;
  pagina?: number | undefined;
  porPagina?: number | undefined;
};

export class ContratoHttp {
  constructor(readonly http: HttpClient) {}

  async listar(filtro: ListarContratosFiltro = {}): Promise<ListaPaginada<Contrato>> {
    return this.http.get("imoveis/contratos", { params: filtro });
  }

  async buscarPorUuid(uuid: string): Promise<{ data: Contrato }> {
    return this.http.get(`imoveis/contratos/${uuid}`);
  }

  async incluir(input: ContratoInput): Promise<{ data: { uuid: string } }> {
    return this.http.post("imoveis/contratos", input);
  }

  async alterar(uuid: string, input: ContratoEditavelInput) {
    return this.http.patch(`imoveis/contratos/${uuid}`, input);
  }

  async listarEventos(uuid: string): Promise<{ data: ContratoEvento[] }> {
    return this.http.get(`imoveis/contratos/${uuid}/eventos`);
  }

  /** Gera de uma vez os lançamentos de todas as competências até o fim do contrato; os existentes são mantidos. */
  async gerarAlugueisAteFim(
    uuid: string,
  ): Promise<{ data: { criados: number; existentes: number } }> {
    return this.http.post(`imoveis/contratos/${uuid}/alugueis/ate-fim`, {});
  }

  /** Reaplica vencimento, multa, juros e desconto atuais aos lançamentos não pagos que ainda não venceram. */
  async recalcularAlugueis(
    uuid: string,
  ): Promise<{ data: { atualizados: number; aVencer: number; comFinanceiro: number } }> {
    return this.http.post(`imoveis/contratos/${uuid}/alugueis/recalcular`, {});
  }

  async calcularMultaRescisoria(
    uuid: string,
    data: string,
  ): Promise<{ data: CalculoMultaRescisoria }> {
    return this.http.get(`imoveis/contratos/${uuid}/multa-rescisoria`, { params: { data } });
  }

  async registrarEvento(
    uuid: string,
    input: ContratoEventoInput,
  ): Promise<{ data: { uuid: string } }> {
    return this.http.post(`imoveis/contratos/${uuid}/eventos`, input);
  }

  /** 201 quando cria o lançamento, 200 quando a competência já existia. */
  async gerarAluguel(
    uuid: string,
    competencia: string,
  ): Promise<{ data: { uuid: string; criado: boolean } }> {
    return this.http.post(`imoveis/contratos/${uuid}/alugueis`, { competencia });
  }

  async reajustar(uuid: string, input: ReajusteInput): Promise<{ data: ReajusteAplicado }> {
    return this.http.post(`imoveis/contratos/${uuid}/reajuste`, input);
  }
}
