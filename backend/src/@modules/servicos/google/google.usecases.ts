import { ApiError } from "src/@modules/shared/apiError";
import { DadosGoogle, GoogleRepository, MSG_GOOGLE_OUTRO_CADASTRO, MSG_JA_TEM_GOOGLE } from "./google.repository";
import { VerificadorGoogle } from "./verificadorGoogle";

export const MSG_GOOGLE_INDISPONIVEL = "Login com Google não está disponível";
export const MSG_GOOGLE_INVALIDO = "Não foi possível validar sua conta Google";
export const MSG_EMAIL_TEM_CONTA = "Este e-mail já tem conta. Entre pelo celular e conecte o Google no seu perfil.";
export const MSG_GOOGLE_CONTA_INATIVA = "Não foi possível entrar com esta conta Google";

export type FonteClientIdGoogle = { googleClientId(companyUuid: string): Promise<string | null> };
export type LimiteCadastro = { consumir(companyUuid: string, ip: string | undefined): Promise<void> };

/** Client ID da empresa (404 sem ele) e conta Google validada com e-mail confirmado (401 senão). */
async function contaValidada(config: FonteClientIdGoogle, verificador: VerificadorGoogle, companyUuid: string, credential: unknown): Promise<DadosGoogle> {
  const clientId = await config.googleClientId(companyUuid);
  if (!clientId) throw new ApiError(MSG_GOOGLE_INDISPONIVEL, 404);
  if (typeof credential !== "string" || !credential) throw new ApiError(MSG_GOOGLE_INVALIDO, 401);
  let conta;
  try {
    conta = await verificador.verificar(credential, clientId);
  } catch {
    throw new ApiError(MSG_GOOGLE_INVALIDO, 401);
  }
  const email = conta.email?.trim() ?? "";
  if (!conta.sub || !email || conta.emailVerificado !== true) throw new ApiError(MSG_GOOGLE_INVALIDO, 401);
  const nome = (conta.nome?.trim() || email.split("@")[0]).slice(0, 150);
  return { sub: conta.sub, email, nome };
}

export class EntrarComGoogleUsecase {
  constructor(
    private readonly repository: GoogleRepository,
    private readonly verificador: VerificadorGoogle,
    private readonly config: FonteClientIdGoogle,
    private readonly limite?: LimiteCadastro,
  ) {}

  /**
   * O vínculo é sempre pelo `sub`, nunca pelo e-mail: `sub` novo com e-mail de conta existente → 409
   * (contas de outros módulos podem ter e-mail nunca confirmado; juntar por e-mail abriria tomada de conta).
   */
  async execute(input: { companyUuid: string; credential: unknown; ip?: string }): Promise<{ userUuid: string }> {
    const dados = await contaValidada(this.config, this.verificador, input.companyUuid, input.credential);

    const ligada = await this.repository.identidadePorSub(dados.sub);
    if (ligada) return this.entrarNaConta(input.companyUuid, ligada.userUuid, dados);

    if (await this.repository.emailEmUso(dados.email)) throw new ApiError(MSG_EMAIL_TEM_CONTA, 409);
    await this.limite?.consumir(input.companyUuid, input.ip);
    try {
      return { userUuid: await this.repository.criarConta(input.companyUuid, dados) };
    } catch (e: any) {
      // Primeiro acesso simultâneo com o mesmo sub: a outra requisição criou a conta; entra nela.
      if (e instanceof ApiError && e.message === MSG_GOOGLE_OUTRO_CADASTRO) {
        const criada = await this.repository.identidadePorSub(dados.sub);
        if (criada) return this.entrarNaConta(input.companyUuid, criada.userUuid, dados);
      }
      throw e;
    }
  }

  private async entrarNaConta(companyUuid: string, userUuid: string, dados: DadosGoogle): Promise<{ userUuid: string }> {
    if (!(await this.repository.garantirNaEmpresa(companyUuid, userUuid, dados))) throw new ApiError(MSG_GOOGLE_CONTA_INATIVA, 403);
    return { userUuid };
  }
}

export class ConectarGoogleUsecase {
  constructor(
    private readonly repository: GoogleRepository,
    private readonly verificador: VerificadorGoogle,
    private readonly config: FonteClientIdGoogle,
  ) {}

  async execute(input: { companyUuid: string; userUuid: string; credential: unknown }): Promise<void> {
    const dados = await contaValidada(this.config, this.verificador, input.companyUuid, input.credential);
    const ligada = await this.repository.identidadePorSub(dados.sub);
    if (ligada) {
      if (ligada.userUuid === input.userUuid) return;
      throw new ApiError(MSG_GOOGLE_OUTRO_CADASTRO, 409);
    }
    if (await this.repository.temGoogle(input.userUuid)) throw new ApiError(MSG_JA_TEM_GOOGLE, 409);
    await this.repository.vincular(input.userUuid, dados);
  }
}
