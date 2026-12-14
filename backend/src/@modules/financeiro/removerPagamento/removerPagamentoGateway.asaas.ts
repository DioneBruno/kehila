import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { RemoverPagamentoGateway } from "./removerPagamentoGateway.interface";

const ASAAS_SANDBOX_URL = "https://api-sandbox.asaas.com";
const ASAAS_PROD_URL = "https://api.asaas.com";

/** Status do Asaas em que a cobrança ainda não foi paga e pode ser removida. */
const STATUS_EM_ABERTO = ["PENDING", "OVERDUE"];
export const MSG_BOLETO_NAO_EM_ABERTO = "O boleto não está mais em aberto no Asaas. Verifique o pagamento antes de removê-lo.";

export class RemoverPagamentoGatewayAsaas implements RemoverPagamentoGateway {
  constructor(readonly connectionHub: ConnectionHub) {}

  /**
   * https://docs.asaas.com/reference/excluir-cobranca
   * Consulta antes de remover: o boleto pode já ter sido pago (e o sistema ainda não saber)
   * ou já ter sido removido pelo painel do Asaas.
   */
  async cancelarBoleto(input: { companyUuid: string; bancoRef: string }): Promise<void> {
    const { token, baseUrl } = await this.buscarToken(input.companyUuid);
    const url = `${baseUrl}/v3/payments/${input.bancoRef}`;
    const headers = {
      accept: "application/json",
      "User-Agent": "NomeDaSuaAplicacao/1.0.0",
      access_token: token,
    };

    try {
      const { data: cobranca } = await this.connectionHub.http.get(url, { headers });
      if (cobranca?.deleted) return;
      if (!STATUS_EM_ABERTO.includes(cobranca?.status)) {
        throw new ApiError(MSG_BOLETO_NAO_EM_ABERTO, 400);
      }
      const { data } = await this.connectionHub.http.delete(url, { headers });
      if (!data?.deleted) throw new ApiError("O Asaas não confirmou o cancelamento do boleto. O pagamento não foi removido.", 400);
    } catch (error: any) {
      if (error instanceof ApiError) throw error;
      console.log(error.response?.data);
      // Sempre 400: repassar um 401 do gateway derrubaria a sessão do usuário no frontend.
      const motivo = error.response?.data?.errors?.[0]?.description ?? "tente novamente mais tarde";
      throw new ApiError(`Não foi possível cancelar o boleto no Asaas: ${motivo}`, 400);
    }
  }

  private async buscarToken(companyUuid: string): Promise<{ token: string; baseUrl: string }> {
    const [contaBancariaModel] = await this.connectionHub.database!.query(
      `SELECT chave_api, ambiente
      FROM financeiro_contas_bancarias
      WHERE deleted_at IS NULL
        AND company_uuid = $1
        AND status = 'ativo'
        AND COALESCE(TRIM(banco_numero), '') <> '756'`,
      [companyUuid],
    );
    if (!contaBancariaModel) throw new ApiError("Conta bancária não encontrada", 400);
    const baseUrl = contaBancariaModel.ambiente === "PROD" ? ASAAS_PROD_URL : ASAAS_SANDBOX_URL;
    return { token: contaBancariaModel.chave_api, baseUrl };
  }
}
