import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ContaGoogle, VerificadorGoogle } from "../verificadorGoogle";
import { GoogleRepository } from "../google.repository";
import { ConectarGoogleUsecase, EntrarComGoogleUsecase } from "../google.usecases";

const A = "b0d70000-0000-4000-8000-0000000009a1";
const B = "b0d70000-0000-4000-8000-0000000009b1";
const CLIENT_ID = "123-teste.apps.googleusercontent.com";
// E-mails, subs e nomes exclusivos deste teste.
const MAIL = (n: number) => `teste-google-${n}@teste.invalid`;
const SUB = (n: number) => `teste-google-sub-${n}`;

const MSG_INDISPONIVEL = "Login com Google não está disponível";
const MSG_INVALIDO = "Não foi possível validar sua conta Google";
const MSG_EMAIL_TEM_CONTA = "Este e-mail já tem conta. Entre pelo celular e conecte o Google no seu perfil.";
const MSG_OUTRO_CADASTRO = "Esta conta Google já está ligada a outro cadastro";
const MSG_JA_TEM_GOOGLE = "Seu cadastro já tem uma conta Google";

/** Verificador falso: a credential é a chave de uma conta cadastrada aqui; nenhum teste chama o Google. */
class VerificadorFalso implements VerificadorGoogle {
  contas = new Map<string, ContaGoogle>();
  chamadas: { idToken: string; clientId: string }[] = [];
  async verificar(idToken: string, clientId: string): Promise<ContaGoogle> {
    this.chamadas.push({ idToken, clientId });
    const conta = this.contas.get(idToken);
    if (!conta) throw new Error("token inválido");
    return conta;
  }
}

async function idsDoTeste(): Promise<string[]> {
  return (
    await dataSource.query(
      `SELECT uuid FROM auth_users
        WHERE email ILIKE 'teste-google-%@teste.invalid' OR name LIKE 'Teste Google%'
           OR uuid IN (SELECT user_uuid FROM auth_user_identidades WHERE sub LIKE 'teste-google-sub-%')`,
    )
  ).map((l: any) => l.uuid);
}

