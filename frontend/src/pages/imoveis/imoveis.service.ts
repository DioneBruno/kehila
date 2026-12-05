import { useQuasar } from "quasar";
import type {
  AgendaFiltro,
  Conta,
  ContaAnexoTipo,
  ContaEditavelInput,
  ContaEsfera,
  ContaHttp,
  ContaInput,
  ContaResponsavel,
  ContaSituacao,
  ContaTipo,
  GerarParcelasInput,
  ListarContasFiltro,
} from "src/@modules/imoveis/conta.http";
import type {
  AluguelEditavelInput,
  AluguelHttp,
  AluguelSituacao,
  AtrasadosFiltro,
  BaixaInput,
  FormaPagamento,
  ListarAlugueisFiltro,
} from "src/@modules/imoveis/aluguel.http";
import type {
  ContratoEditavelInput,
  ContratoEventoInput,
  ContratoEventoTipo,
  ContratoHttp,
  ContratoInput,
  ContratoStatus,
  GarantiaTipo,
  IndiceReajuste,
  ListarContratosFiltro,
  ReajusteInput,
  VencimentoCompetencia,
  MultaRescisoriaTipo,
} from "src/@modules/imoveis/contrato.http";
import type {
  Documento,
  DocumentoEditavelInput,
  DocumentoHttp,
  DocumentoInput,
  DocumentoSituacao,
  ListarDocumentosFiltro,
} from "src/@modules/imoveis/documento.http";
import type { PainelHttp } from "src/@modules/imoveis/painel.http";
import type {
  ImovelHttp,
  ImovelInput,
  ImovelSituacao,
  ListarImoveisFiltro,
} from "src/@modules/imoveis/imovel.http";
import type {
  ListarPessoasFiltro,
  PessoaHttp,
  PessoaInput,
  PessoaPapel,
  PessoaTipo,
} from "src/@modules/imoveis/pessoa.http";
import { MessageConfirmationService } from "src/shared/message.service";
import { inject } from "vue";
import { useRouter } from "vue-router";

type Opcao<T extends string> = { value: T; label: string; color?: string };

export const PESSOA_TIPOS: Opcao<PessoaTipo>[] = [
  { value: "PF", label: "Pessoa física" },
  { value: "PJ", label: "Pessoa jurídica" },
];

export const PAPEIS: Opcao<PessoaPapel>[] = [
  { value: "proprietario", label: "Proprietário" },
  { value: "inquilino", label: "Inquilino" },
  { value: "fiador", label: "Fiador" },
];

export const IMOVEL_TIPOS: Opcao<
  "casa" | "apartamento" | "sala_comercial" | "loja" | "galpao" | "terreno" | "outro"
>[] = [
  { value: "casa", label: "Casa" },
  { value: "apartamento", label: "Apartamento" },
  { value: "sala_comercial", label: "Sala comercial" },
  { value: "loja", label: "Loja" },
  { value: "galpao", label: "Galpão" },
  { value: "terreno", label: "Terreno" },
  { value: "outro", label: "Outro" },
];

export const IMOVEL_FINALIDADES: Opcao<"residencial" | "comercial">[] = [
  { value: "residencial", label: "Residencial" },
  { value: "comercial", label: "Comercial" },
];

export const IMOVEL_SITUACOES: Opcao<ImovelSituacao>[] = [
  { value: "livre", label: "Livre", color: "positive" },
  { value: "alugado", label: "Alugado", color: "primary" },
  { value: "reforma", label: "Em reforma", color: "orange-8" },
  { value: "inativo", label: "Inativo", color: "grey-6" },
];

export const INDICES_REAJUSTE: Opcao<IndiceReajuste>[] = [
  { value: "IGPM", label: "IGP-M" },
  { value: "IPCA", label: "IPCA" },
  { value: "INPC", label: "INPC" },
  { value: "IGPDI", label: "IGP-DI" },
  { value: "nenhum", label: "Sem reajuste" },
];

export const GARANTIA_TIPOS: Opcao<GarantiaTipo>[] = [
  { value: "fiador", label: "Fiador" },
  { value: "caucao", label: "Caução" },
  { value: "seguro_fianca", label: "Seguro fiança" },
  { value: "titulo_capitalizacao", label: "Título de capitalização" },
  { value: "nenhuma", label: "Nenhuma" },
];

