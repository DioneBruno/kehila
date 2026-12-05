import { ConnectionHub } from "../shared/connections/connectionHub";
import { calcularBaixa, situacaoAluguel } from "./alugueis/aluguel.entity";
import { ORIGEM_ALUGUEL } from "./alugueis/financeiroAluguel/financeiroAluguelRepository";
import { calcularMultaRescisoria, CalculoMultaRescisoria } from "./contratos/contrato.entity";
import {
  AluguelSituacao,
  AnexoTipo,
  ContaEsfera,
  ContaResponsavel,
  ContaSituacao,
  ContaTipo,
  ContratoEventoTipo,
  ContratoStatus,
  DescontoPontualidadeTipo,
  DocumentoSituacao,
  FormaPagamento,
  GarantiaTipo,
  ImovelFinalidade,
  ImovelSituacao,
  ImovelTipo,
  IndiceReajuste,
  MultaRescisoriaTipo,
  VencimentoCompetencia,
  PessoaPapel,
  PessoaTipo,
} from "./shared/imoveis.tipos";

export type PessoaItem = {
  uuid: string;
  tipo: PessoaTipo;
  documento: string;
  nome: string;
  nomeFantasia: string | null;
  rgIe: string | null;
  email: string | null;
  telefone: string | null;
  enderecoCep: string | null;
  enderecoLogradouro: string | null;
  enderecoNumero: string | null;
  enderecoComplemento: string | null;
  enderecoBairro: string | null;
  enderecoCidade: string | null;
  enderecoUf: string | null;
  observacoes: string | null;
  ehProprietario: boolean;
  ehInquilino: boolean;
  ehFiador: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type ListarPessoasFiltro = {
  papel?: PessoaPapel;
  busca?: string;
  pagina: number;
  porPagina: number;
};

const COLUNAS_PESSOA = `
        uuid,
        tipo,
        documento,
        nome,
        nome_fantasia AS "nomeFantasia",
        rg_ie AS "rgIe",
        email,
        telefone,
        endereco_cep AS "enderecoCep",
        endereco_logradouro AS "enderecoLogradouro",
        endereco_numero AS "enderecoNumero",
        endereco_complemento AS "enderecoComplemento",
        endereco_bairro AS "enderecoBairro",
        endereco_cidade AS "enderecoCidade",
        endereco_uf AS "enderecoUf",
        observacoes,
        eh_proprietario AS "ehProprietario",
        eh_inquilino AS "ehInquilino",
        eh_fiador AS "ehFiador",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
`;

const COLUNA_PAPEL: Record<PessoaPapel, string> = {
  proprietario: "eh_proprietario",
  inquilino: "eh_inquilino",
  fiador: "eh_fiador",
};

export type ImovelListaItem = {
  uuid: string;
  proprietarioUuid: string;
  proprietarioNome: string;
  identificacao: string;
  tipo: ImovelTipo;
  finalidade: ImovelFinalidade;
  enderecoCep: string | null;
  enderecoLogradouro: string | null;
  enderecoNumero: string | null;
  enderecoComplemento: string | null;
  enderecoBairro: string | null;
  enderecoCidade: string | null;
  enderecoUf: string | null;
  inscricaoIptu: string | null;
  matricula: string | null;
  cartorio: string | null;
  areaM2: number | null;
  situacao: ImovelSituacao;
  observacoes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Resumo do contrato vigente mostrado no detalhe do imóvel. */
export type ContratoVigenteResumo = {
  uuid: string;
  inquilinoNome: string;
  valorAluguel: number;
  inicio: string;
  fim: string;
};

export type ImovelDetalhe = ImovelListaItem & { contratoVigente: ContratoVigenteResumo | null };

export type ListarImoveisFiltro = {
  proprietarioUuid?: string;
  situacao?: ImovelSituacao;
  busca?: string;
  pagina: number;
  porPagina: number;
};

const COLUNAS_IMOVEL = `
        i.uuid,
        i.proprietario_uuid AS "proprietarioUuid",
        i.identificacao,
        i.tipo,
        i.finalidade,
        i.endereco_cep AS "enderecoCep",
        i.endereco_logradouro AS "enderecoLogradouro",
        i.endereco_numero AS "enderecoNumero",
        i.endereco_complemento AS "enderecoComplemento",
        i.endereco_bairro AS "enderecoBairro",
        i.endereco_cidade AS "enderecoCidade",
        i.endereco_uf AS "enderecoUf",
        i.inscricao_iptu AS "inscricaoIptu",
        i.matricula,
        i.cartorio,
        i.area_m2::float8 AS "areaM2",
        i.situacao,
        i.observacoes,
        i.created_at AS "createdAt",
        i.updated_at AS "updatedAt"
`;

export type ContratoItem = {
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
  createdAt: Date;
  updatedAt: Date;
};

export type ListarContratosFiltro = {
  proprietarioUuid?: string;
  imovelUuid?: string;
  inquilinoUuid?: string;
  status?: ContratoStatus;
  busca?: string;
  pagina: number;
  porPagina: number;
};

export type ContratoEventoItem = {
  uuid: string;
  contratoUuid: string;
  tipo: ContratoEventoTipo;
  data: string;
  descricao: string;
  valorAnterior: number | null;
  valorNovo: number | null;
  percentual: number | null;
  multaValor: number | null;
  fimAnterior: string | null;
  fimNovo: string | null;
  criadoPorUuid: string | null;
  criadoPorNome: string | null;
  createdAt: Date;
};

const COLUNAS_CONTRATO = `
        c.uuid,
        c.numero,
        c.imovel_uuid AS "imovelUuid",
        i.identificacao AS "imovelIdentificacao",
        i.proprietario_uuid AS "proprietarioUuid",
        prop.nome AS "proprietarioNome",
        c.inquilino_uuid AS "inquilinoUuid",
        inq.nome AS "inquilinoNome",
        c.fiador_uuid AS "fiadorUuid",
        fia.nome AS "fiadorNome",
        TO_CHAR(c.inicio, 'YYYY-MM-DD') AS inicio,
        TO_CHAR(c.fim, 'YYYY-MM-DD') AS fim,
        c.valor_aluguel::float8 AS "valorAluguel",
        c.dia_vencimento AS "diaVencimento",
        c.vencimento_competencia AS "vencimentoCompetencia",
        c.indice_reajuste AS "indiceReajuste",
        c.mes_reajuste AS "mesReajuste",
        c.multa_atraso_pct::float8 AS "multaAtrasoPct",
        c.juros_mes_pct::float8 AS "jurosMesPct",
        c.desconto_pontualidade_tipo AS "descontoPontualidadeTipo",
        c.desconto_pontualidade_pct::float8 AS "descontoPontualidadePct",
        c.desconto_pontualidade_valor::float8 AS "descontoPontualidadeValor",
        COALESCE(c.multa_rescisoria_tipo, CASE WHEN c.multa_rescisoria_meses IS NOT NULL THEN 'meses' END) AS "multaRescisoriaTipo",
        c.multa_rescisoria_meses::float8 AS "multaRescisoriaMeses",
        c.multa_rescisoria_pct::float8 AS "multaRescisoriaPct",
        c.garantia_tipo AS "garantiaTipo",
        c.garantia_valor::float8 AS "garantiaValor",
        c.status,
        TO_CHAR(c.encerrado_em, 'YYYY-MM-DD') AS "encerradoEm",
        c.observacoes,
        c.created_at AS "createdAt",
        c.updated_at AS "updatedAt"
`;

// Joins sem filtro de deleted_at: o contrato continua mostrando os nomes mesmo se a pessoa/imóvel for excluído depois.
const FROM_CONTRATO = `
  FROM imovel_contratos c
  JOIN imovel_imoveis i ON i.uuid = c.imovel_uuid
  JOIN imovel_pessoas prop ON prop.uuid = i.proprietario_uuid
  JOIN imovel_pessoas inq ON inq.uuid = c.inquilino_uuid
  LEFT JOIN imovel_pessoas fia ON fia.uuid = c.fiador_uuid
`;

export type ContratoResumo = {
  uuid: string;
  imovelIdentificacao: string;
  proprietarioNome: string;
  inquilinoNome: string;
  valorAluguel: number;
  fim: string;
  indiceReajuste: IndiceReajuste;
  mesReajuste: number | null;
};

export type ImovelLivreResumo = { uuid: string; identificacao: string; proprietarioNome: string };

export type PainelImoveis = {
  vencidos: ContratoResumo[];
  vence0a30: ContratoResumo[];
  vence31a60: ContratoResumo[];
  vence61a90: ContratoResumo[];
  reajustesMes: ContratoResumo[];
  imoveisLivres: ImovelLivreResumo[];
  contasVencidas: number;
  alugueisAtrasados: { quantidade: number; total: number };
  lancamentosPendentes: { mesVencimento: string; quantidade: number };
  documentosVencidos: number;
  documentosVencendo: number;
};

export type AluguelItem = {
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
  descontoPontualidadeTipo: DescontoPontualidadeTipo;
  descontoPontualidadePct: number | null;
  descontoPontualidadeValor: number | null;
  pagoEm: string | null;
  valorPago: number | null;
  multaValor: number | null;
  jurosValor: number | null;
  descontoValor: number | null;
  formaPagamento: FormaPagamento | null;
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
  situacao?: AluguelSituacao;
  competencia?: string;
  contratoUuid?: string;
  inquilinoUuid?: string;
  imovelUuid?: string;
  proprietarioUuid?: string;
  vencimentoDe?: string;
  vencimentoAte?: string;
  busca?: string;
  /** `recentes`: competência decrescente; padrão: vencimento crescente. */
  ordem?: "recentes";
  pagina: number;
  porPagina: number;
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

const COLUNAS_ALUGUEL = `
        a.uuid,
        a.contrato_uuid AS "contratoUuid",
        c.numero AS "contratoNumero",
        c.inquilino_uuid AS "inquilinoUuid",
        inq.nome AS "inquilinoNome",
        c.imovel_uuid AS "imovelUuid",
        i.identificacao AS "imovelIdentificacao",
        i.proprietario_uuid AS "proprietarioUuid",
        prop.nome AS "proprietarioNome",
        TO_CHAR(a.competencia, 'YYYY-MM-DD') AS competencia,
        TO_CHAR(a.vencimento, 'YYYY-MM-DD') AS vencimento,
        a.valor::float8 AS valor,
        a.multa_atraso_pct::float8 AS "multaAtrasoPct",
        a.juros_mes_pct::float8 AS "jurosMesPct",
        a.desconto_pontualidade_tipo AS "descontoPontualidadeTipo",
        a.desconto_pontualidade_pct::float8 AS "descontoPontualidadePct",
        a.desconto_pontualidade_valor::float8 AS "descontoPontualidadeValor",
        TO_CHAR(a.pago_em, 'YYYY-MM-DD') AS "pagoEm",
        a.valor_pago::float8 AS "valorPago",
        a.multa_valor::float8 AS "multaValor",
        a.juros_valor::float8 AS "jurosValor",
        a.desconto_valor::float8 AS "descontoValor",
        a.forma_pagamento AS "formaPagamento",
        a.local_pagamento AS "localPagamento",
        a.observacoes,
        a.financeiro_pagamento_uuid IS NOT NULL AS "pagoPeloFinanceiro",
        (SELECT json_build_object('cobrancaUuid', fc.uuid, 'pagamentoUuid', fp.uuid, 'status', fp.status,
                  'linkBoleto', fp.link_boleto, 'vencimento', fp.vencimento)
           FROM financeiro_cobrancas fc
           JOIN financeiro_pagamentos fp ON fp.cobanca_uuid = fc.uuid AND fp.deleted_at IS NULL
          WHERE fc.origem_tipo = '${ORIGEM_ALUGUEL}' AND fc.origem_uuid = a.uuid AND fc.company_uuid = a.company_uuid AND fc.deleted_at IS NULL
          ORDER BY fp.created_at DESC
          LIMIT 1) AS financeiro
`;

const FROM_ALUGUEL = `
  FROM imovel_alugueis a
  JOIN imovel_contratos c ON c.uuid = a.contrato_uuid
  JOIN imovel_imoveis i ON i.uuid = c.imovel_uuid
  JOIN imovel_pessoas prop ON prop.uuid = i.proprietario_uuid
  JOIN imovel_pessoas inq ON inq.uuid = c.inquilino_uuid
`;

type AluguelBruto = Omit<AluguelItem, "situacao" | "diasAtraso" | "valorAtualizado">;

function completarAluguel(a: AluguelBruto, hoje: string): AluguelItem {
  const situacao = situacaoAluguel(a, hoje);
  if (situacao === "pago") return { ...a, situacao, diasAtraso: 0, valorAtualizado: a.valorPago ?? a.valor };
  const calculo = calcularBaixa(a, hoje);
  return { ...a, situacao, diasAtraso: calculo.diasAtraso, valorAtualizado: calculo.valorPago };
}

export type ContaItem = {
  uuid: string;
  tipo: ContaTipo;
  categoria: string;
  esfera: ContaEsfera | null;
  descricao: string | null;
  proprietarioUuid: string;
  proprietarioNome: string;
  imovelUuid: string | null;
  imovelIdentificacao: string | null;
  contratoUuid: string | null;
  contratoNumero: string | null;
  inquilinoNome: string | null;
  responsavel: ContaResponsavel;
  competencia: string | null;
  vencimento: string;
  valor: number;
  pagoEm: string | null;
  valorPago: number | null;
  fornecedor: string | null;
  documentoNumero: string | null;
  grupoUuid: string | null;
  parcelaNumero: number | null;
  parcelaTotal: number | null;
  observacoes: string | null;
  situacao: ContaSituacao;
  createdAt: Date;
};

export type ContaAnexoItem = {
  uuid: string;
  tipo: AnexoTipo;
  nomeArquivo: string;
  contentType: string;
  tamanho: number;
  createdAt: Date;
};

export type ListarContasFiltro = {
  tipo?: ContaTipo;
  categoria?: string;
  proprietarioUuid?: string;
  imovelUuid?: string;
  contratoUuid?: string;
  situacao?: ContaSituacao;
  responsavel?: ContaResponsavel;
  vencimentoDe?: string;
  vencimentoAte?: string;
  busca?: string;
  pagina: number;
  porPagina: number;
};

export type GrupoAgenda = { total: number; soma: number; contas: ContaItem[] };
export type AgendaContas = { vencidas: GrupoAgenda; proximos7: GrupoAgenda; proximos30: GrupoAgenda };

/** `hoje` é o texto do parâmetro SQL com a data de hoje (ex.: "$2"); a situação usa ele, nunca now(). */
const situacaoSql = (hoje: string) =>
  `(CASE WHEN ct.pago_em IS NOT NULL THEN 'paga' WHEN ct.vencimento < ${hoje}::date THEN 'vencida' ELSE 'a_pagar' END)`;

const colunasConta = (hoje: string) => `
        ct.uuid,
        ct.tipo,
        ct.categoria,
        ct.esfera,
        ct.descricao,
        ct.proprietario_uuid AS "proprietarioUuid",
        prop.nome AS "proprietarioNome",
        ct.imovel_uuid AS "imovelUuid",
        i.identificacao AS "imovelIdentificacao",
        ct.contrato_uuid AS "contratoUuid",
        c.numero AS "contratoNumero",
        inq.nome AS "inquilinoNome",
        ct.responsavel,
        TO_CHAR(ct.competencia, 'YYYY-MM-DD') AS competencia,
        TO_CHAR(ct.vencimento, 'YYYY-MM-DD') AS vencimento,
        ct.valor::float8 AS valor,
        TO_CHAR(ct.pago_em, 'YYYY-MM-DD') AS "pagoEm",
        ct.valor_pago::float8 AS "valorPago",
        ct.fornecedor,
        ct.documento_numero AS "documentoNumero",
        ct.grupo_uuid AS "grupoUuid",
        ct.parcela_numero AS "parcelaNumero",
        ct.parcela_total AS "parcelaTotal",
        ct.observacoes,
        ${situacaoSql(hoje)} AS situacao,
        ct.created_at AS "createdAt"
`;

// Joins sem filtro de deleted_at: a conta continua mostrando os nomes mesmo se a pessoa/imóvel/contrato for excluído depois.
const FROM_CONTA = `
  FROM imovel_contas ct
  JOIN imovel_pessoas prop ON prop.uuid = ct.proprietario_uuid
  LEFT JOIN imovel_imoveis i ON i.uuid = ct.imovel_uuid
  LEFT JOIN imovel_contratos c ON c.uuid = ct.contrato_uuid
  LEFT JOIN imovel_pessoas inq ON inq.uuid = c.inquilino_uuid
`;

export type DocumentoItem = {
  uuid: string;
  nome: string;
  observacoes: string | null;
  donoTipo: "imovel" | "pessoa" | "contrato";
  imovelUuid: string | null;
  /** Em documento de contrato, é o imóvel do contrato (e `imovelUuid` fica nulo). */
  imovelIdentificacao: string | null;
  pessoaUuid: string | null;
  pessoaNome: string | null;
  contratoUuid: string | null;
  contratoNumero: string | null;
  inquilinoNome: string | null;
  proprietarioUuid: string;
  proprietarioNome: string;
  validade: string | null;
  situacao: DocumentoSituacao;
  versaoAtualUuid: string;
  nomeArquivo: string;
  enviadoEm: Date;
  versoes: number;
  createdAt: Date;
};

export type DocumentoVersaoItem = {
  uuid: string;
  validade: string | null;
  nomeArquivo: string;
  contentType: string;
  tamanho: number;
  enviadoEm: Date;
  enviadoPorNome: string | null;
};

export type ListarDocumentosFiltro = {
  imovelUuid?: string;
  pessoaUuid?: string;
  contratoUuid?: string;
  proprietarioUuid?: string;
  situacao?: DocumentoSituacao;
  busca?: string;
  pagina: number;
  porPagina: number;
};

/** Mesma regra de `situacaoDocumento` (documento.entity). `hoje` é o texto do parâmetro SQL (ex.: "$2"); a validade é a da versão atual (`v`). */
const situacaoDocumentoSql = (hoje: string) =>
  `(CASE WHEN v.validade IS NULL THEN 'sem_validade' WHEN v.validade < ${hoje}::date THEN 'vencido' WHEN v.validade <= ${hoje}::date + 29 THEN 'vence_em_breve' ELSE 'em_dia' END)`;

// Joins sem filtro de deleted_at nas pessoas/imóveis (o nome continua aparecendo). A versão atual é a mais recente não excluída;
// documento sem versão ativa não aparece. Para documento de pessoa, o "proprietário" é a própria pessoa;
// para documento de contrato, é o dono do imóvel do contrato.
const FROM_DOCUMENTO = `
  FROM imovel_documentos d
  JOIN LATERAL (
    SELECT vv.uuid, vv.validade, vv.nome_arquivo, vv.created_at
    FROM imovel_documento_versoes vv
    WHERE vv.documento_uuid = d.uuid AND vv.deleted_at IS NULL
    ORDER BY vv.created_at DESC, vv.uuid DESC
    LIMIT 1
  ) v ON true
  LEFT JOIN imovel_contratos c ON c.uuid = d.contrato_uuid
  LEFT JOIN imovel_pessoas inq ON inq.uuid = c.inquilino_uuid
  LEFT JOIN imovel_imoveis i ON i.uuid = COALESCE(d.imovel_uuid, c.imovel_uuid)
  LEFT JOIN imovel_pessoas pes ON pes.uuid = d.pessoa_uuid
  JOIN imovel_pessoas prop ON prop.uuid = COALESCE(d.pessoa_uuid, i.proprietario_uuid)
`;

const colunasDocumento = (hoje: string) => `
        d.uuid,
        d.nome,
        d.observacoes,
        (CASE WHEN d.pessoa_uuid IS NOT NULL THEN 'pessoa' WHEN d.contrato_uuid IS NOT NULL THEN 'contrato' ELSE 'imovel' END) AS "donoTipo",
        d.imovel_uuid AS "imovelUuid",
        i.identificacao AS "imovelIdentificacao",
        d.pessoa_uuid AS "pessoaUuid",
        pes.nome AS "pessoaNome",
        d.contrato_uuid AS "contratoUuid",
        c.numero AS "contratoNumero",
        inq.nome AS "inquilinoNome",
        prop.uuid AS "proprietarioUuid",
        prop.nome AS "proprietarioNome",
        TO_CHAR(v.validade, 'YYYY-MM-DD') AS validade,
        ${situacaoDocumentoSql(hoje)} AS situacao,
        v.uuid AS "versaoAtualUuid",
        v.nome_arquivo AS "nomeArquivo",
        v.created_at AS "enviadoEm",
        (SELECT COUNT(*)::int FROM imovel_documento_versoes x WHERE x.documento_uuid = d.uuid AND x.deleted_at IS NULL) AS versoes,
        d.created_at AS "createdAt"
`;

export class ImoveisQuery {
  constructor(readonly connections: ConnectionHub) {}

  async listarPessoas(companyUuid: string, filtro: ListarPessoasFiltro): Promise<{ data: PessoaItem[]; total: number }> {
    const valores: unknown[] = [companyUuid];
    let where = `deleted_at IS NULL AND company_uuid = $1`;

    if (filtro.papel) {
      const coluna = COLUNA_PAPEL[filtro.papel];
      if (!coluna) return { data: [], total: 0 };
      where += ` AND ${coluna} = true`;
    }

    const busca = filtro.busca?.trim();
    if (busca) {
      valores.push(`%${busca.replace(/[\\%_]/g, "\\$&")}%`);
      where += ` AND (nome ILIKE $${valores.length} OR nome_fantasia ILIKE $${valores.length}`;
      const digitos = busca.replace(/\D/g, "");
      if (digitos) {
        valores.push(`%${digitos}%`);
        where += ` OR documento LIKE $${valores.length}`;
      }
      where += `)`;
    }

    const [{ total }] = await this.connections.database.query(`SELECT COUNT(*)::int AS total FROM imovel_pessoas WHERE ${where}`, valores);

    const porPagina = Math.max(1, filtro.porPagina);
    const offset = (Math.max(1, filtro.pagina) - 1) * porPagina;
    const data: PessoaItem[] = await this.connections.database.query(
      `SELECT ${COLUNAS_PESSOA} FROM imovel_pessoas WHERE ${where} ORDER BY nome ASC, uuid ASC LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, porPagina, offset],
    );
    return { data, total };
  }

  async buscarPessoa(companyUuid: string, uuid: string): Promise<PessoaItem | null> {
    const [pessoa]: PessoaItem[] = await this.connections.database.query(
      `SELECT ${COLUNAS_PESSOA} FROM imovel_pessoas WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2`,
      [companyUuid, uuid],
    );
    return pessoa ?? null;
  }

  async listarImoveis(companyUuid: string, filtro: ListarImoveisFiltro): Promise<{ data: ImovelListaItem[]; total: number }> {
    const valores: unknown[] = [companyUuid];
    let where = `i.deleted_at IS NULL AND i.company_uuid = $1`;

    if (filtro.proprietarioUuid) {
      valores.push(filtro.proprietarioUuid);
      where += ` AND i.proprietario_uuid = $${valores.length}`;
    }
    if (filtro.situacao) {
      valores.push(filtro.situacao);
      where += ` AND i.situacao = $${valores.length}`;
    }
    const busca = filtro.busca?.trim();
    if (busca) {
      valores.push(`%${busca.replace(/[\\%_]/g, "\\$&")}%`);
      const n = `$${valores.length}`;
      where += ` AND (i.identificacao ILIKE ${n} OR i.endereco_logradouro ILIKE ${n} OR i.matricula ILIKE ${n} OR p.nome ILIKE ${n})`;
    }

    const from = `FROM imovel_imoveis i JOIN imovel_pessoas p ON p.uuid = i.proprietario_uuid`;
    const [{ total }] = await this.connections.database.query(`SELECT COUNT(*)::int AS total ${from} WHERE ${where}`, valores);

    const porPagina = Math.max(1, filtro.porPagina);
    const offset = (Math.max(1, filtro.pagina) - 1) * porPagina;
    const data: ImovelListaItem[] = await this.connections.database.query(
      `SELECT ${COLUNAS_IMOVEL}, p.nome AS "proprietarioNome" ${from} WHERE ${where} ORDER BY i.identificacao ASC, i.uuid ASC LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, porPagina, offset],
    );
    return { data, total };
  }

  async buscarImovel(companyUuid: string, uuid: string): Promise<ImovelDetalhe | null> {
    const [imovel]: ImovelListaItem[] = await this.connections.database.query(
      `SELECT ${COLUNAS_IMOVEL}, p.nome AS "proprietarioNome"
       FROM imovel_imoveis i JOIN imovel_pessoas p ON p.uuid = i.proprietario_uuid
       WHERE i.deleted_at IS NULL AND i.company_uuid = $1 AND i.uuid = $2`,
      [companyUuid, uuid],
    );
    if (!imovel) return null;
    const [contratoVigente]: ContratoVigenteResumo[] = await this.connections.database.query(
      `SELECT c.uuid, inq.nome AS "inquilinoNome", c.valor_aluguel::float8 AS "valorAluguel",
              TO_CHAR(c.inicio, 'YYYY-MM-DD') AS inicio, TO_CHAR(c.fim, 'YYYY-MM-DD') AS fim
       FROM imovel_contratos c JOIN imovel_pessoas inq ON inq.uuid = c.inquilino_uuid
       WHERE c.deleted_at IS NULL AND c.company_uuid = $1 AND c.imovel_uuid = $2 AND c.status = 'vigente'
       LIMIT 1`,
      [companyUuid, uuid],
    );
    return { ...imovel, contratoVigente: contratoVigente ?? null };
  }

  async listarContratos(companyUuid: string, filtro: ListarContratosFiltro): Promise<{ data: ContratoItem[]; total: number }> {
    const valores: unknown[] = [companyUuid];
    let where = `c.deleted_at IS NULL AND c.company_uuid = $1`;

    const igual: [string | undefined, string][] = [
      [filtro.proprietarioUuid, "i.proprietario_uuid"],
      [filtro.imovelUuid, "c.imovel_uuid"],
      [filtro.inquilinoUuid, "c.inquilino_uuid"],
      [filtro.status, "c.status"],
    ];
    for (const [valor, coluna] of igual) {
      if (!valor) continue;
      valores.push(valor);
      where += ` AND ${coluna} = $${valores.length}`;
    }
    const busca = filtro.busca?.trim();
    if (busca) {
      valores.push(`%${busca.replace(/[\\%_]/g, "\\$&")}%`);
      const n = `$${valores.length}`;
      where += ` AND (c.numero ILIKE ${n} OR i.identificacao ILIKE ${n} OR inq.nome ILIKE ${n} OR prop.nome ILIKE ${n})`;
    }

    const [{ total }] = await this.connections.database.query(`SELECT COUNT(*)::int AS total ${FROM_CONTRATO} WHERE ${where}`, valores);

    const porPagina = Math.max(1, filtro.porPagina);
    const offset = (Math.max(1, filtro.pagina) - 1) * porPagina;
    const data: ContratoItem[] = await this.connections.database.query(
      `SELECT ${COLUNAS_CONTRATO} ${FROM_CONTRATO} WHERE ${where}
       ORDER BY (c.status = 'vigente') DESC, c.inicio DESC, c.uuid ASC LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, porPagina, offset],
    );
    return { data, total };
  }

  async buscarContrato(companyUuid: string, uuid: string): Promise<ContratoItem | null> {
    const [contrato]: ContratoItem[] = await this.connections.database.query(
      `SELECT ${COLUNAS_CONTRATO} ${FROM_CONTRATO} WHERE c.deleted_at IS NULL AND c.company_uuid = $1 AND c.uuid = $2`,
      [companyUuid, uuid],
    );
    return contrato ?? null;
  }

  /** Multa rescisória sugerida para rescindir o contrato em `data` ('YYYY-MM-DD'); null se não existe nesta empresa. */
  async calcularMultaRescisoria(companyUuid: string, uuid: string, data: string): Promise<CalculoMultaRescisoria | null> {
    const contrato = await this.buscarContrato(companyUuid, uuid);
    return contrato ? calcularMultaRescisoria(contrato, data) : null;
  }

  /** Histórico do contrato, mais recente primeiro; null se o contrato não existe nesta empresa. */
  async listarEventosContrato(companyUuid: string, contratoUuid: string): Promise<ContratoEventoItem[] | null> {
    const [contrato] = await this.connections.database.query(
      `SELECT 1 FROM imovel_contratos WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2`,
      [companyUuid, contratoUuid],
    );
    if (!contrato) return null;
    return this.connections.database.query(
      `SELECT
         e.uuid,
         e.contrato_uuid AS "contratoUuid",
         e.tipo,
         TO_CHAR(e.data, 'YYYY-MM-DD') AS data,
         e.descricao,
         e.valor_anterior::float8 AS "valorAnterior",
         e.valor_novo::float8 AS "valorNovo",
         e.percentual::float8 AS percentual,
         e.multa_valor::float8 AS "multaValor",
         TO_CHAR(e.fim_anterior, 'YYYY-MM-DD') AS "fimAnterior",
         TO_CHAR(e.fim_novo, 'YYYY-MM-DD') AS "fimNovo",
         e.criado_por_uuid AS "criadoPorUuid",
         u.name AS "criadoPorNome",
         e.created_at AS "createdAt"
       FROM imovel_contrato_eventos e
       LEFT JOIN auth_users u ON u.uuid = e.criado_por_uuid
       WHERE e.deleted_at IS NULL AND e.company_uuid = $1 AND e.contrato_uuid = $2
       ORDER BY e.data DESC, e.created_at DESC, e.uuid DESC`,
      [companyUuid, contratoUuid],
    );
  }

  /** Vencimentos, reajustes do mês e imóveis livres. `hoje` é 'YYYY-MM-DD'; toda a aritmética de datas é feita no SQL. */
  async painel(companyUuid: string, hoje: string): Promise<PainelImoveis> {
    const colunas = `
      c.uuid,
      i.identificacao AS "imovelIdentificacao",
      prop.nome AS "proprietarioNome",
      inq.nome AS "inquilinoNome",
      c.valor_aluguel::float8 AS "valorAluguel",
      TO_CHAR(c.fim, 'YYYY-MM-DD') AS fim,
      c.indice_reajuste AS "indiceReajuste",
      c.mes_reajuste AS "mesReajuste"`;
    const baseVigentes = `${FROM_CONTRATO} WHERE c.deleted_at IS NULL AND c.company_uuid = $1 AND c.status = 'vigente'`;
    const porFim = `ORDER BY c.fim ASC, i.identificacao ASC, c.uuid ASC`;
    const faixa = (filtro: string): Promise<ContratoResumo[]> =>
      this.connections.database.query(`SELECT ${colunas} ${baseVigentes} AND ${filtro} ${porFim}`, [companyUuid, hoje]);

    const [vencidos, vence0a30, vence31a60, vence61a90, reajustesMes, imoveisLivres] = await Promise.all([
      faixa(`c.fim < $2::date`),
      faixa(`c.fim BETWEEN $2::date AND $2::date + 30`),
      faixa(`c.fim BETWEEN $2::date + 31 AND $2::date + 60`),
      faixa(`c.fim BETWEEN $2::date + 61 AND $2::date + 90`),
      this.connections.database.query(
        `SELECT ${colunas} ${baseVigentes}
           AND c.indice_reajuste <> 'nenhum'
           AND c.mes_reajuste = EXTRACT(MONTH FROM $2::date)
           AND c.inicio < date_trunc('month', $2::date)
           AND NOT EXISTS (
             SELECT 1 FROM imovel_contrato_eventos e
             WHERE e.contrato_uuid = c.uuid AND e.tipo = 'reajuste' AND e.deleted_at IS NULL
               AND e.data >= date_trunc('month', $2::date) - INTERVAL '11 months'
           )
         ORDER BY i.identificacao ASC, c.uuid ASC`,
        [companyUuid, hoje],
      ),
      this.connections.database.query(
        `SELECT i.uuid, i.identificacao, p.nome AS "proprietarioNome"
         FROM imovel_imoveis i JOIN imovel_pessoas p ON p.uuid = i.proprietario_uuid
         WHERE i.deleted_at IS NULL AND i.company_uuid = $1 AND i.situacao = 'livre'
         ORDER BY i.identificacao ASC, i.uuid ASC`,
        [companyUuid],
      ),
    ]);
    const [{ total: contasVencidas }] = await this.connections.database.query(
      `SELECT COUNT(*)::int AS total FROM imovel_contas
       WHERE deleted_at IS NULL AND company_uuid = $1 AND pago_em IS NULL AND vencimento < $2::date`,
      [companyUuid, hoje],
    );
    const [atrasados] = await this.connections.database.query(
      `SELECT COUNT(*)::int AS quantidade, COALESCE(SUM(valor), 0)::float8 AS total FROM imovel_alugueis
       WHERE deleted_at IS NULL AND company_uuid = $1 AND pago_em IS NULL AND vencimento < $2::date`,
      [companyUuid, hoje],
    );
    const [pendentes] = await this.connections.database.query(
      `SELECT TO_CHAR(date_trunc('month', $2::date), 'YYYY-MM-DD') AS "mesVencimento", COUNT(c.uuid)::int AS quantidade
       FROM imovel_contratos c
       WHERE c.deleted_at IS NULL AND c.company_uuid = $1 AND c.status = 'vigente'
         AND (date_trunc('month', $2::date) - CASE WHEN c.vencimento_competencia = 'mes_seguinte' THEN INTERVAL '1 month' ELSE INTERVAL '0 month' END)::date
             >= date_trunc('month', c.inicio)::date
         AND NOT EXISTS (
           SELECT 1 FROM imovel_alugueis a
           WHERE a.contrato_uuid = c.uuid AND a.deleted_at IS NULL
             AND a.competencia = (date_trunc('month', $2::date) - CASE WHEN c.vencimento_competencia = 'mes_seguinte' THEN INTERVAL '1 month' ELSE INTERVAL '0 month' END)::date
         )`,
      [companyUuid, hoje],
    );
    const [docs] = await this.connections.database.query(
      `SELECT COUNT(*) FILTER (WHERE ${situacaoDocumentoSql("$2")} = 'vencido')::int AS vencidos,
              COUNT(*) FILTER (WHERE ${situacaoDocumentoSql("$2")} = 'vence_em_breve')::int AS vencendo
       ${FROM_DOCUMENTO} WHERE d.deleted_at IS NULL AND d.company_uuid = $1`,
      [companyUuid, hoje],
    );
    return {
      vencidos,
      vence0a30,
      vence31a60,
      vence61a90,
      reajustesMes,
      imoveisLivres,
      contasVencidas,
      alugueisAtrasados: { quantidade: atrasados.quantidade, total: atrasados.total },
      lancamentosPendentes: { mesVencimento: pendentes.mesVencimento, quantidade: pendentes.quantidade },
      documentosVencidos: docs.vencidos,
      documentosVencendo: docs.vencendo,
    };
  }

  /** Monta o WHERE dos aluguéis; `$2` é sempre `hoje`. */
  private filtrarAlugueis(
    companyUuid: string,
    hoje: string,
    filtro: Omit<ListarAlugueisFiltro, "pagina" | "porPagina" | "ordem">,
  ): { where: string; valores: unknown[] } {
    const valores: unknown[] = [companyUuid, hoje];
    // `$2::date IS NOT NULL` mantém o parâmetro `hoje` sempre referenciado (o Postgres exige todos os parâmetros usados).
    let where = `a.deleted_at IS NULL AND a.company_uuid = $1 AND $2::date IS NOT NULL`;
    const igual: [string | undefined, string][] = [
      [filtro.contratoUuid, "a.contrato_uuid"],
      [filtro.inquilinoUuid, "c.inquilino_uuid"],
      [filtro.imovelUuid, "c.imovel_uuid"],
      [filtro.proprietarioUuid, "i.proprietario_uuid"],
    ];
    for (const [valor, coluna] of igual) {
      if (!valor) continue;
      valores.push(valor);
      where += ` AND ${coluna} = $${valores.length}`;
    }
    if (filtro.situacao === "pago") where += ` AND a.pago_em IS NOT NULL`;
    if (filtro.situacao === "atrasado") where += ` AND a.pago_em IS NULL AND a.vencimento < $2::date`;
    if (filtro.situacao === "a_vencer") where += ` AND a.pago_em IS NULL AND a.vencimento >= $2::date`;
    if (filtro.competencia) {
      valores.push(filtro.competencia.length === 7 ? `${filtro.competencia}-01` : filtro.competencia);
      where += ` AND a.competencia = $${valores.length}::date`;
    }
    if (filtro.vencimentoDe) {
      valores.push(filtro.vencimentoDe);
      where += ` AND a.vencimento >= $${valores.length}::date`;
    }
    if (filtro.vencimentoAte) {
      valores.push(filtro.vencimentoAte);
      where += ` AND a.vencimento <= $${valores.length}::date`;
    }
    const busca = filtro.busca?.trim();
    if (busca) {
      valores.push(`%${busca.replace(/[\\%_]/g, "\\$&")}%`);
      const n = `$${valores.length}`;
      where += ` AND (inq.nome ILIKE ${n} OR i.identificacao ILIKE ${n} OR c.numero ILIKE ${n})`;
    }
    return { where, valores };
  }

  async listarAlugueis(
    companyUuid: string,
    filtro: ListarAlugueisFiltro,
    hoje: string,
  ): Promise<{ data: AluguelItem[]; total: number; totalValor: number; totalPago: number; totalAtualizadoEmAberto: number }> {
    const { where, valores } = this.filtrarAlugueis(companyUuid, hoje, filtro);

    const [meta] = await this.connections.database.query(
      `SELECT COUNT(*)::int AS total, COALESCE(SUM(a.valor), 0)::float8 AS "totalValor", COALESCE(SUM(a.valor_pago), 0)::float8 AS "totalPago"
       ${FROM_ALUGUEL} WHERE ${where}`,
      valores,
    );
    const abertos: AluguelBruto[] = await this.connections.database.query(
      `SELECT a.valor::float8 AS valor, TO_CHAR(a.vencimento, 'YYYY-MM-DD') AS vencimento, a.multa_atraso_pct::float8 AS "multaAtrasoPct",
              a.juros_mes_pct::float8 AS "jurosMesPct", a.desconto_pontualidade_pct::float8 AS "descontoPontualidadePct",
              a.desconto_pontualidade_tipo AS "descontoPontualidadeTipo", a.desconto_pontualidade_valor::float8 AS "descontoPontualidadeValor"
       ${FROM_ALUGUEL} WHERE ${where} AND a.pago_em IS NULL`,
      valores,
    );
    const totalAtualizadoEmAberto =
      Math.round(abertos.reduce((soma, a) => soma + calcularBaixa(a, hoje).valorPago * 100, 0)) / 100;

    const porPagina = Math.max(1, filtro.porPagina);
    const offset = (Math.max(1, filtro.pagina) - 1) * porPagina;
    const linhas: AluguelBruto[] = await this.connections.database.query(
      `SELECT ${COLUNAS_ALUGUEL} ${FROM_ALUGUEL} WHERE ${where}
       ORDER BY ${filtro.ordem === "recentes" ? "a.competencia DESC, a.uuid DESC" : "a.vencimento ASC, i.identificacao ASC, a.uuid ASC"} LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, porPagina, offset],
    );
    return {
      data: linhas.map((l) => completarAluguel(l, hoje)),
      total: meta.total,
      totalValor: meta.totalValor,
      totalPago: meta.totalPago,
      totalAtualizadoEmAberto,
    };
  }

  async buscarAluguel(companyUuid: string, uuid: string, hoje: string): Promise<AluguelItem | null> {
    const [linha]: AluguelBruto[] = await this.connections.database.query(
      `SELECT ${COLUNAS_ALUGUEL} ${FROM_ALUGUEL} WHERE a.deleted_at IS NULL AND a.company_uuid = $1 AND a.uuid = $2`,
      [companyUuid, uuid],
    );
    return linha ? completarAluguel(linha, hoje) : null;
  }

  /** Aluguéis em aberto e vencidos agrupados por inquilino, do vencimento mais antigo para o mais novo. */
  async alugueisAtrasados(
    companyUuid: string,
    hoje: string,
    filtro: { proprietarioUuid?: string; imovelUuid?: string },
  ): Promise<AtrasadoPorInquilino[]> {
    const { where, valores } = this.filtrarAlugueis(companyUuid, hoje, { ...filtro, situacao: "atrasado" });
    const linhas: AluguelBruto[] = await this.connections.database.query(
      `SELECT ${COLUNAS_ALUGUEL} ${FROM_ALUGUEL} WHERE ${where} ORDER BY a.vencimento ASC, i.identificacao ASC, a.uuid ASC`,
      valores,
    );
    const grupos = new Map<string, AtrasadoPorInquilino>();
    for (const l of linhas) {
      const item = completarAluguel(l, hoje);
      let g = grupos.get(item.inquilinoUuid);
      if (!g) {
        g = {
          inquilinoUuid: item.inquilinoUuid,
          inquilinoNome: item.inquilinoNome,
          imoveis: [],
          quantidade: 0,
          somaValor: 0,
          somaAtualizado: 0,
          vencimentoMaisAntigo: item.vencimento,
        };
        grupos.set(item.inquilinoUuid, g);
      }
      if (!g.imoveis.includes(item.imovelIdentificacao)) g.imoveis.push(item.imovelIdentificacao);
      g.quantidade += 1;
      g.somaValor = Math.round((g.somaValor + item.valor) * 100) / 100;
      g.somaAtualizado = Math.round((g.somaAtualizado + item.valorAtualizado) * 100) / 100;
    }
    return [...grupos.values()].sort(
      (a, b) => a.vencimentoMaisAntigo.localeCompare(b.vencimentoMaisAntigo) || a.inquilinoNome.localeCompare(b.inquilinoNome),
    );
  }

  async listarContas(
    companyUuid: string,
    filtro: ListarContasFiltro,
    hoje: string,
  ): Promise<{ data: ContaItem[]; total: number; totalValor: number; totalPago: number }> {
    const valores: unknown[] = [companyUuid, hoje];
    // `$2::date IS NOT NULL` mantém o parâmetro `hoje` referenciado também na contagem (o Postgres exige todos os parâmetros usados).
    let where = `ct.deleted_at IS NULL AND ct.company_uuid = $1 AND $2::date IS NOT NULL`;

    const igual: [string | undefined, string][] = [
      [filtro.tipo, "ct.tipo"],
      [filtro.categoria, "ct.categoria"],
      [filtro.proprietarioUuid, "ct.proprietario_uuid"],
      [filtro.imovelUuid, "ct.imovel_uuid"],
      [filtro.contratoUuid, "ct.contrato_uuid"],
      [filtro.responsavel, "ct.responsavel"],
    ];
    for (const [valor, coluna] of igual) {
      if (!valor) continue;
      valores.push(valor);
      where += ` AND ${coluna} = $${valores.length}`;
    }
    if (filtro.situacao) {
      valores.push(filtro.situacao);
      where += ` AND ${situacaoSql("$2")} = $${valores.length}`;
    }
    if (filtro.vencimentoDe) {
      valores.push(filtro.vencimentoDe);
      where += ` AND ct.vencimento >= $${valores.length}::date`;
    }
    if (filtro.vencimentoAte) {
      valores.push(filtro.vencimentoAte);
      where += ` AND ct.vencimento <= $${valores.length}::date`;
    }
    const busca = filtro.busca?.trim();
    if (busca) {
      valores.push(`%${busca.replace(/[\\%_]/g, "\\$&")}%`);
      const n = `$${valores.length}`;
      where += ` AND (ct.descricao ILIKE ${n} OR ct.fornecedor ILIKE ${n} OR ct.documento_numero ILIKE ${n})`;
    }

    const [meta] = await this.connections.database.query(
      `SELECT COUNT(*)::int AS total, COALESCE(SUM(ct.valor), 0)::float8 AS "totalValor", COALESCE(SUM(ct.valor_pago), 0)::float8 AS "totalPago"
       ${FROM_CONTA} WHERE ${where}`,
      valores,
    );

    const porPagina = Math.max(1, filtro.porPagina);
    const offset = (Math.max(1, filtro.pagina) - 1) * porPagina;
    const data: ContaItem[] = await this.connections.database.query(
      `SELECT ${colunasConta("$2")} ${FROM_CONTA} WHERE ${where}
       ORDER BY ct.vencimento ASC, ct.created_at ASC, ct.uuid ASC LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, porPagina, offset],
    );
    return { data, total: meta.total, totalValor: meta.totalValor, totalPago: meta.totalPago };
  }

  async buscarConta(
    companyUuid: string,
    uuid: string,
    hoje: string,
  ): Promise<
    (ContaItem & { anexos: ContaAnexoItem[]; parcelas: { uuid: string; parcelaNumero: number; vencimento: string; situacao: ContaSituacao }[] }) | null
  > {
    const [conta]: ContaItem[] = await this.connections.database.query(
      `SELECT ${colunasConta("$3")} ${FROM_CONTA} WHERE ct.deleted_at IS NULL AND ct.company_uuid = $1 AND ct.uuid = $2`,
      [companyUuid, uuid, hoje],
    );
    if (!conta) return null;
    const anexos: ContaAnexoItem[] = await this.connections.database.query(
      `SELECT uuid, tipo, nome_arquivo AS "nomeArquivo", content_type AS "contentType", tamanho, created_at AS "createdAt"
       FROM imovel_conta_anexos
       WHERE deleted_at IS NULL AND company_uuid = $1 AND conta_uuid = $2
       ORDER BY created_at ASC, uuid ASC`,
      [companyUuid, uuid],
    );
    const parcelas = conta.grupoUuid
      ? await this.connections.database.query(
          `SELECT ct.uuid, ct.parcela_numero AS "parcelaNumero", TO_CHAR(ct.vencimento, 'YYYY-MM-DD') AS vencimento, ${situacaoSql("$4")} AS situacao
           FROM imovel_contas ct
           WHERE ct.deleted_at IS NULL AND ct.company_uuid = $1 AND ct.grupo_uuid = $2 AND ct.uuid <> $3
           ORDER BY ct.parcela_numero ASC, ct.uuid ASC`,
          [companyUuid, conta.grupoUuid, uuid, hoje],
        )
      : [];
    return { ...conta, anexos, parcelas };
  }

  async listarDocumentos(
    companyUuid: string,
    filtro: ListarDocumentosFiltro,
    hoje: string,
  ): Promise<{ data: DocumentoItem[]; total: number; vencidos: number; vencendo: number }> {
    const valores: unknown[] = [companyUuid, hoje];
    // `$2::date IS NOT NULL` mantém o parâmetro `hoje` referenciado também na contagem (o Postgres exige todos os parâmetros usados).
    let where = `d.deleted_at IS NULL AND d.company_uuid = $1 AND $2::date IS NOT NULL`;

    if (filtro.imovelUuid) {
      valores.push(filtro.imovelUuid);
      where += ` AND d.imovel_uuid = $${valores.length}`;
    }
    if (filtro.pessoaUuid) {
      valores.push(filtro.pessoaUuid);
      where += ` AND d.pessoa_uuid = $${valores.length}`;
    }
    if (filtro.contratoUuid) {
      valores.push(filtro.contratoUuid);
      where += ` AND d.contrato_uuid = $${valores.length}`;
    }
    if (filtro.proprietarioUuid) {
      valores.push(filtro.proprietarioUuid);
      where += ` AND (d.pessoa_uuid = $${valores.length} OR i.proprietario_uuid = $${valores.length})`;
    }
    if (filtro.situacao) {
      valores.push(filtro.situacao);
      where += ` AND ${situacaoDocumentoSql("$2")} = $${valores.length}`;
    }
    const busca = filtro.busca?.trim();
    if (busca) {
      valores.push(`%${busca.replace(/[\\%_]/g, "\\$&")}%`);
      const n = `$${valores.length}`;
      where += ` AND (d.nome ILIKE ${n} OR i.identificacao ILIKE ${n} OR pes.nome ILIKE ${n} OR c.numero ILIKE ${n} OR inq.nome ILIKE ${n})`;
    }

    const [meta] = await this.connections.database.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE ${situacaoDocumentoSql("$2")} = 'vencido')::int AS vencidos,
              COUNT(*) FILTER (WHERE ${situacaoDocumentoSql("$2")} = 'vence_em_breve')::int AS vencendo
       ${FROM_DOCUMENTO} WHERE ${where}`,
      valores,
    );

    const porPagina = Math.max(1, filtro.porPagina);
    const offset = (Math.max(1, filtro.pagina) - 1) * porPagina;
    const data: DocumentoItem[] = await this.connections.database.query(
      `SELECT ${colunasDocumento("$2")} ${FROM_DOCUMENTO} WHERE ${where}
       ORDER BY (${situacaoDocumentoSql("$2")} = 'vencido') DESC, v.validade ASC NULLS LAST, d.nome ASC, d.uuid ASC
       LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, porPagina, offset],
    );
    return { data, total: meta.total, vencidos: meta.vencidos, vencendo: meta.vencendo };
  }

  async buscarDocumento(companyUuid: string, uuid: string, hoje: string): Promise<(DocumentoItem & { historico: DocumentoVersaoItem[] }) | null> {
    const [documento]: DocumentoItem[] = await this.connections.database.query(
      `SELECT ${colunasDocumento("$3")} ${FROM_DOCUMENTO} WHERE d.deleted_at IS NULL AND d.company_uuid = $1 AND d.uuid = $2`,
      [companyUuid, uuid, hoje],
    );
    if (!documento) return null;
    const historico: DocumentoVersaoItem[] = await this.connections.database.query(
      `SELECT vv.uuid, TO_CHAR(vv.validade, 'YYYY-MM-DD') AS validade, vv.nome_arquivo AS "nomeArquivo", vv.content_type AS "contentType",
              vv.tamanho, vv.created_at AS "enviadoEm", u.name AS "enviadoPorNome"
       FROM imovel_documento_versoes vv
       LEFT JOIN auth_users u ON u.uuid = vv.enviado_por_uuid
       WHERE vv.deleted_at IS NULL AND vv.company_uuid = $1 AND vv.documento_uuid = $2
       ORDER BY vv.created_at DESC, vv.uuid DESC`,
      [companyUuid, uuid],
    );
    return { ...documento, historico };
  }

  /** Nomes de documento já usados na empresa, mais frequentes primeiro (até 50), para sugestão no formulário. */
  async nomesDocumentos(companyUuid: string): Promise<string[]> {
    const linhas: { nome: string }[] = await this.connections.database.query(
      `SELECT nome FROM imovel_documentos WHERE deleted_at IS NULL AND company_uuid = $1
       GROUP BY nome ORDER BY COUNT(*) DESC, nome ASC LIMIT 50`,
      [companyUuid],
    );
    return linhas.map((l) => l.nome);
  }

  /** Contas não pagas em três faixas que não se sobrepõem: vencidas, hoje..hoje+6 e hoje+7..hoje+29. */
  async agendaContas(
    companyUuid: string,
    hoje: string,
    filtro: { proprietarioUuid?: string; imovelUuid?: string; tipo?: ContaTipo },
  ): Promise<AgendaContas> {
    const valores: unknown[] = [companyUuid, hoje];
    let base = `ct.deleted_at IS NULL AND ct.company_uuid = $1 AND ct.pago_em IS NULL`;
    const igual: [string | undefined, string][] = [
      [filtro.proprietarioUuid, "ct.proprietario_uuid"],
      [filtro.imovelUuid, "ct.imovel_uuid"],
      [filtro.tipo, "ct.tipo"],
    ];
    for (const [valor, coluna] of igual) {
      if (!valor) continue;
      valores.push(valor);
      base += ` AND ${coluna} = $${valores.length}`;
    }
    const grupo = async (faixa: string): Promise<GrupoAgenda> => {
      const where = `${base} AND ${faixa}`;
      const [meta] = await this.connections.database.query(
        `SELECT COUNT(*)::int AS total, COALESCE(SUM(ct.valor), 0)::float8 AS soma ${FROM_CONTA} WHERE ${where}`,
        valores,
      );
      const contas: ContaItem[] = await this.connections.database.query(
        `SELECT ${colunasConta("$2")} ${FROM_CONTA} WHERE ${where} ORDER BY ct.vencimento ASC, ct.created_at ASC, ct.uuid ASC LIMIT 50`,
        valores,
      );
      return { total: meta.total, soma: meta.soma, contas };
    };
    const [vencidas, proximos7, proximos30] = await Promise.all([
      grupo(`ct.vencimento < $2::date`),
      grupo(`ct.vencimento >= $2::date AND ct.vencimento <= $2::date + 6`),
      grupo(`ct.vencimento >= $2::date + 7 AND ct.vencimento <= $2::date + 29`),
    ]);
    return { vencidas, proximos7, proximos30 };
  }
}
