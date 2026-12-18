import { randomInt } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ConnectionCacheInterface } from "src/@modules/shared/connections/connectionCache.interface";
import type { GenerateTokenAuthenticationRandomCodeRepository } from "src/@modules/auth/generateTokenAuthenticationRandomCode/generateTokenAuthenticationRandomCodeRepository";
import { normalizarTelefone } from "../shared/telefone";
import { mascararTelefone } from "./pessoas.usecases";
import { MSG_MUITAS_TENTATIVAS } from "./limiteCadastro";
import { PessoaServico } from "./pessoas.repository";

export const MSG_CELULAR_NECESSARIO = "Confirme seu celular para continuar";
export const CODIGO_CELULAR_NECESSARIO = "CELULAR_NECESSARIO";
export const MSG_CELULAR_TEM_CADASTRO = "Este celular já tem cadastro. Entre por ele.";
export const MSG_CODIGO_CELULAR_INVALIDO = "Código inválido ou expirado";
export const MSG_CELULAR_JA_CONFIRMADO = "Seu celular já está confirmado";

const CODIGO_TTL_SEGUNDOS = 600;
const MAX_TENTATIVAS = 5;
const MAX_PEDIDOS_POR_HORA = 5;
const JANELA_PEDIDOS_SEGUNDOS = 60 * 60;

/** 409 que o app reconhece (`data.codigo`) para abrir a confirmação de celular e seguir de onde parou. */
export function erroCelularNecessario(): ApiError {
  return new ApiError(MSG_CELULAR_NECESSARIO, 409, undefined, { codigo: CODIGO_CELULAR_NECESSARIO });
}

/** Portão de contratar e de virar prestador: só passa quem tem celular confirmado. */
export function exigirCelular(pessoa: Pick<PessoaServico, "telefone">): void {
  if (!pessoa.telefone) throw erroCelularNecessario();
}

/** Usuário ativo, vinculado à empresa e diferente de `userUuid`, com este celular (só dígitos, com ou sem 55). */
const SQL_USUARIO_DA_EMPRESA_COM_TELEFONE = `
  SELECT 1 FROM auth_users u
    JOIN auth_users_companies uc ON uc.user_uuid = u.uuid AND uc.company_uuid = $1 AND uc.deleted_at IS NULL
   WHERE u.deleted_at IS NULL AND u.uuid <> $2
     AND regexp_replace(coalesce(u.phone, ''), '\\D', '', 'g') IN ($3, '55' || $3)
   LIMIT 1`;

export class ConfirmarCelularRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** O número já é de outra pessoa da empresa ou de outro usuário vinculado à empresa. */
  async numeroEmUso(companyUuid: string, userUuid: string, telefone: string): Promise<boolean> {
    const db = this.hub.database!;
    const [pessoa] = await db.query(`SELECT 1 FROM servico_pessoas WHERE company_uuid = $1 AND telefone = $2 AND deleted_at IS NULL LIMIT 1`, [
      companyUuid,
      telefone,
    ]);
    if (pessoa) return true;
    const [usuario] = await db.query(SQL_USUARIO_DA_EMPRESA_COM_TELEFONE, [companyUuid, userUuid, telefone]);
    return !!usuario;
  }

  /**
   * Grava o celular confirmado em servico_pessoas.telefone e, só se a conta ainda não tem telefone de login, em auth_users.phone
   * (normalizado), numa transação; quem já tem phone mantém o login por SMS e as outras empresas intactos.
   * O índice único parcial (company_uuid, telefone) resolve a corrida entre pessoas: 409 e nada gravado.
   */
  async gravar(companyUuid: string, pessoaUuid: string, userUuid: string, telefone: string): Promise<void> {
    try {
      await this.hub.database!.transaction(async (m) => {
        const [pessoa] = await m.query(
          `SELECT telefone FROM servico_pessoas WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR UPDATE`,
          [companyUuid, pessoaUuid],
        );
        if (!pessoa) throw new ApiError("Cadastro não encontrado", 403);
        if (pessoa.telefone) throw new ApiError(MSG_CELULAR_JA_CONFIRMADO, 409);
        const [usuario] = await m.query(SQL_USUARIO_DA_EMPRESA_COM_TELEFONE, [companyUuid, userUuid, telefone]);
        if (usuario) throw new ApiError(MSG_CELULAR_TEM_CADASTRO, 409);
        await m.query(`UPDATE servico_pessoas SET telefone = $3, updated_at = now() WHERE company_uuid = $1 AND uuid = $2`, [
          companyUuid,
          pessoaUuid,
          telefone,
        ]);
        await m.query(`UPDATE auth_users SET phone = coalesce(nullif(phone, ''), $2), updated_at = now() WHERE uuid = $1`, [userUuid, telefone]);
      });
    } catch (e: any) {
      if (e?.code === "23505") throw new ApiError(MSG_CELULAR_TEM_CADASTRO, 409);
      throw e;
    }
  }
}

export type SmsDoCelular = Pick<
  GenerateTokenAuthenticationRandomCodeRepository,
  "reservarEnvioSms" | "liberarReservaSms" | "enviarSms" | "buscarNomeApp"
>;

type CodigoSalvo = { code: string; telefone: string };

/**
 * Confirmação de celular de quem entrou pelo Google (sem telefone): pedir envia um código por SMS ao número pretendido;
 * confirmar grava o número. O código fica no Redis por pessoa, lembra o número pretendido, vale 10 min e aceita 5 palpites.
 * Limites: 5 pedidos por hora por pessoa, além dos limites de SMS por número (60 s / 5 por hora).
 */
