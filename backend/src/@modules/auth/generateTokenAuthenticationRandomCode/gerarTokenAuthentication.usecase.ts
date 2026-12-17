import { ApiError } from "src/@modules/shared/apiError";
import { normalizarTelefone } from "src/@modules/servicos/shared/telefone";
import { GenerateTokenAuthenticationRandomCodeRepository } from "./generateTokenAuthenticationRandomCodeRepository";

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
    if (cached.code !== String(input.code)) {
      // Limita tentativas: após várias erradas o código é descartado e um novo precisa ser pedido.
      await this.repo.registrarTentativaInvalida(input.companyUuid, username, cached);
      throw new ApiError("Código inválido", 400);
    }

    // Código de uso único.
    await this.repo.removerCodigoDoCache(input.companyUuid, username);
    const response = await this.repo.gerarTokenAuthentication(input.companyUuid, cached.userUuid);
    return response;
  }
}
