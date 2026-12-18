import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionCacheInterface } from "src/@modules/shared/connections/connectionCache.interface";

export const MSG_MUITAS_TENTATIVAS = "Muitas tentativas. Tente mais tarde.";
const JANELA_SEGUNDOS = 60 * 60;

function limiteDoEnv(nome: string, padrao: number): number {
  const valor = Number(process.env[nome]);
  return Number.isInteger(valor) && valor > 0 ? valor : padrao;
}

/**
 * Limite do cadastro público (rota sem autenticação que dispara SMS): por IP e por empresa, em janelas de 1 hora.
 * Envs: SERVICOS_CADASTRO_LIMITE_IP_HORA (padrão 10) e SERVICOS_CADASTRO_LIMITE_EMPRESA_HORA (padrão 200).
 */
export class LimiteCadastroServicos {
  constructor(private readonly cache: ConnectionCacheInterface | undefined) {}

  async consumir(companyUuid: string, ip: string | undefined): Promise<void> {
    const cache = this.cache;
    if (!cache) return;
    const chaves: [string, number][] = [
      [`servicos_cadastro_empresa:${companyUuid}`, limiteDoEnv("SERVICOS_CADASTRO_LIMITE_EMPRESA_HORA", 200)],
    ];
    if (ip) chaves.push([`servicos_cadastro_ip:${ip}`, limiteDoEnv("SERVICOS_CADASTRO_LIMITE_IP_HORA", 10)]);

    // Contadores atômicos: soma em todos e, se algum passou do limite, desfaz (a tentativa barrada não conta).
    const totais = await Promise.all(chaves.map(([chave]) => cache.incrementar(chave, "total", JANELA_SEGUNDOS)));
    if (chaves.some(([, limite], i) => totais[i] > limite)) {
      await Promise.all(chaves.map(([chave]) => cache.incrementar(chave, "total", JANELA_SEGUNDOS, -1)));
      throw new ApiError(MSG_MUITAS_TENTATIVAS, 429);
    }
  }
}