export class ConfirmarCelularUsecase {
  constructor(
    private readonly repository: ConfirmarCelularRepository,
    private readonly sms: SmsDoCelular,
    private readonly cache: ConnectionCacheInterface,
  ) {}

  private chave(companyUuid: string, pessoaUuid: string) {
    return `servicos_celular:${companyUuid}:${pessoaUuid}`;
  }

  private chavePedidos(companyUuid: string, pessoaUuid: string) {
    return `servicos_celular_pedidos:${companyUuid}:${pessoaUuid}`;
  }

  async pedir(companyUuid: string, pessoa: PessoaServico, telefoneInformado: unknown): Promise<{ telefone: string }> {
    // Fora do escopo trocar um celular já confirmado: este fluxo é só para quem ainda não tem.
    if (pessoa.telefone) throw new ApiError(MSG_CELULAR_JA_CONFIRMADO, 409);
    const telefone = normalizarTelefone(typeof telefoneInformado === "string" ? telefoneInformado : "");
    if (!telefone) throw new ApiError("Celular inválido", 400);
    // Limite por pessoa (o limite do SMS é por número, e esta rota aceita qualquer número): conta antes de consultar
    // o banco ou reservar o envio, de forma atômica. A consulta de número em uso também fica limitada.
    const chavePedidos = this.chavePedidos(companyUuid, pessoa.uuid);
    if ((await this.cache.incrementar(chavePedidos, "total", JANELA_PEDIDOS_SEGUNDOS)) > MAX_PEDIDOS_POR_HORA) {
      await this.cache.incrementar(chavePedidos, "total", JANELA_PEDIDOS_SEGUNDOS, -1);
      throw new ApiError(MSG_MUITAS_TENTATIVAS, 429);
    }
    if (await this.repository.numeroEmUso(companyUuid, pessoa.userUuid, telefone)) throw new ApiError(MSG_CELULAR_TEM_CADASTRO, 409);

    try {
      await this.sms.reservarEnvioSms(companyUuid, telefone);
    } catch (error) {
      // Nenhum SMS saiu: devolve o pedido da pessoa.
      await this.cache.incrementar(chavePedidos, "total", JANELA_PEDIDOS_SEGUNDOS, -1);
      throw error;
    }
    const code = String(randomInt(100000, 1000000));
    const chave = this.chave(companyUuid, pessoa.uuid);
    await this.cache.deleteKey(chave);
    await this.cache.saveObject(chave, { code, telefone, tentativas: 0 }, CODIGO_TTL_SEGUNDOS);
    try {
      const nomeApp = await this.sms.buscarNomeApp(companyUuid);
      await this.sms.enviarSms(companyUuid, telefone, `${nomeApp}: seu código para confirmar o celular é ${code}`);
    } catch (error) {
      await this.cache.deleteKey(chave);
      await this.sms.liberarReservaSms(companyUuid, telefone);
      await this.cache.incrementar(chavePedidos, "total", JANELA_PEDIDOS_SEGUNDOS, -1);
      throw error;
    }
    return { telefone: mascararTelefone(telefone) };
  }

  async confirmar(companyUuid: string, pessoa: PessoaServico, codigo: unknown): Promise<{ pessoa: PessoaServico }> {
    if (pessoa.telefone) throw new ApiError(MSG_CELULAR_JA_CONFIRMADO, 409);
    const chave = this.chave(companyUuid, pessoa.uuid);
    if (!(await this.lerCodigo(chave))) throw new ApiError(MSG_CODIGO_CELULAR_INVALIDO, 400);
    // Conta o palpite antes de comparar (atômico, sem renovar a validade): numa rajada paralela só os 5 primeiros
    // palpites são conferidos; o código é relido depois da contagem para não usar um que já foi descartado.
    const tentativa = await this.cache.incrementar(chave, "tentativas", CODIGO_TTL_SEGUNDOS);
    const salvo = await this.lerCodigo(chave);
    if (!salvo || tentativa > MAX_TENTATIVAS) {
      await this.cache.deleteKey(chave);
      throw new ApiError(MSG_CODIGO_CELULAR_INVALIDO, 400);
    }

    const informado = typeof codigo === "string" || typeof codigo === "number" ? String(codigo).trim() : "";
    if (informado !== salvo.code) {
      if (tentativa >= MAX_TENTATIVAS) await this.cache.deleteKey(chave);
      throw new ApiError(MSG_CODIGO_CELULAR_INVALIDO, 400);
    }

    // Código certo vale uma vez só, dê certo ou não a gravação.
    await this.cache.deleteKey(chave);
    if (await this.repository.numeroEmUso(companyUuid, pessoa.userUuid, salvo.telefone)) throw new ApiError(MSG_CELULAR_TEM_CADASTRO, 409);
    await this.repository.gravar(companyUuid, pessoa.uuid, pessoa.userUuid, salvo.telefone);
    return { pessoa: { ...pessoa, telefone: salvo.telefone } };
  }

  /** Código e número pretendido; uma chave só com o contador (palpite depois do descarte) não é código. */
  private async lerCodigo(chave: string): Promise<CodigoSalvo | null> {
    const salvo = await this.cache.findKey(chave);
    if (!salvo?.code || !salvo?.telefone) return null;
    return { code: String(salvo.code), telefone: String(salvo.telefone) };
  }
}
