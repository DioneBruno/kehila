import { Agent } from "https";
import { ApiError } from "src/@modules/shared/apiError";
import { ApiSleep } from "src/@modules/shared/apiSleep";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { lerZip } from "./lerZip";

const SICOOB_SANDBOX_URL = "https://sandbox.sicoob.com.br/sicoob/sandbox/cobranca-bancaria/v3";
const SICOOB_PROD_URL = "https://api.sicoob.com.br/cobranca-bancaria/v3";
const SICOOB_TOKEN_URL = "https://auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token";
const SICOOB_ESCOPOS = "boletos_inclusao boletos_consulta boletos_alteracao";

const TIMEOUT_MS = 30000;
export const MODALIDADE_SIMPLES_COM_REGISTRO = 1;
const MOVIMENTO_LIQUIDACAO = 5;
const TENTATIVAS_MOVIMENTACAO = 10;

/** JSON gravado em `financeiro_contas_bancarias.chave_api`. */
type CredenciaisSicoob = {
  clientId: string;
  numeroCliente: number | string;
  /** HOMOLOG: token fixo do sandbox. */
  accessToken?: string;
  /** PROD: certificado A1 e chave privada em PEM (mTLS). */
  certificado?: string;
  chavePrivada?: string;
};

export type ContaSicoob = {
  credenciais: CredenciaisSicoob;
  numeroCliente: number;
  numeroContaCorrente: number;
  producao: boolean;
  /** Boleto híbrido: QR Code Pix no boleto. Só com a liberação da cooperativa. */
  gerarPix: boolean;
};
/** Boleto pago, como vem no arquivo de movimentações. */
export type LiquidacaoSicoob = { seuNumero: string; valorPago: number; dataPagamento: string; dataCreditado: string };

/** No Sicoob a referência do boleto é o nosso número; no Asaas é um id como `pay_123`. */
export function emitidoPeloSicoob(bancoRef: string | null | undefined): boolean {
  return /^-?\d+$/.test(bancoRef ?? "");
}

/** `seuNumero` (até 18 caracteres) do boleto: liga o que volta do Sicoob ao pagamento. */
export function seuNumeroSicoob(pagamentoUuid: string): string {
  return pagamentoUuid.replace(/-/g, "").slice(0, 18);
}

/** https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=cobranca-bancaria-v3 */
export class SicoobClient {
  constructor(
    readonly connectionHub: ConnectionHub,
    readonly esperaMs = 3000,
  ) {}

  async incluirBoleto(conta: ContaSicoob, body: object): Promise<any> {
    return this.chamar("gerar o boleto", async () => {
      const { data } = await this.connectionHub.http.post(`${this.baseUrl(conta)}/boletos`, body, await this.configHttp(conta));
      return data?.resultado;
    });
  }

  async consultarBoleto(conta: ContaSicoob, nossoNumero: string): Promise<any> {
    return this.chamar("consultar o boleto", async () => this.buscarBoleto(conta, nossoNumero, await this.configHttp(conta)));
  }

  /** Consulta antes de baixar: o boleto pode já ter sido pago ou baixado sem o sistema saber. */
  async cancelarBoleto(conta: ContaSicoob, nossoNumero: string, mensagemNaoEmAberto: string): Promise<void> {
    await this.chamar("cancelar o boleto", async () => {
      const config = await this.configHttp(conta);
      const situacao = (await this.buscarBoleto(conta, nossoNumero, config))?.situacaoBoleto;
      if (situacao === "Baixado") return;
      if (situacao !== "Em Aberto") throw new ApiError(mensagemNaoEmAberto, 400);
      await this.connectionHub.http.post(
        `${this.baseUrl(conta)}/boletos/${nossoNumero}/baixar`,
        { numeroCliente: conta.numeroCliente, codigoModalidade: MODALIDADE_SIMPLES_COM_REGISTRO },
        config,
      );
    });
  }

