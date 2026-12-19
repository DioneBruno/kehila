import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PessoaTipo } from "../shared/servicos.tipos";
import { buscarServicosVisiveis, statusAposSalvar } from "../prestadores/prestadores.repository";

export const MSG_CELULAR_JA_CADASTRADO = "Este celular já tem cadastro. Entre com o código.";
export const MSG_CELULAR_NAO_CADASTRAVEL = "Não foi possível cadastrar este celular. Fale com o suporte.";
export const MSG_DOCUMENTO_DUPLICADO = "Este documento já está cadastrado";
export const MSG_EMAIL_JA_CADASTRADO = "Este e-mail já tem cadastro. Entre com ele.";

export type PessoaServico = {
  uuid: string;
  userUuid: string;
  tipo: PessoaTipo;
  documento: string | null;
  nome: string;
  /** Nulo para quem entrou pelo Google e ainda não confirmou o celular. */
  telefone: string | null;
  email: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cidadeIbge: string | null;
  ehCliente: boolean;
  ehPrestador: boolean;
};

export type PessoaNova = {
  companyUuid: string;
  userUuid: string;
  nome: string;
  telefone: string;
  email: string | null;
  tipo: PessoaTipo;
};

export type PessoaAlteracao = Partial<Omit<PessoaServico, "uuid" | "userUuid" | "telefone" | "ehCliente" | "ehPrestador">>;

const COLUNAS = `uuid, user_uuid, tipo, documento, nome, telefone, email, cep, logradouro, numero, complemento, bairro, cidade, uf, cidade_ibge, eh_cliente, eh_prestador`;

const CAMPOS_ALTERAVEIS: Record<keyof PessoaAlteracao, string> = {
  tipo: "tipo",
  documento: "documento",
  nome: "nome",
  email: "email",
  cep: "cep",
  logradouro: "logradouro",
  numero: "numero",
  complemento: "complemento",
  bairro: "bairro",
  cidade: "cidade",
  uf: "uf",
  cidadeIbge: "cidade_ibge",
};

function mapear(l: any): PessoaServico {
  return {
    uuid: l.uuid,
    userUuid: l.user_uuid,
    tipo: l.tipo,
    documento: l.documento,
    nome: l.nome,
    telefone: l.telefone,
    email: l.email,
    cep: l.cep,
    logradouro: l.logradouro,
    numero: l.numero,
    complemento: l.complemento,
    bairro: l.bairro,
    cidade: l.cidade,
    uf: l.uf,
    cidadeIbge: l.cidade_ibge,
    ehCliente: l.eh_cliente,
    ehPrestador: l.eh_prestador,
  };
}

