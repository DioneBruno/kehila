import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { GenerateTokenAuthenticationUserRepository } from "../generateTokenAuthenticationUser/generateTokenAuthenticationUserRepository";
import { GenerateTokenAuthenticationUserUsecase } from "../generateTokenAuthenticationUser/generateTokenAuthenticationUser.usecase";
import { EnviarEmailRepository } from "src/@modules/notificacao/email/enviarEmailRepository";
import { EnviarEmailUsecase } from "src/@modules/notificacao/email/enviarEmail.usecase";
import { EnviarSmsRepository } from "src/@modules/notificacao/sms/enviarSmsRepository";
import { ModuloEmpresaRepository } from "src/@modules/empresa/modulos/moduloEmpresaRepository";
import { ApiError } from "src/@modules/shared/apiError";
import { EnviarSmsUsecase } from "src/@modules/notificacao/sms/enviarSms.usecase";

const SMS_MAX_POR_HORA = 5;
const SMS_JANELA_SEGUNDOS = 60 * 60;
const SMS_INTERVALO_SEGUNDOS = 60;
const CACHE_TTL_SECONDS = 60 * 15; // 15 minutos
export const MAX_TENTATIVAS_CODIGO = 5;

type ContadorSms = { total: number; inicio: number };

/** O Redis (HGETALL) devolve os campos como texto: converte para número ao ler. */
function lerContadorSms(salvo: any): ContadorSms | null {
  if (!salvo) return null;
  const total = Number(salvo.total);
  const inicio = Number(salvo.inicio);
  if (!Number.isFinite(total) || !Number.isFinite(inicio)) return null;
  return { total, inicio };
}

