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

    const agora = Date.now();
    const contadores = await Promise.all(
      chaves.map(async ([chave]) => {
        const c = (await cache.findKey(chave)) as { total?: unknown; inicio?: unknown } | null;
        return c ? { total: Number(c.total) || 0, inicio: Number(c.inicio) || agora } : null;
      }),
    );
    if (chaves.some(([, limite], i) => (contadores[i]?.total ?? 0) >= limite)) throw new ApiError(MSG_MUITAS_TENTATIVAS, 429);

    await Promise.all(
      chaves.map(([chave], i) => {
        const inicio = contadores[i]?.inicio ?? agora;
        const restante = Math.max(1, Math.ceil((inicio + JANELA_SEGUNDOS * 1000 - agora) / 1000));
        return cache.saveObject(chave, { total: (contadores[i]?.total ?? 0) + 1, inicio }, restante);
      }),
    );
  }
}