export const CONTRATO_STATUS: Opcao<ContratoStatus>[] = [
  { value: "vigente", label: "Vigente", color: "positive" },
  { value: "encerrado", label: "Encerrado", color: "grey-6" },
  { value: "rescindido", label: "Rescindido", color: "negative" },
];

export const EVENTO_TIPOS: Opcao<ContratoEventoTipo>[] = [
  { value: "renovacao", label: "Renovação", color: "primary" },
  { value: "aditivo", label: "Aditivo", color: "blue-6" },
  { value: "encerramento", label: "Encerramento", color: "grey-7" },
  { value: "rescisao", label: "Rescisão", color: "negative" },
  { value: "reajuste", label: "Reajuste", color: "teal" },
];

export const FORMAS_PAGAMENTO: Opcao<FormaPagamento>[] = [
  { value: "dinheiro", label: "Dinheiro" },
  { value: "boleto", label: "Boleto" },
  { value: "pix", label: "Pix" },
  { value: "transferencia", label: "Transferência" },
  { value: "deposito", label: "Depósito" },
];

export const ALUGUEL_SITUACOES: Opcao<AluguelSituacao>[] = [
  { value: "a_vencer", label: "A vencer", color: "primary" },
  { value: "atrasado", label: "Atrasado", color: "negative" },
  { value: "pago", label: "Pago", color: "positive" },
];

export const VENCIMENTOS_COMPETENCIA: Opcao<VencimentoCompetencia>[] = [
  { value: "mesmo_mes", label: "No mesmo mês de uso" },
  { value: "mes_seguinte", label: "No mês seguinte ao uso (aluguel vencido)" },
];

/** "nenhuma" só existe no formulário; vai para a API como null. */
export const MULTA_RESCISORIA_TIPOS: Opcao<MultaRescisoriaTipo | "nenhuma">[] = [
  { value: "nenhuma", label: "Sem multa rescisória" },
  { value: "meses", label: "Meses de aluguel (proporcional)" },
  { value: "percentual", label: "% sobre os aluguéis em aberto" },
];

export const CONTA_TIPOS: Opcao<ContaTipo>[] = [
  { value: "encargo", label: "Encargo" },
  { value: "despesa", label: "Despesa" },
  { value: "guia", label: "Guia de imposto" },
];

export const CATEGORIAS_POR_TIPO: Record<ContaTipo, Opcao<string>[]> = {
  encargo: [
    { value: "iptu", label: "IPTU" },
    { value: "taxa_lixo", label: "Taxa de lixo" },
    { value: "taxa_municipal", label: "Taxa municipal" },
    { value: "condominio", label: "Condomínio" },
    { value: "agua", label: "Água" },
    { value: "energia", label: "Energia" },
    { value: "gas", label: "Gás" },
    { value: "seguro", label: "Seguro" },
    { value: "outros", label: "Outros" },
  ],
  despesa: [
    { value: "manutencao", label: "Manutenção" },
    { value: "conservacao", label: "Conservação" },
    { value: "reforma", label: "Reforma" },
    { value: "limpeza", label: "Limpeza" },
    { value: "servico", label: "Serviço" },
    { value: "outros", label: "Outros" },
  ],
  guia: [
    { value: "carne_leao", label: "Carnê-leão" },
    { value: "darf", label: "DARF" },
    { value: "das", label: "DAS" },
    { value: "gps", label: "GPS" },
    { value: "iss", label: "ISS" },
    { value: "itbi", label: "ITBI" },
    { value: "itcmd", label: "ITCMD" },
    { value: "outros", label: "Outros" },
  ],
};

export const CONTA_ESFERAS: Opcao<ContaEsfera>[] = [
  { value: "municipal", label: "Municipal" },
  { value: "estadual", label: "Estadual" },
  { value: "federal", label: "Federal" },
];

/** Esfera sugerida ao escolher a categoria de uma guia. */
export const ESFERA_PADRAO_POR_CATEGORIA: Record<string, ContaEsfera> = {
  carne_leao: "federal",
  darf: "federal",
  das: "federal",
  gps: "federal",
  itcmd: "estadual",
  iss: "municipal",
  itbi: "municipal",
};

export const CONTA_RESPONSAVEIS: Opcao<ContaResponsavel>[] = [
  { value: "proprietario", label: "Proprietário" },
  { value: "inquilino", label: "Inquilino" },
];

