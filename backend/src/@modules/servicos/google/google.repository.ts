import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { normalizarTelefone } from "../shared/telefone";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export const PROVEDOR_GOOGLE = "google";
export const MSG_GOOGLE_OUTRO_CADASTRO = "Esta conta Google já está ligada a outro cadastro";
export const MSG_JA_TEM_GOOGLE = "Seu cadastro já tem uma conta Google";

/** Dados do Google gravados na conta, já ajustados aos tamanhos das colunas. */
export type DadosGoogle = { sub: string; email: string; nome: string };

/** E-mail cabe em servico_pessoas.email e auth_user_identidades.email (varchar 150); senão fica sem. */
const emailCurto = (email: string) => (email.length <= 150 ? email : null);

/** Índices únicos de auth_user_identidades viram o 409 da regra que a corrida furou. */
function conflitoDeIdentidade(e: any): unknown {
  if (e?.code !== "23505") return e;
  if (e.constraint === "UQ_auth_user_identidades_provedor_sub") return new ApiError(MSG_GOOGLE_OUTRO_CADASTRO, 409);
  if (e.constraint === "UQ_auth_user_identidades_user_provedor") return new ApiError(MSG_JA_TEM_GOOGLE, 409);
  return e;
}

/** auth_users.phone normalizado, se nenhuma pessoa ativa nem outro usuário vinculado à empresa já o usa. */
async function telefoneDeLogin(m: any, companyUuid: string, userUuid: string): Promise<string | null> {
  const [usuario] = await m.query(`SELECT phone FROM auth_users WHERE uuid = $1`, [userUuid]);
  const telefone = normalizarTelefone(usuario?.phone);
  if (!telefone) return null;
  const [pessoa] = await m.query(`SELECT 1 FROM servico_pessoas WHERE company_uuid = $1 AND telefone = $2 AND deleted_at IS NULL LIMIT 1`, [companyUuid, telefone]);
  if (pessoa) return null;
  const [outro] = await m.query(
    `SELECT 1 FROM auth_users u
       JOIN auth_users_companies uc ON uc.user_uuid = u.uuid AND uc.company_uuid = $1 AND uc.deleted_at IS NULL
      WHERE u.deleted_at IS NULL AND u.uuid <> $2
        AND regexp_replace(coalesce(u.phone, ''), '\\D', '', 'g') IN ($3, '55' || $3)
      LIMIT 1`,
    [companyUuid, userUuid, telefone],
  );
  return outro ? null : telefone;
}

async function inserirVinculoEPessoa(m: any, companyUuid: string, userUuid: string, dados: Pick<DadosGoogle, "nome" | "email">) {
  const [vinculo] = await m.query(`SELECT uuid FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`, [userUuid, companyUuid]);
  if (!vinculo) {
    await m.query(`INSERT INTO auth_users_companies (uuid, user_uuid, company_uuid, is_accepted, roles) VALUES ($1, $2, $3, true, $4)`, [
      randomUUID(),
      userUuid,
      companyUuid,
      JSON.stringify(["usuario-externo"]),
    ]);
  }
  const [pessoa] = await m.query(`SELECT uuid FROM servico_pessoas WHERE company_uuid = $1 AND user_uuid = $2 AND deleted_at IS NULL`, [companyUuid, userUuid]);
  if (!pessoa) {
    // Conta que já tem celular de login (de outra empresa ou módulo) o leva; sem ele (ou se já é de outro na empresa),
    // fica NULL e o celular é pedido só ao contratar ou ao virar prestador.
    const telefone = await telefoneDeLogin(m, companyUuid, userUuid);
    await m.query(
      `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, email, eh_cliente)
       VALUES ($1, $2, $3, 'PF', $4, $5, $6, true)`,
      [randomUUID(), companyUuid, userUuid, dados.nome, telefone, emailCurto(dados.email)],
    );
  }
}

export class GoogleRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** Conta ligada a este `sub` do Google; `ativo` é falso se o auth_users foi apagado. */
  async identidadePorSub(sub: string): Promise<{ userUuid: string; ativo: boolean } | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT i.user_uuid, (u.deleted_at IS NULL) AS ativo
         FROM auth_user_identidades i
         JOIN auth_users u ON u.uuid = i.user_uuid
        WHERE i.provedor = $1 AND i.sub = $2 AND i.deleted_at IS NULL`,
      [PROVEDOR_GOOGLE, sub],
    );
    return linha ? { userUuid: linha.user_uuid, ativo: linha.ativo } : null;
  }

  async temGoogle(userUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(`SELECT 1 FROM auth_user_identidades WHERE user_uuid = $1 AND provedor = $2 AND deleted_at IS NULL`, [
      userUuid,
      PROVEDOR_GOOGLE,
    ]);
    return !!linha;
  }

  /** Algum auth_users ativo (de qualquer empresa ou módulo) já usa este e-mail, sem diferenciar maiúsculas. */
  async emailEmUso(email: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(`SELECT 1 FROM auth_users WHERE deleted_at IS NULL AND lower(trim(email)) = lower(trim($1)) LIMIT 1`, [email]);
    return !!linha;
  }

  /** Conta nova pelo Google: auth_users (nome e e-mail; sem telefone, CPF ou senha), vínculo, pessoa e identidade, numa transação. */
  async criarConta(companyUuid: string, dados: DadosGoogle): Promise<string> {
    const userUuid = randomUUID();
    try {
      await this.hub.database!.transaction(async (m) => {
        await m.query(`INSERT INTO auth_users (uuid, name, email) VALUES ($1, $2, $3)`, [userUuid, dados.nome, dados.email]);
        await inserirVinculoEPessoa(m, companyUuid, userUuid, dados);
        await m.query(`INSERT INTO auth_user_identidades (uuid, user_uuid, provedor, sub, email) VALUES ($1, $2, $3, $4, $5)`, [
          randomUUID(),
          userUuid,
          PROVEDOR_GOOGLE,
          dados.sub,
          emailCurto(dados.email),
        ]);
      });
    } catch (e) {
      throw conflitoDeIdentidade(e);
    }
    return userUuid;
  }

  /**
   * Garante vínculo com a empresa e servico_pessoas (cliente PF, sem telefone) para conta que entrou pelo Google.
   * Trava o auth_users (serializa entradas simultâneas) e devolve falso, sem criar nada, se ele foi apagado.
   */
  async garantirNaEmpresa(companyUuid: string, userUuid: string, dados: Pick<DadosGoogle, "nome" | "email">): Promise<boolean> {
    return this.hub.database!.transaction(async (m) => {
      const [usuario] = await m.query(`SELECT uuid FROM auth_users WHERE uuid = $1 AND deleted_at IS NULL FOR UPDATE`, [userUuid]);
      if (!usuario) return false;
      await inserirVinculoEPessoa(m, companyUuid, userUuid, dados);
      return true;
    });
  }

  /** Liga a conta Google a um usuário existente (conectar pelo perfil). */
  async vincular(userUuid: string, dados: Pick<DadosGoogle, "sub" | "email">): Promise<void> {
    try {
      await this.hub.database!.query(`INSERT INTO auth_user_identidades (uuid, user_uuid, provedor, sub, email) VALUES ($1, $2, $3, $4, $5)`, [
        randomUUID(),
        userUuid,
        PROVEDOR_GOOGLE,
        dados.sub,
        emailCurto(dados.email),
      ]);
    } catch (e) {
      throw conflitoDeIdentidade(e);
    }
  }
}
