/* eslint-disable no-unsafe-optional-chaining */
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PagamentoEntity } from "./pagamento.entity";
import { ApiError } from "src/@modules/shared/apiError";
import { GerarBoletoPagamentoGateway } from "./gerarBoletoPagamentoGateway.interface";

const ASAAS_SANDBOX_URL = "https://api-sandbox.asaas.com";
const ASAAS_PROD_URL = "https://api.asaas.com";

/** Status do Asaas em que a cobrança ainda não foi paga e pode ser removida. */
const STATUS_EM_ABERTO = ["PENDING", "OVERDUE"];

export class GerarBoletoPagamentoGatewayAsaas implements GerarBoletoPagamentoGateway {
  constructor(readonly connectionHub: ConnectionHub) {}

  /**
   * https://docs.asaas.com/reference/excluir-cobranca
   * Consulta antes de remover: o boleto pode já ter sido pago (e o sistema ainda não saber)
   * ou já ter sido removido pelo painel do Asaas.
   */
  async cancelarBoleto(pagamento: PagamentoEntity): Promise<void> {
    const { token, baseUrl } = await this.buscarToken(pagamento);
    const url = `${baseUrl}/v3/payments/${pagamento.bancoRef()}`;
    const headers = {
      accept: "application/json",
      "User-Agent": "NomeDaSuaAplicacao/1.0.0",
      access_token: token,
    };

    try {
      const { data: cobranca } = await this.connectionHub.http.get(url, { headers });
      if (cobranca?.deleted) return;
      if (!STATUS_EM_ABERTO.includes(cobranca?.status)) {
        throw new ApiError("O boleto atual não está mais em aberto no Asaas. Verifique o pagamento antes de gerar um novo.", 400);
      }
      const { data } = await this.connectionHub.http.delete(url, { headers });
      if (!data?.deleted) throw new ApiError("O Asaas não confirmou o cancelamento do boleto atual. Nenhum boleto novo foi gerado.", 400);
    } catch (error: any) {
      if (error instanceof ApiError) throw error;
      console.log(error.response?.data);
      // Sempre 400: repassar um 401 do gateway derrubaria a sessão do usuário no frontend.
      const motivo = error.response?.data?.errors?.[0]?.description ?? "tente novamente mais tarde";
      throw new ApiError(`Não foi possível cancelar o boleto atual no Asaas: ${motivo}`, 400);
    }
  }

  async gerarBoleto(pagamento: PagamentoEntity): Promise<void> {
    const cliente = await this.buscarCliente(pagamento);
    const { token, baseUrl } = await this.buscarToken(pagamento);

    const url = `${baseUrl}/v3/payments`;
    const headers = {
      accept: "application/json",
      "User-Agent": "NomeDaSuaAplicacao/1.0.0",
      "content-type": "application/json",
      access_token: token,
    };
    const body = {
      externalReference: pagamento.uuid(),
      billingType: "BOLETO", //BOLETO
      customer: cliente.id,
      value: pagamento.valor(),
      dueDate: pagamento.vencimento(),
      description: pagamento.encargos()?.descricao ?? `Breve descrição para a cobrança`,
      totalValue: pagamento.valor(),
      ...this.encargosAsaas(pagamento),
    };

    const responseCobranca = await this.connectionHub.http?.post(url, body, { headers });

    pagamento.setDadosBanco({
      bancoRef: responseCobranca?.data?.id,
      nossoNumero: responseCobranca?.data?.nossoNumero,
      linkBoleto: responseCobranca?.data?.bankSlipUrl,
      valor: responseCobranca?.data?.value,
      valorComDescGateway: responseCobranca?.data?.netValue,
      status: "pendente",
    });
  }

  /** https://docs.asaas.com/reference/criar-nova-cobranca — discount/fine/interest só quando houver valor. */
  private encargosAsaas(pagamento: PagamentoEntity) {
    const e = pagamento.encargos();
    if (!e) return {};
    return {
      ...(e.desconto && e.desconto > 0
        ? { discount: { value: e.desconto, dueDateLimitDays: 0, type: e.descontoTipo === "valor" ? "FIXED" : "PERCENTAGE" } }
        : {}),
      ...(e.multaPct > 0 ? { fine: { value: e.multaPct, type: "PERCENTAGE" } } : {}),
      ...(e.jurosMesPct > 0 ? { interest: { value: e.jurosMesPct } } : {}),
    };
  }

  private async buscarCliente(pagamento: PagamentoEntity): Promise<{ id: string }> {
    const { token, baseUrl } = await this.buscarToken(pagamento);
    const url = `${baseUrl}/v3/customers?cpfCnpj=${pagamento.pagadorDocumento()}`;
    const headers = {
      accept: "application/json",
      "User-Agent": "NomeDaSuaAplicacao/1.0.0",
      "content-type": "application/json",
      access_token: token,
    };
    const response = await this.connectionHub.http?.get(url, { headers });
    if (!response?.data?.data.length) return await this.cadastrarCliente(pagamento);
    return { id: response?.data?.data[0]?.id };
  }

  private async cadastrarCliente(pagamento: PagamentoEntity) {
    const { token, baseUrl } = await this.buscarToken(pagamento);
    const url = `${baseUrl}/v3/customers`;
    const headers = {
      accept: "application/json",
      "User-Agent": "NomeDaSuaAplicacao/1.0.0",
      "content-type": "application/json",
      access_token: token,
    };
    const body = {
      name: pagamento.pagadorNome(),
      cpfCnpj: pagamento.pagadorDocumento(),
      email: pagamento.pagadorEmail(),
      phone: pagamento.pagadorTelefone(),
      notificationDisabled: true,
    };
    await this.connectionHub.http?.post(url, body, { headers });
    return this.buscarCliente(pagamento);
  }

  private async buscarToken(pagamento: PagamentoEntity): Promise<{ token: string; baseUrl: string }> {
    const [contaBancariaModel] = await this.connectionHub.database?.query(
      `SELECT chave_api, ambiente
        FROM financeiro_contas_bancarias
        WHERE deleted_at IS NULL
        AND company_uuid = $1
        AND status = 'ativo'
        AND COALESCE(TRIM(banco_numero), '') <> '756'`,
      [pagamento.companyUuid()],
    );
    if (!contaBancariaModel) throw new ApiError("Conta bancária não encontrada", 400);
    const baseUrl = contaBancariaModel.ambiente === "PROD" ? ASAAS_PROD_URL : ASAAS_SANDBOX_URL;
    return { token: contaBancariaModel.chave_api, baseUrl };
  }
}