export const CONTA_SITUACOES: Opcao<ContaSituacao>[] = [
  { value: "a_pagar", label: "A pagar", color: "primary" },
  { value: "vencida", label: "Vencida", color: "negative" },
  { value: "paga", label: "Paga", color: "positive" },
];

export const DOCUMENTO_SITUACOES: Opcao<DocumentoSituacao>[] = [
  { value: "vencido", label: "Vencido", color: "negative" },
  { value: "vence_em_breve", label: "Vence em breve", color: "warning" },
  { value: "em_dia", label: "Em dia", color: "positive" },
  { value: "sem_validade", label: "Sem validade", color: "grey" },
];

function rotulo<T extends string>(opcoes: Opcao<T>[], valor: T | null | undefined) {
  return opcoes.find((o) => o.value === valor)?.label ?? valor ?? "";
}
function cor<T extends string>(opcoes: Opcao<T>[], valor: T | null | undefined) {
  return opcoes.find((o) => o.value === valor)?.color ?? "grey-6";
}

export const labelPessoaTipo = (v: PessoaTipo) => rotulo(PESSOA_TIPOS, v);
export const labelImovelTipo = (v: string) => rotulo(IMOVEL_TIPOS, v as never);
export const labelFinalidade = (v: string) => rotulo(IMOVEL_FINALIDADES, v as never);
export const labelSituacao = (v: ImovelSituacao) => rotulo(IMOVEL_SITUACOES, v);
export const corSituacao = (v: ImovelSituacao) => cor(IMOVEL_SITUACOES, v);
export const labelIndice = (v: IndiceReajuste) => rotulo(INDICES_REAJUSTE, v);
export const labelGarantia = (v: GarantiaTipo) => rotulo(GARANTIA_TIPOS, v);
export const labelStatus = (v: ContratoStatus) => rotulo(CONTRATO_STATUS, v);
export const corStatus = (v: ContratoStatus) => cor(CONTRATO_STATUS, v);
export const labelEvento = (v: ContratoEventoTipo) => rotulo(EVENTO_TIPOS, v);
export const corEvento = (v: ContratoEventoTipo) => cor(EVENTO_TIPOS, v);

export const labelFormaPagamento = (v: FormaPagamento) => rotulo(FORMAS_PAGAMENTO, v);

/** "Pix · Banco do Brasil" (só o que foi informado). */
export const textoPagamento = (a: {
  formaPagamento: FormaPagamento | null;
  localPagamento: string | null;
}) =>
  [a.formaPagamento ? labelFormaPagamento(a.formaPagamento) : null, a.localPagamento]
    .filter(Boolean)
    .join(" · ");

/** Aluguel em aberto com cobrança no financeiro: valor, vencimento e exclusão ficam travados. */
export const financeiroAtivo = (a: { situacao: AluguelSituacao; financeiro: unknown }) =>
  a.situacao !== "pago" && !!a.financeiro;

/** "Pago pelo financeiro", "Boleto emitido" ou "" (sem financeiro). */
export const seloFinanceiro = (a: {
  situacao: AluguelSituacao;
  financeiro: unknown;
  pagoPeloFinanceiro: boolean;
}) => (a.pagoPeloFinanceiro ? "Pago pelo financeiro" : financeiroAtivo(a) ? "Boleto emitido" : "");

export const labelAluguelSituacao = (v: AluguelSituacao) => rotulo(ALUGUEL_SITUACOES, v);
export const corAluguelSituacao = (v: AluguelSituacao) => cor(ALUGUEL_SITUACOES, v);
export const labelVencimentoCompetencia = (v: VencimentoCompetencia) =>
  rotulo(VENCIMENTOS_COMPETENCIA, v);

export const labelSituacaoDocumento = (v: DocumentoSituacao) => rotulo(DOCUMENTO_SITUACOES, v);
export const corSituacaoDocumento = (v: DocumentoSituacao) => cor(DOCUMENTO_SITUACOES, v);

/** "CT-77 - Casa A - Inquilino" (sem o número quando o contrato não tem). */
export const rotuloContrato = (c: {
  numero: string | null;
  imovelIdentificacao: string | null;
  inquilinoNome: string | null;
}) => [c.numero, c.imovelIdentificacao, c.inquilinoNome].filter(Boolean).join(" - ");