export class GenerateTokenAuthenticationRandomCodeRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  async buscarUsuarioPorUsername(companyUuid: string, username: string): Promise<{ uuid: string; email: string; phone: string } | null> {
    const [user] = await this.connectionHub.database!.query(
      `SELECT users.uuid, users.email, users.phone
       FROM auth_users users
       INNER JOIN auth_users_companies "userCompanies"
         ON users.uuid = "userCompanies".user_uuid
       WHERE users.deleted_at IS NULL
         AND "userCompanies".company_uuid = $2
         AND "userCompanies".deleted_at IS NULL
         AND (users.cpf = $1 OR users.email = $1 OR users.phone = $1)`,
      [username, companyUuid],
    );
    if (!user) return null;
    return { uuid: user.uuid, email: user.email, phone: user.phone };
  }

  async buscarUsuarioPorTelefone(companyUuid: string, telefone: string): Promise<{ uuid: string; email: string; phone: string } | null> {
    const [user] = await this.connectionHub.database!.query(
      `SELECT users.uuid, users.email, users.phone
       FROM auth_users users
       INNER JOIN auth_users_companies "userCompanies"
         ON users.uuid = "userCompanies".user_uuid
       WHERE users.deleted_at IS NULL
         AND "userCompanies".company_uuid = $2
         AND "userCompanies".deleted_at IS NULL
         AND users.phone = $1`,
      [telefone, companyUuid],
    );
    if (!user) return null;
    return { uuid: user.uuid, email: user.email, phone: user.phone };
  }

  async salvarCodigoNoCache(companyUuid: string, username: string, code: string, userUuid: string): Promise<void> {
    const key = `auth_random_code:${companyUuid}:${username}`;
    await this.connectionHub.cache!.saveObject(key, { code, userUuid, tentativas: 0 }, CACHE_TTL_SECONDS);
  }

  async buscarCodigoNoCache(companyUuid: string, username: string): Promise<{ code: string; userUuid: string; tentativas?: number } | null> {
    const key = `auth_random_code:${companyUuid}:${username}`;
    const result = await this.connectionHub.cache!.findKey(key);
    if (!result) return null;
    // Texto vindo do Redis: tentativas vira número.
    return { ...result, tentativas: Number(result.tentativas) || 0 } as { code: string; userUuid: string; tentativas?: number };
  }

  async registrarTentativaInvalida(companyUuid: string, username: string, cached: { code: string; userUuid: string; tentativas?: number }) {
    const key = `auth_random_code:${companyUuid}:${username}`;
    const tentativas = (Number(cached.tentativas) || 0) + 1;
    if (tentativas >= MAX_TENTATIVAS_CODIGO) {
      await this.connectionHub.cache!.deleteKey(key);
      return;
    }
    await this.connectionHub.cache!.saveObject(key, { ...cached, tentativas }, CACHE_TTL_SECONDS);
  }

  async removerCodigoDoCache(companyUuid: string, username: string): Promise<void> {
    const key = `auth_random_code:${companyUuid}:${username}`;
    await this.connectionHub.cache!.deleteKey(key);
  }

  async gerarTokenAuthentication(companyUuid: string, userUuid: string) {
    const repo = new GenerateTokenAuthenticationUserRepository(this.connectionHub);
    const generateTokenUsecase = new GenerateTokenAuthenticationUserUsecase(repo);
    return generateTokenUsecase.execute({ companyUuid, userUuid });
  }

  async enviarEmail(companyUuid: string, email: string, code: string): Promise<void> {
    try {
      const repo = new EnviarEmailRepository(this.connectionHub);
      const usecase = new EnviarEmailUsecase(repo);
      const template = `
        <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background-color: #f5f5f5;">
          <div style="background-color: #ffffff; border-radius: 8px; padding: 32px; text-align: center;">
            <h1 style="color: #1a1a1a; font-size: 20px; margin: 0 0 16px;">Código para acesso</h1>
            <p style="color: #4a4a4a; font-size: 14px; margin: 0 0 24px;">
              Use o código abaixo para acessar o sistema
            </p>
            <div style="display: inline-block; background-color: #f0f0f0; border-radius: 6px; padding: 16px 32px; margin-bottom: 24px;">
              <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1a1a1a;">${code}</span>
            </div>
            <p style="color: #8a8a8a; font-size: 12px; margin: 0;">
              Se você não solicitou este código, ignore este e-mail.
            </p>
          </div>
        </div>
      `;
      await usecase.execute({
        companyUuid,
        gateway: "smtp",
        destinatario: email,
        titulo: "Código para acesso",
        mensagem: template,
      });
    } catch (error) {
      console.error("Erro ao enviar email: ", error);
    }
  }

  async enviarSms(companyUuid: string, phone: string, mensagem: string): Promise<void> {
    const repo = new EnviarSmsRepository(this.connectionHub);
    const usecase = new EnviarSmsUsecase(repo);
    await usecase.execute({ companyUuid, destinatario: phone, mensagem });
  }

  async empresaTemModuloServicos(companyUuid: string): Promise<boolean> {
    const modulos = await new ModuloEmpresaRepository(this.connectionHub).listarModulos(companyUuid);
    return modulos.includes("servicos");
  }

  async buscarNomeApp(companyUuid: string): Promise<string> {
    const [config] = await this.connectionHub.database!.query(
      `SELECT nome_app FROM servico_config WHERE company_uuid = $1 AND deleted_at IS NULL LIMIT 1`,
      [companyUuid],
    );
    if (config?.nome_app) return config.nome_app;
    const [empresa] = await this.connectionHub.database!.query(`SELECT name FROM auth_companies WHERE uuid = $1`, [companyUuid]);
    return empresa?.name ?? "Kehila";
  }

  // Limites de SMS por telefone: 1 a cada 60 s e no máximo 5 por hora. Reserva o envio quando permitido.
  async reservarEnvioSms(companyUuid: string, telefone: string): Promise<void> {
    const cache = this.connectionHub.cache!;
    const keyUltimo = `auth_sms_ultimo:${companyUuid}:${telefone}`;
    const keyLimite = `auth_sms_limite:${companyUuid}:${telefone}`;
    if (await cache.findKey(keyUltimo)) throw new ApiError("Aguarde para pedir um novo código", 429);

    const agora = Date.now();
    const contador = lerContadorSms(await cache.findKey(keyLimite));
    if (contador && contador.total >= SMS_MAX_POR_HORA) throw new ApiError("Aguarde para pedir um novo código", 429);

    const inicio = contador?.inicio ?? agora;
    const restante = Math.max(1, Math.ceil((inicio + SMS_JANELA_SEGUNDOS * 1000 - agora) / 1000));
    await cache.saveObject(keyLimite, { total: (contador?.total ?? 0) + 1, inicio }, restante);
    await cache.saveObject(keyUltimo, { em: agora }, SMS_INTERVALO_SEGUNDOS);
  }

  // Desfaz a reserva quando o SMS não chegou a sair: libera o intervalo de 60 s e devolve a tentativa da hora.
  async liberarReservaSms(companyUuid: string, telefone: string): Promise<void> {
    const cache = this.connectionHub.cache!;
    const keyLimite = `auth_sms_limite:${companyUuid}:${telefone}`;
    await cache.deleteKey(`auth_sms_ultimo:${companyUuid}:${telefone}`);
    const contador = lerContadorSms(await cache.findKey(keyLimite));
    if (!contador) return;
    const restante = Math.max(1, Math.ceil((contador.inicio + SMS_JANELA_SEGUNDOS * 1000 - Date.now()) / 1000));
    if (contador.total <= 1) await cache.deleteKey(keyLimite);
    else await cache.saveObject(keyLimite, { ...contador, total: contador.total - 1 }, restante);
  }
}
