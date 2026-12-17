import type HttpClient from "../http/httpClient.interface";

export type AluguelSituacao = "a_vencer" | "atrasado" | "pago";
export type FormaPagamento = "dinheiro" | "boleto" | "pix" | "transferencia" | "deposito";

export type Aluguel = {
  uuid: string;
  contratoUuid: string;
  contratoNumero: string | null;
  inquilinoUuid: string;
  inquilinoNome: string;
  imovelUuid: string;
  imovelIdentificacao: string;
  proprietarioUuid: string;
  proprietarioNome: string;
  competencia: string;
  vencimento: string;
  valor: number;
  multaAtrasoPct: number;
  jurosMesPct: number;
  descontoPontualidadeTipo: "percentual" | "valor";
  descontoPontualidadePct: number | null;
  descontoPontualidadeValor: number | null;
  pagoEm: string | null;
  valorPago: number | null;
  multaValor: number | null;
  jurosValor: number | null;
  descontoValor: number | null;
  formaPagamento: FormaPagamento | null;
  /** Nome do banco ou "Em espécie". */
  localPagamento: string | null;
  observacoes: string | null;
  /** A baixa veio do financeiro (desfaz-se lá). */
  pagoPeloFinanceiro: boolean;
  /** Pagamento mais recente da cobrança do aluguel no financeiro. */
  financeiro: AluguelFinanceiro | null;
  situacao: AluguelSituacao;
  diasAtraso: number;
  valorAtualizado: number;
};

export type AluguelFinanceiro = {
  cobrancaUuid: string;
  pagamentoUuid: string;
  status: string;
  linkBoleto: string | null;
  vencimento: string | null;
};

export type ListarAlugueisFiltro = {
  situacao?: AluguelSituacao | undefined;
  competencia?: string | undefined;
  contratoUuid?: string | undefined;
  inquilinoUuid?: string | undefined;
  imovelUuid?: string | undefined;
  proprietarioUuid?: string | undefined;
  vencimentoDe?: string | undefined;
  vencimentoAte?: string | undefined;
  busca?: string | undefined;
  /** `recentes`: competência decrescente; padrão: vencimento crescente. */
  ordem?: "recentes" | undefined;
  pagina?: number | undefined;
  porPagina?: number | undefined;
};

export type AtrasadosFiltro = {
  proprietarioUuid?: string | undefined;
  imovelUuid?: string | undefined;
};

/** Multa, juros e desconto sugeridos (ou aplicados) para pagar numa data. */
export type CalculoBaixa = {
  diasAtraso: number;
  multaValor: number;
  jurosValor: number;
  descontoValor: number;
  valorPago: number;
};

/** Resposta de GET :uuid/calculo: o cálculo mais o valor do aluguel. */
export type CalculoBaixaComValor = CalculoBaixa & { valor: number };

/** Componentes ausentes/null usam o valor sugerido; o backend recalcula `valorPago`. */
export type BaixaInput = {
  pagoEm: string;
  multaValor?: number | null;
  jurosValor?: number | null;
  descontoValor?: number | null;
  formaPagamento?: FormaPagamento | null;
  localPagamento?: string | null;
  observacoes?: string | null;
};

export type AluguelEditavelInput = {
  valor?: number;
  vencimento?: string;
  observacoes?: string | null;
};

export type AtrasadoPorInquilino = {
  inquilinoUuid: string;
  inquilinoNome: string;
  imoveis: string[];
  quantidade: number;
  somaValor: number;
  somaAtualizado: number;
  vencimentoMaisAntigo: string;
};

export type AlugueisLista = {
  success: boolean;
  data: Aluguel[];
  meta: { total: number; totalValor: number; totalPago: number; totalAtualizadoEmAberto: number };
};

export class AluguelHttp {
  constructor(readonly http: HttpClient) {}

  async listar(filtro: ListarAlugueisFiltro = {}): Promise<AlugueisLista> {
    return this.http.get("imoveis/alugueis", { params: filtro });
  }

  async buscar(uuid: string): Promise<{ data: Aluguel }> {
    return this.http.get(`imoveis/alugueis/${uuid}`);
  }

  async gerar(mesVencimento: string): Promise<{ data: { criados: number; existentes: number } }> {
    return this.http.post("imoveis/alugueis/gerar", { mesVencimento });
  }

  async alterar(uuid: string, input: AluguelEditavelInput) {
    return this.http.patch(`imoveis/alugueis/${uuid}`, input);
  }

  async deletar(uuid: string) {
    return this.http.delete(`imoveis/alugueis/${uuid}`);
  }

  /** "Em espécie" e os locais de pagamento já usados na empresa. */
  async locaisPagamento(): Promise<{ data: string[] }> {
    return this.http.get("imoveis/alugueis/locais-pagamento");
  }

  async calcular(uuid: string, pagoEm: string): Promise<{ data: CalculoBaixaComValor }> {
    return this.http.get(`imoveis/alugueis/${uuid}/calculo`, { params: { pagoEm } });
  }

  async registrarPagamento(uuid: string, input: BaixaInput): Promise<{ data: CalculoBaixa }> {
    return this.http.post(`imoveis/alugueis/${uuid}/pagamento`, input);
  }

  async desfazerPagamento(uuid: string) {
    return this.http.delete(`imoveis/alugueis/${uuid}/pagamento`);
  }

  /** Cria a cobrança no financeiro e emite o boleto. */
  async gerarFinanceiro(
    uuid: string,
  ): Promise<{ data: { cobrancaUuid: string; pagamentoUuid: string; linkBoleto: string | null } }> {
    return this.http.post(`imoveis/alugueis/${uuid}/financeiro`, {});
  }

  /** Cancela o boleto e remove a cobrança do financeiro. */
  async cancelarFinanceiro(uuid: string) {
    return this.http.delete(`imoveis/alugueis/${uuid}/financeiro`);
  }

  async atrasados(filtro: AtrasadosFiltro = {}): Promise<{ data: AtrasadoPorInquilino[] }> {
    return this.http.get("imoveis/alugueis/atrasados", { params: filtro });
  }
}
