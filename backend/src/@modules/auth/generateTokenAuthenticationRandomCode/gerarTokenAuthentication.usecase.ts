import { ApiError } from "src/@modules/shared/apiError";
import { normalizarTelefone } from "src/@modules/servicos/shared/telefone";
import { GenerateTokenAuthenticationRandomCodeRepository, MAX_TENTATIVAS_CODIGO } from "./generateTokenAuthenticationRandomCodeRepository";

export type GerarTokenAuthenticationInput = {
  companyUuid: string;
  username: string;
  code: string;
};

export type GerarTokenAuthenticationOutput = {
  token: string;
};

export class GerarTokenAuthenticationUsecase {
  constructor(readonly repo: GenerateTokenAuthenticationRandomCodeRepository) {}

  async execute(input: GerarTokenAuthenticationInput): Promise<GerarTokenAuthenticationOutput> {
    if (!input.companyUuid || !input.username || !input.code) throw new ApiError("Código inválido ou expirado", 400);
    // Código enviado por SMS fica sob o telefone normalizado; o usuário pode digitar com máscara.
    let username = input.username;
    let cached = await this.repo.buscarCodigoNoCache(input.companyUuid, username);
    const telefone = normalizarTelefone(input.username);
    if (!cached && telefone && telefone !== username) {
      username = telefone;
      cached = await this.repo.buscarCodigoNoCache(input.companyUuid, username);
    }
    if (!cached) throw new ApiError("Código inválido ou expirado", 400);
    // Conta o palpite antes de comparar (atômico): numa rajada paralela só os 5 primeiros são conferidos.
    const tentativa = await this.repo.contarTentativa(input.companyUuid, username);
    cached = await this.repo.buscarCodigoNoCache(input.companyUuid, username);
    if (!cached?.code || tentativa > MAX_TENTATIVAS_CODIGO) {
      await this.repo.removerCodigoDoCache(input.companyUuid, username);
      throw new ApiError("Código inválido ou expirado", 400);
    }
    if (cached.code !== String(input.code)) {
      // Limita tentativas: no 5º erro o código é descartado e um novo precisa ser pedido.
      if (tentativa >= MAX_TENTATIVAS_CODIGO) await this.repo.removerCodigoDoCache(input.companyUuid, username);
      throw new ApiError("Código inválido", 400);
    }

    // Código de uso único.
    await this.repo.removerCodigoDoCache(input.companyUuid, username);
    const response = await this.repo.gerarTokenAuthentication(input.companyUuid, cached.userUuid);
    return response;
  }
}