async function limpar() {
  await dataSource.query(`DELETE FROM servico_pessoas WHERE company_uuid IN ($1, $2)`, [A, B]);
  const ids = await idsDoTeste();
  await dataSource.query(`DELETE FROM auth_user_identidades WHERE sub LIKE 'teste-google-sub-%' OR user_uuid = ANY($1)`, [ids]);
  if (!ids.length) return;
  await dataSource.query(`DELETE FROM servico_pessoas WHERE user_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM auth_users_companies WHERE user_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [ids]);
}

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

async function criarUsuario(nome: string, email: string | null, opcoes: { deletado?: boolean; empresa?: string } = {}): Promise<string> {
  const uuid = randomUUID();
  await dataSource.query(`INSERT INTO auth_users (uuid, name, email, deleted_at) VALUES ($1, $2, $3, $4)`, [uuid, nome, email, opcoes.deletado ? new Date() : null]);
  if (opcoes.empresa) {
    await dataSource.query(
      `INSERT INTO auth_users_companies (uuid, user_uuid, company_uuid, is_accepted, roles) VALUES ($1, $2, $3, true, '["usuario-externo"]')`,
      [randomUUID(), uuid, opcoes.empresa],
    );
  }
  return uuid;
}

const contarUsuarios = async (email: string) => (await dataSource.query(`SELECT 1 FROM auth_users WHERE lower(email) = lower($1)`, [email])).length;

describe("Entrar com Google e conectar Google", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const repo = new GoogleRepository(hub);
  const verificador = new VerificadorFalso();
  let clientId: string | null = CLIENT_ID;
  const config = { googleClientId: jest.fn(async () => clientId) };
  const limite = { consumir: jest.fn(async () => undefined) };
  const entrar = new EntrarComGoogleUsecase(repo, verificador, config, limite);
  const conectar = new ConectarGoogleUsecase(repo, verificador, config);

  const conta = (n: number, extra: Partial<ContaGoogle> = {}): string => {
    const credential = `cred-${n}-${randomUUID()}`;
    verificador.contas.set(credential, { sub: SUB(n), email: MAIL(n), emailVerificado: true, nome: `Teste Google ${n}`, ...extra });
    return credential;
  };

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [A, "test-serv-google-a"],
      [B, "test-serv-google-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Google', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await limpar();
  });

  afterEach(async () => {
    await limpar();
    clientId = CLIENT_ID;
    verificador.contas.clear();
    verificador.chamadas = [];
    limite.consumir.mockClear();
    config.googleClientId.mockClear();
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  describe("entrar", () => {
    test("sem Client ID configurado → 404 e o verificador nem é chamado", async () => {
      clientId = null;
      expect(await erro(() => entrar.execute({ companyUuid: A, credential: conta(1), ip: "1.1.1.1" }))).toEqual({ status: 404, message: MSG_INDISPONIVEL });
      expect(config.googleClientId).toHaveBeenCalledWith(A);
      expect(verificador.chamadas).toHaveLength(0);
    });

    test("token inválido (verificador lança) ou credential ausente → 401", async () => {
      expect(await erro(() => entrar.execute({ companyUuid: A, credential: "nao-existe", ip: "1.1.1.1" }))).toEqual({ status: 401, message: MSG_INVALIDO });
      expect(await erro(() => entrar.execute({ companyUuid: A, credential: undefined, ip: "1.1.1.1" }))).toEqual({ status: 401, message: MSG_INVALIDO });
      expect(await erro(() => entrar.execute({ companyUuid: A, credential: 123 as any, ip: "1.1.1.1" }))).toEqual({ status: 401, message: MSG_INVALIDO });
    });

    test("e-mail não verificado pelo Google → 401, nada criado", async () => {
      expect(await erro(() => entrar.execute({ companyUuid: A, credential: conta(2, { emailVerificado: false }), ip: "1.1.1.1" }))).toEqual({
        status: 401,
        message: MSG_INVALIDO,
      });
      expect(await contarUsuarios(MAIL(2))).toBe(0);
    });

    test("valida o token com o Client ID da empresa", async () => {
      const credential = conta(3);
      await entrar.execute({ companyUuid: A, credential, ip: "1.1.1.1" });
      expect(verificador.chamadas).toEqual([{ idToken: credential, clientId: CLIENT_ID }]);
    });

    test("sub novo e e-mail livre → cria auth_users sem phone/cpf/senha, vínculo, servico_pessoas sem telefone e identidade; consome o limite", async () => {
      const { userUuid } = await entrar.execute({ companyUuid: A, credential: conta(4), ip: "1.2.3.4" });

      const [user] = await dataSource.query(`SELECT name, email, phone, cpf, password, deleted_at FROM auth_users WHERE uuid = $1`, [userUuid]);
      expect(user).toEqual({ name: "Teste Google 4", email: MAIL(4), phone: null, cpf: null, password: null, deleted_at: null });
      const [vinculo] = await dataSource.query(`SELECT roles, is_accepted FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`, [
        userUuid,
        A,
      ]);
      expect(vinculo.is_accepted).toBe(true);
      expect(typeof vinculo.roles === "string" ? JSON.parse(vinculo.roles) : vinculo.roles).toEqual(["usuario-externo"]);
      const pessoas = await dataSource.query(
        `SELECT tipo, nome, telefone, email, eh_cliente, eh_prestador FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`,
        [userUuid, A],
      );
      expect(pessoas).toEqual([{ tipo: "PF", nome: "Teste Google 4", telefone: null, email: MAIL(4), eh_cliente: true, eh_prestador: false }]);
      const identidades = await dataSource.query(`SELECT user_uuid, provedor, sub, email FROM auth_user_identidades WHERE sub = $1 AND deleted_at IS NULL`, [SUB(4)]);
      expect(identidades).toEqual([{ user_uuid: userUuid, provedor: "google", sub: SUB(4), email: MAIL(4) }]);
      expect(limite.consumir).toHaveBeenCalledTimes(1);
      expect(limite.consumir).toHaveBeenCalledWith(A, "1.2.3.4");
    });

    test("conta existente com auth_users.phone entrando em outra empresa: servico_pessoas.telefone vem do phone normalizado; se o número já é de outra pessoa lá, fica NULL", async () => {
      const user = await criarUsuario("Teste Google Fone", null, { empresa: A });
      await dataSource.query(`UPDATE auth_users SET phone = '(99) 98820-0001' WHERE uuid = $1`, [user]);
      await dataSource.query(`INSERT INTO auth_user_identidades (uuid, user_uuid, provedor, sub, email) VALUES ($1, $2, 'google', $3, $4)`, [randomUUID(), user, SUB(40), MAIL(40)]);
      await entrar.execute({ companyUuid: B, credential: conta(40), ip: "1.1.1.1" });
      const [p] = await dataSource.query(`SELECT telefone FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [user, B]);
      expect(p.telefone).toBe("99988200001");

      // Mesmo número, mas outra pessoa de B já o usa: NULL.
      await dataSource.query(`DELETE FROM servico_pessoas WHERE company_uuid = $1`, [B]);
      await dataSource.query(`DELETE FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2`, [user, B]);
      const dona = await criarUsuario("Teste Google Fone Dona", null);
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, eh_cliente) VALUES ($1, $2, $3, 'PF', 'Outra', '99988200001', true)`, [randomUUID(), B, dona]);
      await entrar.execute({ companyUuid: B, credential: conta(40), ip: "1.1.1.1" });
      const [q] = await dataSource.query(`SELECT telefone FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [user, B]);
      expect(q.telefone).toBeNull();

      // Outro usuário vinculado a B com o mesmo phone (sem servico_pessoas): NULL.
      await dataSource.query(`DELETE FROM servico_pessoas WHERE company_uuid = $1`, [B]);
      await dataSource.query(`DELETE FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2`, [user, B]);
      const outro = await criarUsuario("Teste Google Fone Outro", null, { empresa: B });
      await dataSource.query(`UPDATE auth_users SET phone = '99988200001' WHERE uuid = $1`, [outro]);
      await entrar.execute({ companyUuid: B, credential: conta(40), ip: "1.1.1.1" });
      const [r] = await dataSource.query(`SELECT telefone FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [user, B]);
      expect(r.telefone).toBeNull();
    });

    test("nome vazio no Google usa o começo do e-mail", async () => {
      const { userUuid } = await entrar.execute({ companyUuid: A, credential: conta(5, { nome: "  " }), ip: "1.1.1.1" });
      const [pessoa] = await dataSource.query(`SELECT nome FROM servico_pessoas WHERE user_uuid = $1`, [userUuid]);
      expect(pessoa.nome).toBe("teste-google-5");
    });

    test("sub novo e auth_users ativo com o mesmo e-mail (outra caixa) → 409, nada criado nem consumido", async () => {
      const existente = await criarUsuario("Teste Google Existente", MAIL(6).toUpperCase());
      expect(await erro(() => entrar.execute({ companyUuid: A, credential: conta(6), ip: "1.1.1.1" }))).toEqual({ status: 409, message: MSG_EMAIL_TEM_CONTA });
      expect(await contarUsuarios(MAIL(6))).toBe(1);
      expect(await dataSource.query(`SELECT 1 FROM auth_user_identidades WHERE sub = $1`, [SUB(6)])).toHaveLength(0);
      expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE user_uuid = $1`, [existente])).toHaveLength(0);
      expect(await dataSource.query(`SELECT 1 FROM auth_users_companies WHERE user_uuid = $1`, [existente])).toHaveLength(0);
      expect(limite.consumir).not.toHaveBeenCalled();
    });

    test("usuário deletado com o mesmo e-mail não bloqueia: cria conta nova", async () => {
      const deletado = await criarUsuario("Teste Google Deletado", MAIL(7), { deletado: true });
      const { userUuid } = await entrar.execute({ companyUuid: A, credential: conta(7), ip: "1.1.1.1" });
      expect(userUuid).not.toBe(deletado);
    });

    test("sub já vinculado → mesma conta, sem consumir limite; em outra empresa cria vínculo e servico_pessoas lá, sem novo auth_users", async () => {
      const credential = conta(8);
      const primeiro = await entrar.execute({ companyUuid: A, credential, ip: "1.1.1.1" });
      limite.consumir.mockClear();

      const denovo = await entrar.execute({ companyUuid: A, credential, ip: "1.1.1.1" });
      expect(denovo.userUuid).toBe(primeiro.userUuid);
      expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [primeiro.userUuid, A])).toHaveLength(1);
      expect(await dataSource.query(`SELECT 1 FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2`, [primeiro.userUuid, A])).toHaveLength(1);

      const emB = await entrar.execute({ companyUuid: B, credential, ip: "1.1.1.1" });
      expect(emB.userUuid).toBe(primeiro.userUuid);
      expect(await contarUsuarios(MAIL(8))).toBe(1);
      const [vinculoB] = await dataSource.query(`SELECT roles, is_accepted FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`, [
        primeiro.userUuid,
        B,
      ]);
      expect(vinculoB.is_accepted).toBe(true);
      expect(typeof vinculoB.roles === "string" ? JSON.parse(vinculoB.roles) : vinculoB.roles).toEqual(["usuario-externo"]);
      const pessoasB = await dataSource.query(`SELECT tipo, nome, telefone, email, eh_cliente FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [
        primeiro.userUuid,
        B,
      ]);
      expect(pessoasB).toEqual([{ tipo: "PF", nome: "Teste Google 8", telefone: null, email: MAIL(8), eh_cliente: true }]);
      expect(limite.consumir).not.toHaveBeenCalled();
    });

    test("sub vinculado a conta que já tem vínculo e pessoa na empresa (veio por SMS) não mexe nelas", async () => {
      const user = await criarUsuario("Teste Google Sms", null, { empresa: A });
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, eh_cliente) VALUES ($1, $2, $3, 'PF', 'Teste Google Sms', '99988009001', true)`, [
        randomUUID(),
        A,
        user,
      ]);
      await dataSource.query(`INSERT INTO auth_user_identidades (uuid, user_uuid, provedor, sub, email) VALUES ($1, $2, 'google', $3, $4)`, [randomUUID(), user, SUB(9), MAIL(9)]);

      expect((await entrar.execute({ companyUuid: A, credential: conta(9), ip: "1.1.1.1" })).userUuid).toBe(user);
      const pessoas = await dataSource.query(`SELECT nome, telefone, email FROM servico_pessoas WHERE user_uuid = $1 AND deleted_at IS NULL`, [user]);
      expect(pessoas).toEqual([{ nome: "Teste Google Sms", telefone: "99988009001", email: null }]);
      expect(await dataSource.query(`SELECT 1 FROM auth_users_companies WHERE user_uuid = $1`, [user])).toHaveLength(1);
    });

    test("servico_pessoas apagada (soft delete) na empresa → cria outra ativa", async () => {
      const credential = conta(10);
      const { userUuid } = await entrar.execute({ companyUuid: A, credential, ip: "1.1.1.1" });
      await dataSource.query(`UPDATE servico_pessoas SET deleted_at = now() WHERE user_uuid = $1`, [userUuid]);
      expect((await entrar.execute({ companyUuid: A, credential, ip: "1.1.1.1" })).userUuid).toBe(userUuid);
      expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`, [userUuid, A])).toHaveLength(1);
    });

    test("sub vinculado a auth_users deletado → não entra e nada é criado", async () => {
      const user = await criarUsuario("Teste Google Inativo", MAIL(11), { deletado: true });
      await dataSource.query(`INSERT INTO auth_user_identidades (uuid, user_uuid, provedor, sub, email) VALUES ($1, $2, 'google', $3, $4)`, [randomUUID(), user, SUB(11), MAIL(11)]);
      const e = await erro(() => entrar.execute({ companyUuid: A, credential: conta(11), ip: "1.1.1.1" }));
      expect(e?.status).toBe(403);
      expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE user_uuid = $1`, [user])).toHaveLength(0);
      expect(await dataSource.query(`SELECT 1 FROM auth_users_companies WHERE user_uuid = $1`, [user])).toHaveLength(0);
      expect(await contarUsuarios(MAIL(11))).toBe(1);
    });

    test("primeiro acesso simultâneo com o mesmo sub → uma conta só, as duas entradas devolvem ela", async () => {
      const credential = conta(12);
      const [x, y] = await Promise.all([
        entrar.execute({ companyUuid: A, credential, ip: "1.1.1.1" }),
        entrar.execute({ companyUuid: A, credential, ip: "1.1.1.1" }),
      ]);
      expect(x.userUuid).toBe(y.userUuid);
      expect(await contarUsuarios(MAIL(12))).toBe(1);
      expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE user_uuid = $1 AND deleted_at IS NULL`, [x.userUuid])).toHaveLength(1);
    });
  });

  describe("conectar", () => {
    test("sem Client ID → 404; token inválido ou e-mail não verificado → 401", async () => {
      const user = await criarUsuario("Teste Google Conectar Erros", null, { empresa: A });
      clientId = null;
      expect(await erro(() => conectar.execute({ companyUuid: A, userUuid: user, credential: conta(20) }))).toEqual({ status: 404, message: MSG_INDISPONIVEL });
      clientId = CLIENT_ID;
      expect(await erro(() => conectar.execute({ companyUuid: A, userUuid: user, credential: "nao-existe" }))).toEqual({ status: 401, message: MSG_INVALIDO });
      expect(await erro(() => conectar.execute({ companyUuid: A, userUuid: user, credential: conta(21, { emailVerificado: false }) }))).toEqual({
        status: 401,
        message: MSG_INVALIDO,
      });
      expect(await dataSource.query(`SELECT 1 FROM auth_user_identidades WHERE user_uuid = $1`, [user])).toHaveLength(0);
    });

    test("sub já ligado a outra conta → 409", async () => {
      const outro = await criarUsuario("Teste Google Outro", null);
      await dataSource.query(`INSERT INTO auth_user_identidades (uuid, user_uuid, provedor, sub) VALUES ($1, $2, 'google', $3)`, [randomUUID(), outro, SUB(22)]);
      const user = await criarUsuario("Teste Google Eu", null, { empresa: A });
      expect(await erro(() => conectar.execute({ companyUuid: A, userUuid: user, credential: conta(22) }))).toEqual({ status: 409, message: MSG_OUTRO_CADASTRO });
      expect(await dataSource.query(`SELECT 1 FROM auth_user_identidades WHERE user_uuid = $1`, [user])).toHaveLength(0);
    });

    test("conta que já tem Google (outro sub) → 409", async () => {
      const user = await criarUsuario("Teste Google Ja Tem", null, { empresa: A });
      await dataSource.query(`INSERT INTO auth_user_identidades (uuid, user_uuid, provedor, sub) VALUES ($1, $2, 'google', $3)`, [randomUUID(), user, SUB(23)]);
      expect(await erro(() => conectar.execute({ companyUuid: A, userUuid: user, credential: conta(24) }))).toEqual({ status: 409, message: MSG_JA_TEM_GOOGLE });
    });

    test("caso feliz grava a identidade (sem mexer no e-mail da conta); depois entrar com esse sub devolve a conta", async () => {
      const user = await criarUsuario("Teste Google Feliz", null, { empresa: A });
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, eh_cliente) VALUES ($1, $2, $3, 'PF', 'Teste Google Feliz', '99988009002', true)`, [
        randomUUID(),
        A,
        user,
      ]);
      const credential = conta(25);
      await conectar.execute({ companyUuid: A, userUuid: user, credential });
      expect(await dataSource.query(`SELECT user_uuid, provedor, sub, email FROM auth_user_identidades WHERE sub = $1`, [SUB(25)])).toEqual([
        { user_uuid: user, provedor: "google", sub: SUB(25), email: MAIL(25) },
      ]);
      expect((await dataSource.query(`SELECT email FROM auth_users WHERE uuid = $1`, [user]))[0].email).toBeNull();
      expect(await repo.temGoogle(user)).toBe(true);

      // Conectar de novo a mesma conta Google é inofensivo.
      await conectar.execute({ companyUuid: A, userUuid: user, credential });

      expect((await entrar.execute({ companyUuid: A, credential, ip: "1.1.1.1" })).userUuid).toBe(user);
      expect(limite.consumir).not.toHaveBeenCalled();
    });

    test("e-mail do Google igual ao de outra conta não impede conectar (o vínculo é pelo sub)", async () => {
      await criarUsuario("Teste Google Dono Email", MAIL(26));
      const user = await criarUsuario("Teste Google Conecta", null, { empresa: A });
      await conectar.execute({ companyUuid: A, userUuid: user, credential: conta(26) });
      expect(await repo.temGoogle(user)).toBe(true);
    });
  });

  describe("corrida no repositório", () => {
    test("índices únicos viram o 409 certo, não 500", async () => {
      const u1 = await criarUsuario("Teste Google Corrida 1", null);
      const u2 = await criarUsuario("Teste Google Corrida 2", null);
      await repo.vincular(u1, { sub: SUB(30), email: MAIL(30) });
      expect(await erro(() => repo.vincular(u2, { sub: SUB(30), email: MAIL(30) }))).toEqual({ status: 409, message: MSG_OUTRO_CADASTRO });
      expect(await erro(() => repo.vincular(u1, { sub: SUB(31), email: MAIL(31) }))).toEqual({ status: 409, message: MSG_JA_TEM_GOOGLE });
      expect(await repo.temGoogle(u2)).toBe(false);
    });
  });
});