/** De quem é o documento, para exibir: "Casa A (imóvel)". */
export function donoDocumento(d: Documento) {
  if (d.donoTipo === "contrato") {
    return `${rotuloContrato({ ...d, numero: d.contratoNumero })} (contrato)`;
  }
  return d.donoTipo === "imovel"
    ? `${d.imovelIdentificacao ?? ""} (imóvel)`
    : `${d.pessoaNome ?? ""} (pessoa)`;
}

/** Dias entre hoje (do navegador) e a validade (AAAA-MM-DD). */
export function diasParaVencer(validade: string) {
  const [a, m, d] = validade.split("-").map(Number) as [number, number, number];
  const agora = new Date();
  const base = Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate());
  return Math.round((Date.UTC(a, m - 1, d) - base) / 86_400_000);
}

/** Situação para exibir: "Vence em 15d" quando vence em breve. */
export function textoSituacaoDocumento(doc: {
  situacao: DocumentoSituacao;
  validade: string | null;
}) {
  if (doc.situacao === "vence_em_breve" && doc.validade) {
    const dias = diasParaVencer(doc.validade);
    return dias <= 0 ? "Vence hoje" : `Vence em ${dias}d`;
  }
  return labelSituacaoDocumento(doc.situacao);
}

export const labelContaTipo = (v: ContaTipo) => rotulo(CONTA_TIPOS, v);
export const labelEsfera = (v: ContaEsfera) => rotulo(CONTA_ESFERAS, v);
export const labelResponsavel = (v: ContaResponsavel) => rotulo(CONTA_RESPONSAVEIS, v);
export const labelContaSituacao = (v: ContaSituacao) => rotulo(CONTA_SITUACOES, v);
export const corContaSituacao = (v: ContaSituacao) => cor(CONTA_SITUACOES, v);

export function labelCategoria(categoria: string) {
  const todas = Object.values(CATEGORIAS_POR_TIPO).flat();
  return todas.find((o) => o.value === categoria)?.label ?? categoria;
}

/** Nome da conta na lista: categoria (ou a descrição, quando for "Outros") + " 3/10" se for parcela. */
export function labelConta(
  c: Pick<Conta, "categoria" | "descricao" | "parcelaNumero" | "parcelaTotal">,
) {
  const base = c.categoria === "outros" && c.descricao ? c.descricao : labelCategoria(c.categoria);
  return c.parcelaNumero && c.parcelaTotal ? `${base} ${c.parcelaNumero}/${c.parcelaTotal}` : base;
}