  async buscarPdf(conta: ContaSicoob, nossoNumero: string): Promise<Buffer> {
    const pdf = await this.chamar("abrir o boleto", async () => {
      const { data } = await this.connectionHub.http.get(`${this.baseUrl(conta)}/boletos/segunda-via`, {
        ...(await this.configHttp(conta)),
        params: { ...this.paramsBoleto(conta, nossoNumero), gerarPdf: true },
      });
      return data?.resultado?.pdfBoleto;
    });
    if (!pdf) throw new ApiError("O Sicoob não devolveu o PDF do boleto.", 400);
    return Buffer.from(pdf, "base64");
  }

  /**
   * Boletos pagos no período (no máximo 2 dias, limite da API). O valor pago só existe no arquivo de movimentações,
   * que o Sicoob processa depois de solicitado: devolve null se ele não ficar pronto a tempo. A API responde igual
   * (sem arquivos) enquanto processa e quando não há pagamentos.
   */
  async listarLiquidacoes(conta: ContaSicoob, dataInicial: string, dataFinal: string): Promise<LiquidacaoSicoob[] | null> {
    return this.chamar("consultar os pagamentos", async () => {
      const config = await this.configHttp(conta);
      const url = `${this.baseUrl(conta)}/boletos/movimentacoes`;
      const { numeroCliente } = conta;
      const { data } = await this.connectionHub.http.post(
        url,
        { numeroCliente, tipoMovimento: MOVIMENTO_LIQUIDACAO, dataInicial, dataFinal },
        config,
      );
      const codigoSolicitacao = data?.resultado?.codigoSolicitacao;
      if (!codigoSolicitacao) throw new ApiError("O Sicoob não aceitou a consulta de pagamentos.", 400);

      const idArquivos = await this.aguardarArquivos(url, { numeroCliente, codigoSolicitacao }, config);
      if (!idArquivos) return null;

      const liquidacoes: LiquidacaoSicoob[] = [];
      for (const idArquivo of idArquivos) {
        const download = await this.connectionHub.http.get(`${url}/download`, { ...config, params: { numeroCliente, codigoSolicitacao, idArquivo } });
        for (const arquivo of lerZip(Buffer.from(download.data?.resultado?.arquivo ?? "", "base64"))) {
          liquidacoes.push(...this.lerLiquidacoes(JSON.parse(arquivo.toString("utf8"))));
        }
      }
      return liquidacoes;
    });
  }

  private async aguardarArquivos(url: string, params: object, config: object): Promise<number[] | null> {
    for (let tentativa = 1; tentativa <= TENTATIVAS_MOVIMENTACAO; tentativa++) {
      const { data } = await this.connectionHub.http.get(url, { ...config, params });
      if (data?.resultado?.idArquivos?.length) return data.resultado.idArquivos;
      if (tentativa < TENTATIVAS_MOVIMENTACAO) await ApiSleep.milliseconds(this.esperaMs);
    }
    return null;
  }

  private lerLiquidacoes(registros: any[]): LiquidacaoSicoob[] {
    return registros
      .filter((r) => r.siglaMovimento === "LIQUI" && r.dataLiquidacao && Number(r.valorLiquido) > 0)
      .map((r) => ({
        // O arquivo de exemplo do Sicoob usa `descSeuNumero`; a documentação, `seuNumero`.
        seuNumero: String(r.seuNumero ?? r.descSeuNumero ?? "")
          .trim()
          .toLowerCase(),
        valorPago: Number(r.valorLiquido),
        dataPagamento: String(r.dataLiquidacao).slice(0, 10),
        dataCreditado: String(r.dataPrevisaoCredito ?? r.dataLiquidacao).slice(0, 10),
      }));
  }

  private async buscarBoleto(conta: ContaSicoob, nossoNumero: string, config: object): Promise<any> {
    const { data } = await this.connectionHub.http.get(`${this.baseUrl(conta)}/boletos`, {
      ...config,
      params: this.paramsBoleto(conta, nossoNumero),
    });
    return data?.resultado;
  }

  private paramsBoleto(conta: ContaSicoob, nossoNumero: string) {
    return { numeroCliente: conta.numeroCliente, codigoModalidade: MODALIDADE_SIMPLES_COM_REGISTRO, nossoNumero: Number(nossoNumero) };
  }