export class PessoasRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async porUsuario(companyUuid: string, userUuid: string): Promise<PessoaServico | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_pessoas WHERE company_uuid = $1 AND user_uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, userUuid],
    );
    return linha ? mapear(linha) : null;
  }

  async porTelefone(companyUuid: string, telefone: string): Promise<PessoaServico | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_pessoas WHERE company_uuid = $1 AND telefone = $2 AND deleted_at IS NULL`,
      [companyUuid, telefone],
    );
    return linha ? mapear(linha) : null;
  }

  /**
   * Usuários (globais) com este celular, comparando só os dígitos (aceita máscara e 55), do mais antigo ao mais novo.
   * `temCredencial`: tem e-mail, CPF ou senha, isto é, entra por algo além do SMS (login por senha usa e-mail/CPF;
   * o login por código aceita CPF, e-mail ou celular).
   * `vinculadoNaEmpresa`: já tem vínculo ativo com a empresa.
   */
  async usuariosPorTelefone(
    companyUuid: string,
    telefone: string,
  ): Promise<{ uuid: string; temCredencial: boolean; vinculadoNaEmpresa: boolean }[]> {
    const linhas = await this.hub.database!.query(
      `SELECT u.uuid,
              (nullif(trim(coalesce(u.email, '')), '') IS NOT NULL
               OR nullif(trim(coalesce(u.cpf, '')), '') IS NOT NULL
               OR nullif(coalesce(u.password, ''), '') IS NOT NULL) AS tem_credencial,
              EXISTS (SELECT 1 FROM auth_users_companies uc
                       WHERE uc.user_uuid = u.uuid AND uc.company_uuid = $3 AND uc.deleted_at IS NULL) AS vinculado
         FROM auth_users u
        WHERE u.deleted_at IS NULL AND regexp_replace(coalesce(u.phone, ''), '\\D', '', 'g') IN ($1, $2)
        ORDER BY u.created_at`,
      [telefone, `55${telefone}`, companyUuid],
    );
    return linhas.map((l: any) => ({ uuid: l.uuid, temCredencial: l.tem_credencial, vinculadoNaEmpresa: l.vinculado }));
  }

  async temGoogle(userUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(`SELECT 1 FROM auth_user_identidades WHERE user_uuid = $1 AND provedor = 'google' AND deleted_at IS NULL`, [userUuid]);
    return !!linha;
  }

  async usuario(userUuid: string): Promise<{ nome: string; email: string | null; phone: string | null } | null> {
    const [linha] = await this.hub.database!.query(`SELECT name, email, phone FROM auth_users WHERE uuid = $1 AND deleted_at IS NULL`, [userUuid]);
    return linha ? { nome: linha.name, email: linha.email, phone: linha.phone } : null;
  }

  /**
   * Cria (ou reaproveita) o auth_users, o vínculo com a empresa e a pessoa, numa transação.
   * `usuarioExistente` já vem decidido pelo usecase (sem vínculo com a empresa e sem e-mail, CPF ou senha); o phone gravado é sempre o normalizado.
   * Do usuário reaproveitado só o phone é tocado (normalização); o e-mail nunca vem do cadastro público.
   */
  async cadastrarCliente(nova: Omit<PessoaNova, "userUuid">, usuarioExistenteUuid: string | null): Promise<PessoaServico> {
    const pessoaUuid = randomUUID();
    const userUuid = usuarioExistenteUuid ?? randomUUID();
    try {
      await this.hub.database!.transaction(async (m) => {
        if (usuarioExistenteUuid) {
          // Achado pelo mesmo número (só dígitos): grava o normalizado, pois o login por SMS compara phone = normalizado.
          await m.query(`UPDATE auth_users SET phone = $2, updated_at = now() WHERE uuid = $1 AND phone IS DISTINCT FROM $2`, [userUuid, nova.telefone]);
        } else {
          await m.query(`INSERT INTO auth_users (uuid, name, email, phone) VALUES ($1, $2, $3, $4)`, [userUuid, nova.nome, nova.email, nova.telefone]);
        }
        const [vinculo] = await m.query(
          `SELECT uuid FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`,
          [userUuid, nova.companyUuid],
        );
        if (!vinculo) {
          await m.query(
            `INSERT INTO auth_users_companies (uuid, user_uuid, company_uuid, is_accepted, roles) VALUES ($1, $2, $3, true, $4)`,
            [randomUUID(), userUuid, nova.companyUuid, JSON.stringify(["usuario-externo"])],
          );
        }
        await m.query(
          `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, email, eh_cliente)
           VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
          [pessoaUuid, nova.companyUuid, userUuid, nova.tipo, nova.nome, nova.telefone, nova.email],
        );
      });
    } catch (e: any) {
      if (e?.code === "23505") throw new ApiError(MSG_CELULAR_JA_CADASTRADO, 409);
      throw e;
    }
    return (await this.porUsuario(nova.companyUuid, userUuid))!;
  }

  /** Algum auth_users ativo (de qualquer empresa ou módulo) já usa este e-mail, sem diferenciar maiúsculas. */
  async emailEmUso(email: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(`SELECT 1 FROM auth_users WHERE deleted_at IS NULL AND lower(trim(email)) = lower(trim($1)) LIMIT 1`, [email]);
    return !!linha;
  }

  /**
   * Conta nova por e-mail e senha: auth_users (sem telefone), vínculo usuario-externo e servico_pessoas cliente, numa
   * transação. Trava o e-mail (advisory lock) para que dois cadastros simultâneos com o mesmo e-mail não criem duas contas.
   */
  async cadastrarClienteComSenha(nova: { companyUuid: string; nome: string; email: string; senhaHash: string; tipo: PessoaTipo }): Promise<string> {
    const userUuid = randomUUID();
    await this.hub.database!.transaction(async (m) => {
      await m.query(`SELECT pg_advisory_xact_lock(hashtext('auth_users_email:' || lower(trim($1))))`, [nova.email]);
      const [emUso] = await m.query(`SELECT 1 FROM auth_users WHERE deleted_at IS NULL AND lower(trim(email)) = lower(trim($1)) LIMIT 1`, [nova.email]);
      if (emUso) throw new ApiError(MSG_EMAIL_JA_CADASTRADO, 409);
      await m.query(`INSERT INTO auth_users (uuid, name, email, password) VALUES ($1, $2, $3, $4)`, [userUuid, nova.nome, nova.email, nova.senhaHash]);
      await m.query(`INSERT INTO auth_users_companies (uuid, user_uuid, company_uuid, is_accepted, roles) VALUES ($1, $2, $3, true, $4)`, [
        randomUUID(),
        userUuid,
        nova.companyUuid,
        JSON.stringify(["usuario-externo"]),
      ]);
      await m.query(
        `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, email, eh_cliente)
         VALUES ($1, $2, $3, $4, $5, NULL, $6, true)`,
        [randomUUID(), nova.companyUuid, userUuid, nova.tipo, nova.nome, nova.email],
      );
    });
    return userUuid;
  }

  /** Pessoa de quem já existe em auth_users (veio de outro módulo). */
  async criarCliente(nova: PessoaNova): Promise<PessoaServico> {
    try {
      await this.hub.database!.query(
        `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, email, eh_cliente)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
        [randomUUID(), nova.companyUuid, nova.userUuid, nova.tipo, nova.nome, nova.telefone, nova.email],
      );
    } catch (e: any) {
      if (e?.code === "23505") throw new ApiError(MSG_CELULAR_JA_CADASTRADO, 409);
      throw e;
    }
    return (await this.porUsuario(nova.companyUuid, nova.userUuid))!;
  }

  async atualizar(companyUuid: string, pessoaUuid: string, alteracao: PessoaAlteracao): Promise<PessoaServico> {
    const sets: string[] = [];
    const valores: unknown[] = [companyUuid, pessoaUuid];
    for (const [campo, coluna] of Object.entries(CAMPOS_ALTERAVEIS)) {
      if ((alteracao as any)[campo] === undefined) continue;
      valores.push((alteracao as any)[campo]);
      sets.push(`${coluna} = $${valores.length}`);
    }
    if (sets.length) {
      try {
        await this.hub.database!.transaction(async (m) => {
          const [antes] = await m.query(
            `SELECT tipo, documento, nome FROM servico_pessoas WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR UPDATE`,
            [companyUuid, pessoaUuid],
          );
          await m.query(
            `UPDATE servico_pessoas SET ${sets.join(", ")}, updated_at = now() WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
            valores,
          );
          const a = alteracao;
          const mudou =
            (a.nome !== undefined && a.nome !== antes?.nome) ||
            (a.documento !== undefined && a.documento !== antes?.documento) ||
            (a.tipo !== undefined && a.tipo !== antes?.tipo);
          if (mudou) {
            // Mesma regra do perfil de prestador: aprovado que muda nome/documento/tipo volta a pendente.
            const novo = statusAposSalvar("aprovado", true);
            await m.query(
              `UPDATE servico_prestadores SET status = $3, motivo_status = NULL, updated_at = now()
                WHERE company_uuid = $1 AND pessoa_uuid = $2 AND status = 'aprovado' AND deleted_at IS NULL`,
              [companyUuid, pessoaUuid, novo],
            );
          }
        });
      } catch (e: any) {
        if (e?.code === "23505") throw new ApiError(MSG_DOCUMENTO_DUPLICADO, 409);
        throw e;
      }
    }
    const [linha] = await this.hub.database!.query(`SELECT ${COLUNAS} FROM servico_pessoas WHERE company_uuid = $1 AND uuid = $2`, [companyUuid, pessoaUuid]);
    return mapear(linha);
  }

  async prestadorDaPessoa(companyUuid: string, pessoaUuid: string) {
    const db = this.hub.database!;
    const [prestador] = await db.query(
      `SELECT p.uuid, p.status, p.descricao, p.motivo_status, p.plano_uuid, pl.nome AS plano_nome,
              pe.nome_fantasia, pe.foto_arquivo_uuid
         FROM servico_prestadores p
         JOIN servico_pessoas pe ON pe.uuid = p.pessoa_uuid
         LEFT JOIN servico_planos pl ON pl.uuid = p.plano_uuid
        WHERE p.company_uuid = $1 AND p.pessoa_uuid = $2 AND p.deleted_at IS NULL`,
      [companyUuid, pessoaUuid],
    );
    if (!prestador) return null;
    const servicos = await buscarServicosVisiveis(db, companyUuid, prestador.uuid);
    const cidades = await db.query(
      `SELECT cidade_ibge, cidade, uf FROM servico_prestador_cidades
        WHERE prestador_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL ORDER BY cidade`,
      [prestador.uuid, companyUuid],
    );
    const portfolio = await db.query(
      `SELECT uuid FROM servico_arquivos WHERE company_uuid = $1 AND dono_tipo = 'portfolio' AND dono_uuid = $2 AND confirmado AND deleted_at IS NULL ORDER BY created_at`,
      [companyUuid, prestador.uuid],
    );
    return {
      uuid: prestador.uuid,
      nomeFantasia: prestador.nome_fantasia,
      fotoArquivoUuid: prestador.foto_arquivo_uuid,
      portfolioUuids: portfolio.map((a: any) => a.uuid),
      status: prestador.status,
      descricao: prestador.descricao,
      motivoStatus: prestador.motivo_status,
      plano: prestador.plano_uuid ? { uuid: prestador.plano_uuid, nome: prestador.plano_nome } : null,
      servicos,
      cidades: cidades.map((c: any) => ({ ibge: Number(c.cidade_ibge), nome: c.cidade, uf: c.uf })),
    };
  }
}