/** "2026-11-01" -> "11/2026". */
export function labelCompetencia(iso: string | null | undefined) {
  if (!iso) return "-";
  const [ano, mes] = iso.slice(0, 10).split("-");
  return `${mes}/${ano}`;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarMoeda(valor: number | null | undefined) {
  return valor === null || valor === undefined ? "-" : brl.format(valor);
}

/** "2026-03-31" -> "31/03/2026" (sem passar por Date, para não deslocar o dia pelo fuso). */
export function formatarData(iso: string | null | undefined) {
  if (!iso) return "-";
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

/** CPF (11 dígitos) ou CNPJ (14) mascarado; outros tamanhos voltam como vieram. */
export function formatarDocumento(valor: string | null | undefined) {
  if (!valor) return "";
  const d = valor.replace(/\D/g, "");
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14)
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  return valor;
}

export function formatarTelefone(valor: string | null | undefined) {
  if (!valor) return "";
  const d = valor.replace(/\D/g, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return valor;
}

export function enderecoEmLinha(e: {
  enderecoLogradouro: string | null;
  enderecoNumero: string | null;
  enderecoBairro: string | null;
  enderecoCidade: string | null;
  enderecoUf: string | null;
}) {
  const rua = [e.enderecoLogradouro, e.enderecoNumero].filter(Boolean).join(", ");
  const cidade = [e.enderecoCidade, e.enderecoUf].filter(Boolean).join("/");
  return [rua, e.enderecoBairro, cidade].filter(Boolean).join(" - ");
}

/** "2026-03-31T12:00:00Z" -> "31/03/2026 09:00" (hora local). */
export function formatarDataHora(iso: string | null | undefined) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export class ImoveisService {
  private $pessoaHttp = inject("pessoaHttp") as PessoaHttp;
  private $imovelHttp = inject("imovelHttp") as ImovelHttp;
  private $contratoHttp = inject("contratoHttp") as ContratoHttp;
  private $contaHttp = inject("contaHttp") as ContaHttp;
  private $aluguelHttp = inject("aluguelHttp") as AluguelHttp;
  private $documentoHttp = inject("documentoHttp") as DocumentoHttp;
  private $painelHttp = inject("painelHttp") as PainelHttp;
  private $q = useQuasar();
  private $router = useRouter();
  private $confirmacao = new MessageConfirmationService();

  // Erros de requisição já são notificados pelo interceptor do axios: aqui só devolvemos null/false.

  async listarPessoas(filtro: ListarPessoasFiltro) {
    try {
      const response = await this.$pessoaHttp.listar(filtro);
      return { itens: response.data, total: response.meta?.total ?? response.data.length };
    } catch {
      return null;
    }
  }

  async buscarPessoa(uuid: string) {
    try {
      this.$q.loading.show();
      return (await this.$pessoaHttp.buscarPorUuid(uuid)).data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async incluirPessoa(input: PessoaInput, opcoes: { redirecionar?: boolean } = {}) {
    try {
      this.$q.loading.show();
      const response = await this.$pessoaHttp.incluir(input);
      this.$q.notify({ type: "positive", message: "Pessoa cadastrada" });
      if (opcoes.redirecionar ?? true) {
        void this.$router.push({
          name: "imoveis.pessoas.detalhe",
          params: { uuid: response.data.uuid },
        });
      }
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async alterarPessoa(uuid: string, input: Partial<Omit<PessoaInput, "tipo">>) {
    try {
      this.$q.loading.show();
      await this.$pessoaHttp.alterar(uuid, input);
      this.$q.notify({ type: "positive", message: "Alterações salvas" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async deletarPessoa(uuid: string, voltarPara: string) {
    if (!(await this.$confirmacao.execute("Excluir esta pessoa? Esta ação não pode ser desfeita.")))
      return false;
    try {
      this.$q.loading.show();
      await this.$pessoaHttp.deletar(uuid);
      this.$q.notify({ type: "positive", message: "Pessoa excluída" });
      void this.$router.push({ name: voltarPara });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async listarImoveis(filtro: ListarImoveisFiltro) {
    try {
      const response = await this.$imovelHttp.listar(filtro);
      return { itens: response.data, total: response.meta?.total ?? response.data.length };
    } catch {
      return null;
    }
  }

  async buscarImovel(uuid: string) {
    try {
      this.$q.loading.show();
      return (await this.$imovelHttp.buscarPorUuid(uuid)).data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async incluirImovel(input: Omit<ImovelInput, "situacao">) {
    try {
      this.$q.loading.show();
      const response = await this.$imovelHttp.incluir(input);
      this.$q.notify({ type: "positive", message: "Imóvel cadastrado" });
      void this.$router.push({
        name: "imoveis.imoveis.detalhe",
        params: { uuid: response.data.uuid },
      });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async alterarImovel(uuid: string, input: Partial<ImovelInput>) {
    try {
      this.$q.loading.show();
      await this.$imovelHttp.alterar(uuid, input);
      this.$q.notify({ type: "positive", message: "Alterações salvas" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async deletarImovel(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir este imóvel? Esta ação não pode ser desfeita.")))
      return false;
    try {
      this.$q.loading.show();
      await this.$imovelHttp.deletar(uuid);
      this.$q.notify({ type: "positive", message: "Imóvel excluído" });
      void this.$router.push({ name: "imoveis.imoveis" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async confirmar(mensagem: string) {
    return this.$confirmacao.execute(mensagem);
  }

  async listarContratos(filtro: ListarContratosFiltro) {
    try {
      const response = await this.$contratoHttp.listar(filtro);
      return { itens: response.data, total: response.meta?.total ?? response.data.length };
    } catch {
      return null;
    }
  }

  async buscarContrato(uuid: string) {
    try {
      this.$q.loading.show();
      return (await this.$contratoHttp.buscarPorUuid(uuid)).data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async incluirContrato(input: ContratoInput) {
    try {
      this.$q.loading.show();
      const response = await this.$contratoHttp.incluir(input);
      this.$q.notify({ type: "positive", message: "Contrato cadastrado" });
      void this.$router.push({
        name: "imoveis.contratos.detalhe",
        params: { uuid: response.data.uuid },
      });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async alterarContrato(uuid: string, input: ContratoEditavelInput) {
    try {
      this.$q.loading.show();
      await this.$contratoHttp.alterar(uuid, input);
      this.$q.notify({ type: "positive", message: "Alterações salvas" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async listarEventosContrato(uuid: string) {
    try {
      return (await this.$contratoHttp.listarEventos(uuid)).data;
    } catch {
      return null;
    }
  }

  async calcularMultaRescisoria(uuid: string, data: string) {
    try {
      return (await this.$contratoHttp.calcularMultaRescisoria(uuid, data)).data;
    } catch {
      return null;
    }
  }

  async registrarEventoContrato(uuid: string, input: ContratoEventoInput) {
    try {
      this.$q.loading.show();
      await this.$contratoHttp.registrarEvento(uuid, input);
      this.$q.notify({ type: "positive", message: `${labelEvento(input.tipo)} registrada` });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async listarContas(filtro: ListarContasFiltro) {
    try {
      const response = await this.$contaHttp.listar(filtro);
      return {
        itens: response.data,
        total: response.meta?.total ?? response.data.length,
        totalValor: response.meta?.totalValor ?? 0,
        totalPago: response.meta?.totalPago ?? 0,
      };
    } catch {
      return null;
    }
  }

  async buscarConta(uuid: string) {
    try {
      this.$q.loading.show();
      return (await this.$contaHttp.buscar(uuid)).data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async incluirConta(input: ContaInput) {
    try {
      this.$q.loading.show();
      const response = await this.$contaHttp.incluir(input);
      this.$q.notify({ type: "positive", message: "Conta lançada" });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async gerarParcelasConta(input: GerarParcelasInput) {
    try {
      this.$q.loading.show();
      const response = await this.$contaHttp.gerarParcelas(input);
      this.$q.notify({
        type: "positive",
        message: `${response.data.uuids.length} parcelas lançadas`,
      });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async alterarConta(uuid: string, input: ContaEditavelInput) {
    try {
      this.$q.loading.show();
      await this.$contaHttp.alterar(uuid, input);
      this.$q.notify({ type: "positive", message: "Alterações salvas" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async deletarConta(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir esta conta? Esta ação não pode ser desfeita.")))
      return false;
    try {
      this.$q.loading.show();
      await this.$contaHttp.deletar(uuid);
      this.$q.notify({ type: "positive", message: "Conta excluída" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async registrarPagamentoConta(
    uuid: string,
    input: { pagoEm: string; valorPago?: number | null },
  ) {
    try {
      this.$q.loading.show();
      await this.$contaHttp.registrarPagamento(uuid, input);
      this.$q.notify({ type: "positive", message: "Pagamento registrado" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async desfazerPagamentoConta(uuid: string) {
    try {
      this.$q.loading.show();
      await this.$contaHttp.desfazerPagamento(uuid);
      this.$q.notify({ type: "positive", message: "Pagamento desfeito" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async enviarAnexoConta(uuid: string, arquivo: File, tipo: ContaAnexoTipo) {
    try {
      this.$q.loading.show();
      const response = await this.$contaHttp.enviarAnexo(uuid, arquivo, tipo);
      this.$q.notify({ type: "positive", message: "Anexo enviado" });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async urlAnexoConta(uuid: string, anexoUuid: string) {
    try {
      return (await this.$contaHttp.urlAnexo(uuid, anexoUuid)).data;
    } catch {
      return null;
    }
  }

  async removerAnexoConta(uuid: string, anexoUuid: string) {
    if (!(await this.$confirmacao.execute("Remover este anexo? Esta ação não pode ser desfeita.")))
      return false;
    try {
      this.$q.loading.show();
      await this.$contaHttp.removerAnexo(uuid, anexoUuid);
      this.$q.notify({ type: "positive", message: "Anexo removido" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async buscarAgendaContas(filtro: AgendaFiltro = {}) {
    try {
      return (await this.$contaHttp.agenda(filtro)).data;
    } catch {
      return null;
    }
  }

  async reajustarContrato(uuid: string, input: ReajusteInput) {
    try {
      this.$q.loading.show();
      const response = await this.$contratoHttp.reajustar(uuid, input);
      this.$q.notify({
        type: "positive",
        message: `Reajuste aplicado. ${response.data.lancamentosAtualizados} lançamento(s) atualizado(s)`,
      });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async gerarAluguelDoContrato(uuid: string, competencia: string) {
    try {
      this.$q.loading.show();
      const response = await this.$contratoHttp.gerarAluguel(uuid, competencia);
      this.$q.notify({
        type: response.data.criado ? "positive" : "info",
        message: response.data.criado ? "Lançamento gerado" : "Esse lançamento já existia",
      });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async gerarAlugueisAteFimDoContrato(uuid: string) {
    try {
      this.$q.loading.show();
      const { criados, existentes } = (await this.$contratoHttp.gerarAlugueisAteFim(uuid)).data;
      this.$q.notify({
        type: criados ? "positive" : "info",
        message: criados
          ? `${criados} lançamento(s) gerado(s)${existentes ? `; ${existentes} já existia(m)` : ""}`
          : "Todos os lançamentos até o fim do contrato já existiam",
      });
      return { criados, existentes };
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async recalcularAlugueisDoContrato(uuid: string) {
    try {
      this.$q.loading.show();
      const { atualizados, comFinanceiro } = (await this.$contratoHttp.recalcularAlugueis(uuid))
        .data;
      const pulados = comFinanceiro
        ? ` ${comFinanceiro} com financeiro gerado não foi(ram) alterado(s): cancele o financeiro para recalcular.`
        : "";
      this.$q.notify({
        type: atualizados ? "positive" : "info",
        message:
          (atualizados
            ? `${atualizados} lançamento(s) atualizado(s).`
            : "Os lançamentos a vencer já estavam com as regras do contrato.") + pulados,
      });
      return { atualizados };
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async listarAlugueis(filtro: ListarAlugueisFiltro) {
    try {
      const response = await this.$aluguelHttp.listar(filtro);
      return {
        itens: response.data,
        total: response.meta?.total ?? response.data.length,
        meta: response.meta,
      };
    } catch {
      return null;
    }
  }

  async buscarAluguel(uuid: string) {
    try {
      this.$q.loading.show();
      return (await this.$aluguelHttp.buscar(uuid)).data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async gerarAlugueis(mesVencimento: string) {
    try {
      this.$q.loading.show();
      const response = await this.$aluguelHttp.gerar(mesVencimento);
      const { criados, existentes } = response.data;
      this.$q.notify({
        type: "positive",
        message: `${criados} lançamento(s) gerado(s), ${existentes} já existia(m)`,
      });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async alterarAluguel(uuid: string, input: AluguelEditavelInput) {
    try {
      this.$q.loading.show();
      await this.$aluguelHttp.alterar(uuid, input);
      this.$q.notify({ type: "positive", message: "Alterações salvas" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async deletarAluguel(uuid: string) {
    if (
      !(await this.$confirmacao.execute(
        "Excluir este lançamento? Esta ação não pode ser desfeita.",
      ))
    )
      return false;
    try {
      this.$q.loading.show();
      await this.$aluguelHttp.deletar(uuid);
      this.$q.notify({ type: "positive", message: "Lançamento excluído" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async calcularBaixaAluguel(uuid: string, pagoEm: string) {
    try {
      return (await this.$aluguelHttp.calcular(uuid, pagoEm)).data;
    } catch {
      return null;
    }
  }

  async listarLocaisPagamento() {
    try {
      return (await this.$aluguelHttp.locaisPagamento()).data;
    } catch {
      return ["Em espécie"];
    }
  }

  async registrarPagamentoAluguel(uuid: string, input: BaixaInput) {
    try {
      this.$q.loading.show();
      const response = await this.$aluguelHttp.registrarPagamento(uuid, input);
      this.$q.notify({ type: "positive", message: "Pagamento registrado" });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async desfazerPagamentoAluguel(uuid: string) {
    if (!(await this.$confirmacao.execute("Desfazer a baixa deste aluguel?"))) return false;
    try {
      this.$q.loading.show();
      await this.$aluguelHttp.desfazerPagamento(uuid);
      this.$q.notify({ type: "positive", message: "Pagamento desfeito" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  /** Confirma, gera a cobrança com boleto e devolve o link do boleto (null se falhou ou desistiu). */
  async gerarFinanceiroAluguel(uuid: string) {
    if (
      !(await this.$confirmacao.execute(
        "Gerar o financeiro deste aluguel? A cobrança é criada e o boleto é emitido com o vencimento e o valor do aluguel.",
      ))
    )
      return null;
    try {
      this.$q.loading.show();
      const response = await this.$aluguelHttp.gerarFinanceiro(uuid);
      this.$q.notify({ type: "positive", message: "Financeiro gerado e boleto emitido" });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async cancelarFinanceiroAluguel(uuid: string) {
    if (
      !(await this.$confirmacao.execute(
        "Cancelar o financeiro deste aluguel? O boleto é cancelado e a cobrança sai do financeiro.",
      ))
    )
      return false;
    try {
      this.$q.loading.show();
      await this.$aluguelHttp.cancelarFinanceiro(uuid);
      this.$q.notify({ type: "positive", message: "Financeiro cancelado" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async listarAlugueisAtrasados(filtro: AtrasadosFiltro = {}) {
    try {
      return (await this.$aluguelHttp.atrasados(filtro)).data;
    } catch {
      return null;
    }
  }

  async listarDocumentos(filtro: ListarDocumentosFiltro) {
    try {
      const response = await this.$documentoHttp.listar(filtro);
      return {
        itens: response.data,
        total: response.meta?.total ?? response.data.length,
        vencidos: response.meta?.vencidos ?? 0,
        vencendo: response.meta?.vencendo ?? 0,
      };
    } catch {
      return null;
    }
  }

  async buscarDocumento(uuid: string) {
    try {
      this.$q.loading.show();
      return (await this.$documentoHttp.buscar(uuid)).data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async nomesDocumentos() {
    try {
      return (await this.$documentoHttp.nomes()).data;
    } catch {
      return null;
    }
  }

  async incluirDocumento(input: DocumentoInput, arquivo: File) {
    try {
      this.$q.loading.show();
      const response = await this.$documentoHttp.incluir(input, arquivo);
      this.$q.notify({ type: "positive", message: "Documento enviado" });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async alterarDocumento(uuid: string, input: DocumentoEditavelInput) {
    try {
      this.$q.loading.show();
      await this.$documentoHttp.alterar(uuid, input);
      this.$q.notify({ type: "positive", message: "Alterações salvas" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async deletarDocumento(uuid: string) {
    if (
      !(await this.$confirmacao.execute(
        "Excluir este documento e todas as suas versões? Esta ação não pode ser desfeita.",
      ))
    )
      return false;
    try {
      this.$q.loading.show();
      await this.$documentoHttp.deletar(uuid);
      this.$q.notify({ type: "positive", message: "Documento excluído" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async enviarVersaoDocumento(uuid: string, arquivo: File, validade?: string | null) {
    try {
      this.$q.loading.show();
      const response = await this.$documentoHttp.novaVersao(uuid, arquivo, validade);
      this.$q.notify({ type: "positive", message: "Nova versão enviada" });
      return response.data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  async urlVersaoDocumento(uuid: string, versaoUuid: string) {
    try {
      return (await this.$documentoHttp.urlVersao(uuid, versaoUuid)).data;
    } catch {
      return null;
    }
  }

  /** Abre a versão (URL assinada) em nova aba. */
  async abrirVersaoDocumento(uuid: string, versaoUuid: string) {
    // Abre a aba antes do await para o navegador não bloquear o pop-up.
    const aba = window.open("", "_blank");
    const r = await this.urlVersaoDocumento(uuid, versaoUuid);
    if (r?.url && aba) aba.location.href = r.url;
    else aba?.close();
  }

  async removerVersaoDocumento(uuid: string, versaoUuid: string) {
    if (!(await this.$confirmacao.execute("Remover esta versão? Esta ação não pode ser desfeita.")))
      return false;
    try {
      this.$q.loading.show();
      await this.$documentoHttp.removerVersao(uuid, versaoUuid);
      this.$q.notify({ type: "positive", message: "Versão removida" });
      return true;
    } catch {
      return false;
    } finally {
      this.$q.loading.hide();
    }
  }

  async buscarPainel() {
    try {
      this.$q.loading.show();
      return (await this.$painelHttp.buscar()).data;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }
}