  private baseUrl(conta: ContaSicoob): string {
    return conta.producao ? SICOOB_PROD_URL : SICOOB_SANDBOX_URL;
  }

  private async configHttp(conta: ContaSicoob) {
    const { clientId, accessToken, certificado, chavePrivada } = conta.credenciais;
    const headers = { accept: "application/json", "content-type": "application/json", client_id: clientId };
    if (!conta.producao) return { headers: { ...headers, Authorization: `Bearer ${accessToken}` }, timeout: TIMEOUT_MS };

    const httpsAgent = new Agent({ cert: certificado, key: chavePrivada });
    const form = new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, scope: SICOOB_ESCOPOS });
    const { data } = await this.connectionHub.http.post(SICOOB_TOKEN_URL, form.toString(), {
      headers: { "content-type": "application/x-www-form-urlencoded" },
      httpsAgent,
      timeout: TIMEOUT_MS,
    });
    return { headers: { ...headers, Authorization: `Bearer ${data?.access_token}` }, httpsAgent, timeout: TIMEOUT_MS };
  }

  /** Sempre 400: repassar um 401 do gateway derrubaria a sessão do usuário no frontend. */
  private async chamar<T>(acao: string, requisicao: () => Promise<T>): Promise<T> {
    try {
      return await requisicao();
    } catch (error: any) {
      if (error instanceof ApiError) throw error;
      // Só a resposta ou a mensagem: o erro do axios carrega o token e a chave privada.
      console.log(error.response?.data ?? error.message);
      const motivo = error.response?.data?.mensagens?.[0]?.mensagem ?? "tente novamente mais tarde";
      throw new ApiError(`Não foi possível ${acao} no Sicoob: ${motivo}`, 400);
    }
  }

  async buscarConta(companyUuid: string): Promise<ContaSicoob> {
    const [contaModel] = await this.connectionHub.database.query(
      `SELECT chave_api, ambiente, conta, digito, gerar_pix
        FROM financeiro_contas_bancarias
        WHERE deleted_at IS NULL
        AND company_uuid = $1
        AND status = 'ativo'
        AND TRIM(banco_numero) = '756'`,
      [companyUuid],
    );
    if (!contaModel) throw new ApiError("Conta bancária do Sicoob não encontrada", 400);

    const producao = contaModel.ambiente === "PROD";
    const credenciais = this.lerCredenciais(contaModel.chave_api);
    const obrigatorias: (keyof CredenciaisSicoob)[] = [
      "clientId",
      "numeroCliente",
      ...(producao ? (["certificado", "chavePrivada"] as const) : (["accessToken"] as const)),
    ];
    const faltando = obrigatorias.filter((campo) => !credenciais[campo]);
    if (faltando.length) throw new ApiError(`Chave de API da conta do Sicoob incompleta. Informe: ${faltando.join(", ")}.`, 400);

    const numeroCliente = Number(credenciais.numeroCliente);
    const numeroContaCorrente = Number(`${contaModel.conta ?? ""}${contaModel.digito ?? ""}`.replace(/\D/g, ""));
    if (!Number.isInteger(numeroCliente)) throw new ApiError("numeroCliente da conta do Sicoob deve ser numérico.", 400);
    if (!numeroContaCorrente) throw new ApiError("Informe o número da conta corrente na conta bancária do Sicoob.", 400);
    return { credenciais, numeroCliente, numeroContaCorrente, producao, gerarPix: contaModel.gerar_pix === true };
  }

  private lerCredenciais(chaveApi: string | null): CredenciaisSicoob {
    try {
      const credenciais = JSON.parse(chaveApi ?? "");
      if (credenciais && typeof credenciais === "object") return credenciais;
    } catch {
      // cai no erro abaixo, sem expor o conteúdo da chave
    }
    throw new ApiError("A chave de API da conta do Sicoob deve ser um JSON com clientId, numeroCliente e as credenciais do ambiente.", 400);
  }
}
