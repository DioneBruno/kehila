import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { EditarPagamentoGateway, EditarPagamentoGatewayOutput } from "./editarPagamentoGateway.interface";
import { PagamentoEntity } from "./pagamento.entity";

const ASAAS_SANDBOX_URL = "https://api-sandbox.asaas.com";
const ASAAS_PROD_URL = "https://api.asaas.com";

/** https://docs.asaas.com/reference/atualizar-cobranca-existente */
export class EditarPagamentoGatewayAsaas implements EditarPagamentoGateway {
  constructor(readonly connectionHub: ConnectionHub) {}

  async editarBoleto(pagamento: PagamentoEntity): Promise<EditarPagamentoGatewayOutput> {
    const { token, baseUrl } = await this.buscarToken(pagamento);
    const headers = {
      accept: "application/json",
      "User-Agent": "NomeDaSuaAplicacao/1.0.0",
      "content-type": "application/json",
      access_token: token,
    };
    const body = { billingType: "BOLETO", value: pagamento.valor(), dueDate: pagamento.vencimento() };

    try {
      const response = await this.connectionHub.http!.put(`${baseUrl}/v3/payments/${pagamento.bancoRef()}`, body, { headers });
      return {
        valorComDescGateway: response.data?.netValue,
        nossoNumero: response.data?.nossoNumero,
        linkBoleto: response.data?.bankSlipUrl,
        status: response.data?.status,
      };
    } catch (error: any) {
      console.log(error.response?.data);
      // Sempre 400: repassar um 401 do gateway derrubaria a sessão do usuário no frontend.
      const motivo = error.response?.data?.errors?.[0]?.description ?? "tente novamente mais tarde";
      throw new ApiError(`Não foi possível editar o boleto no Asaas: ${motivo}`, 400);
    }
  }

  private async buscarToken(pagamento: PagamentoEntity): Promise<{ token: string; baseUrl: string }> {
    const [contaBancariaModel] = await this.connectionHub.database!.query(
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
