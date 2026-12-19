jest.mock("src/@modules/notificacao/sms/enviarSmsRepository", () => ({ EnviarSmsRepository: class {} }));
import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PessoasRepository } from "../pessoas.repository";
import { CadastrarClienteEmailUsecase, CadastrarClienteUsecase, MSG_SENHA_CURTA, MeuPerfilUsecase } from "../pessoas.usecases";
import { MSG_EMAIL_JA_CADASTRADO } from "../pessoas.repository";
import { TokenGenerateRepository } from "src/@modules/auth/generateTokenAutenticationUsernamePassword/tokenGenerateRepository";
import { TokenGenerateUseCase } from "src/@modules/auth/generateTokenAutenticationUsernamePassword/tokenGenerate.usecase";
import { GenerateTokenAuthenticationRandomCodeRepository } from "src/@modules/auth/generateTokenAuthenticationRandomCode/generateTokenAuthenticationRandomCodeRepository";

const A = "b0d70000-0000-4000-8000-0000000007a1";
const B = "b0d70000-0000-4000-8000-0000000007b1";
const CPF_VALIDO = "12345678909";
// Telefones e e-mails exclusivos deste teste (DDD 99 fictício; faixa 99988000xxx, outras suítes usam 99988001+).
const TEL = (n: number) => `9998800${String(n).padStart(4, "0")}`;
const MAIL = (n: number) => `teste-cadastro-app-${n}@teste.invalid`;

// O app antigo ainda pode mandar `email` no corpo; o cadastro deve ignorá-lo.
const emailNoCorpo = (email: string): object => ({ email });

const emailsTeste = `teste-cadastro-app-%@teste.invalid`;

async function limparUsuarios() {
  const ids = (await dataSource.query(`SELECT uuid FROM auth_users WHERE phone LIKE '99988000%' OR email LIKE $1 OR name LIKE 'Teste Cadastro App%'`, [emailsTeste])).map(
    (l: any) => l.uuid,
  );
  if (!ids.length) return;
  await dataSource.query(`DELETE FROM servico_pessoas WHERE user_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM auth_users_companies WHERE user_uuid = ANY($1)`, [ids]);
  await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [ids]);
}

async function limpar() {
  await dataSource.query(`DELETE FROM servico_pessoas WHERE company_uuid IN ($1, $2)`, [A, B]);
  await limparUsuarios();
}

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

describe("cadastro do cliente no app e perfil", () => {
  const repo = new PessoasRepository(new ConnectionHub({ database: dataSource }));
  const enviar = { execute: jest.fn(async () => ({})) };
  const cadastrar = new CadastrarClienteUsecase(repo, enviar);
  const perfil = new MeuPerfilUsecase(repo);

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [A, "test-serv-cadapp-a"],
      [B, "test-serv-cadapp-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos CadApp', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await limpar();
  });

  afterEach(async () => {
    await limpar();
    enviar.execute.mockClear();
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("cadastro novo cria auth_users, vínculo usuario-externo e servico_pessoas, e dispara o SMS", async () => {
    const saida = await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Um", telefone: TEL(1), ...emailNoCorpo(MAIL(1)) });
    expect(saida.telefone).toBe("(99) 9****-0001");
    expect(saida.telefone).not.toContain(TEL(1));
    expect(enviar.execute).toHaveBeenCalledWith({ companyUuid: A, username: TEL(1) });

    const [user] = await dataSource.query(`SELECT uuid, phone, cpf, email FROM auth_users WHERE phone = $1`, [TEL(1)]);
    expect(user.cpf).toBeNull();
    expect(user.email).toBeNull();
    const [vinculo] = await dataSource.query(`SELECT roles, is_accepted FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2`, [user.uuid, A]);
    expect(vinculo.is_accepted).toBe(true);
    expect(typeof vinculo.roles === "string" ? JSON.parse(vinculo.roles) : vinculo.roles).toEqual(["usuario-externo"]);
    const [pessoa] = await dataSource.query(`SELECT tipo, eh_cliente, eh_prestador, telefone, email FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [user.uuid, A]);
    expect(pessoa).toMatchObject({ tipo: "PF", eh_cliente: true, eh_prestador: false, telefone: TEL(1), email: null });
  });

  test("cadastro público ignora o e-mail: não grava em lugar nenhum e o login por e-mail não acha o usuário", async () => {
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Email", telefone: TEL(15), ...emailNoCorpo(MAIL(15)) });
    expect(await dataSource.query(`SELECT 1 FROM auth_users WHERE lower(email) = lower($1)`, [MAIL(15)])).toHaveLength(0);
    expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE email = $1`, [MAIL(15)])).toHaveLength(0);
    const codigo = new GenerateTokenAuthenticationRandomCodeRepository(new ConnectionHub({ database: dataSource }));
    expect(await codigo.buscarUsuarioPorUsername(A, MAIL(15))).toBeNull();
  });

  test("telefone com máscara e 55 é salvo normalizado", async () => {
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Mascara", telefone: "+55 (99) 98800-0002" });
    const [user] = await dataSource.query(`SELECT phone FROM auth_users WHERE name = 'Teste Cadastro App Mascara'`);
    expect(user.phone).toBe(TEL(2));
    const [pessoa] = await dataSource.query(`SELECT telefone FROM servico_pessoas WHERE company_uuid = $1`, [A]);
    expect(pessoa.telefone).toBe(TEL(2));
  });

  test("telefone repetido na empresa → 409 e não duplica nada", async () => {
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Tres", telefone: TEL(3) });
    const e = await erro(() => cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Tres", telefone: "(99) 98800-0003" }));
    expect(e).toEqual({ status: 409, message: "Este celular já tem cadastro. Entre com o código." });
    expect(await dataSource.query(`SELECT 1 FROM auth_users WHERE phone = $1`, [TEL(3)])).toHaveLength(1);
  });

  test("usuário existente em outra empresa (mesmo phone) é reaproveitado, sem duplicar auth_users", async () => {
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Quatro", telefone: TEL(4) });
    await cadastrar.execute({ companyUuid: B, nome: "Teste Cadastro App Quatro", telefone: TEL(4) });
    const users = await dataSource.query(`SELECT uuid FROM auth_users WHERE phone = $1`, [TEL(4)]);
    expect(users).toHaveLength(1);
    const vinculos = await dataSource.query(`SELECT company_uuid FROM auth_users_companies WHERE user_uuid = $1`, [users[0].uuid]);
    expect(vinculos.map((v: any) => v.company_uuid).sort()).toEqual([A, B]);
    expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE user_uuid = $1`, [users[0].uuid])).toHaveLength(2);
  });

  test("usuário achado pelo celular com máscara tem o phone regravado normalizado (login por SMS compara o normalizado)", async () => {
    const mascarado = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, 'Teste Cadastro App Mascarado', '(99) 98800-0006')`, [mascarado]);
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Mascarado", telefone: TEL(6) });
    const [u] = await dataSource.query(`SELECT phone FROM auth_users WHERE uuid = $1`, [mascarado]);
    expect(u.phone).toBe(TEL(6));
    expect(await dataSource.query(`SELECT 1 FROM auth_users WHERE phone = $1`, [TEL(6)])).toHaveLength(1);
  });

  test("celular de usuário já vinculado à empresa (veio de outro módulo) → 409 sem alterar nada", async () => {
    const dono = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name, email, phone) VALUES ($1, 'Teste Cadastro App Dono', $2, '(99) 98800-0007')`, [dono, MAIL(7)]);
    await dataSource.query(`INSERT INTO auth_users_companies (uuid, user_uuid, company_uuid, is_accepted, roles) VALUES ($1, $2, $3, true, '["usuario-externo"]')`, [
      randomUUID(),
      dono,
      A,
    ]);
    const e = await erro(() => cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Atacante", telefone: TEL(7), ...emailNoCorpo(MAIL(16)) }));
    expect(e).toEqual({ status: 409, message: "Este celular já tem cadastro. Entre com o código." });
    const [u] = await dataSource.query(`SELECT name, email, phone FROM auth_users WHERE uuid = $1`, [dono]);
    expect(u).toEqual({ name: "Teste Cadastro App Dono", email: MAIL(7), phone: "(99) 98800-0007" });
    expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE company_uuid = $1`, [A])).toHaveLength(0);
    expect(await dataSource.query(`SELECT 1 FROM auth_users WHERE email = $1`, [MAIL(16)])).toHaveLength(0);
    expect(enviar.execute).not.toHaveBeenCalled();
  });

  test("conta global com e-mail, CPF ou senha não é reaproveitada: 409 neutro, sem vínculo, pessoa nem SMS", async () => {
    const casos: [string, string, string | null, string | null, string | null][] = [
      ["email", TEL(18), MAIL(18), null, null],
      ["cpf", TEL(19), null, CPF_VALIDO, null],
      ["senha", TEL(20), null, null, "$2b$10$hashqualquerdeteste"],
    ];
    for (const [caso, tel, email, cpf, senha] of casos) {
      const dono = randomUUID();
      await dataSource.query(`INSERT INTO auth_users (uuid, name, email, cpf, password, phone) VALUES ($1, 'Teste Cadastro App Conta', $2, $3, $4, $5)`, [
        dono,
        email,
        cpf,
        senha,
        tel,
      ]);
      const e = await erro(() => cadastrar.execute({ companyUuid: A, nome: `Teste Cadastro App Atacante ${caso}`, telefone: tel }));
      expect([caso, e]).toEqual([caso, { status: 409, message: "Não foi possível cadastrar este celular. Fale com o suporte." }]);
      const [u] = await dataSource.query(`SELECT name, email, cpf, password, phone FROM auth_users WHERE uuid = $1`, [dono]);
      expect(u).toEqual({ name: "Teste Cadastro App Conta", email, cpf, password: senha, phone: tel });
      expect(await dataSource.query(`SELECT 1 FROM auth_users_companies WHERE user_uuid = $1`, [dono])).toHaveLength(0);
      expect(await dataSource.query(`SELECT 1 FROM auth_users WHERE phone = $1`, [tel])).toHaveLength(1);
    }
    expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE company_uuid = $1`, [A])).toHaveLength(0);
    expect(enviar.execute).not.toHaveBeenCalled();
  });

  test("conta só com celular (sem e-mail, CPF ou senha) criada em outra empresa é reaproveitada", async () => {
    const dono = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name, phone, email, cpf) VALUES ($1, 'Teste Cadastro App So Celular', $2, '', '  ')`, [dono, TEL(21)]);
    await dataSource.query(`INSERT INTO auth_users_companies (uuid, user_uuid, company_uuid, is_accepted, roles) VALUES ($1, $2, $3, true, '["usuario-externo"]')`, [
      randomUUID(),
      dono,
      B,
    ]);
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App So Celular", telefone: TEL(21) });
    expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [dono, A])).toHaveLength(1);
    const vinculos = await dataSource.query(`SELECT company_uuid FROM auth_users_companies WHERE user_uuid = $1`, [dono]);
    expect(vinculos.map((v: any) => v.company_uuid).sort()).toEqual([A, B].sort());
    expect(await dataSource.query(`SELECT 1 FROM auth_users WHERE phone = $1`, [TEL(21)])).toHaveLength(1);
    expect(enviar.execute).toHaveBeenCalledWith({ companyUuid: A, username: TEL(21) });
  });

  test("celular novo: cria a conta", async () => {
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Novo", telefone: TEL(22) });
    const users = await dataSource.query(`SELECT uuid, email, cpf, password FROM auth_users WHERE phone = $1`, [TEL(22)]);
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ email: null, cpf: null, password: null });
    expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [users[0].uuid, A])).toHaveLength(1);
  });

  test("valida nome, celular e tipo", async () => {
    expect((await erro(() => cadastrar.execute({ companyUuid: A, nome: "", telefone: TEL(8) })))?.status).toBe(400);
    expect(await erro(() => cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App", telefone: "123" }))).toEqual({ status: 400, message: "Celular inválido" });
    expect((await erro(() => cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App", telefone: TEL(8), tipo: "XX" })))?.status).toBe(400);
  });

  test("GET eu cria a pessoa de quem veio de outro módulo", async () => {
    const user = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name, email, phone) VALUES ($1, 'Teste Cadastro App Outro Modulo', $2, '(99) 98800-0009')`, [user, MAIL(9)]);
    const saida = await perfil.obter(A, user);
    expect(saida.prestador).toBeNull();
    expect(saida.pessoa).toMatchObject({ nome: "Teste Cadastro App Outro Modulo", telefone: TEL(9), ehCliente: true, ehPrestador: false });
    expect((await perfil.obter(A, user)).pessoa.uuid).toBe(saida.pessoa.uuid);
  });

  test("GET eu sem celular válido → 403", async () => {
    const user = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Teste Cadastro App Sem Celular')`, [user]);
    expect(await erro(() => perfil.obter(A, user))).toEqual({ status: 403, message: "Cadastro não encontrado" });
  });

  test("PATCH com cidadeIbge grava cidade e uf derivados", async () => {
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Dez", telefone: TEL(10) });
    const [{ uuid: user }] = await dataSource.query(`SELECT uuid FROM auth_users WHERE phone = $1`, [TEL(10)]);
    const { pessoa } = await perfil.alterar(A, user, {
      nome: "Teste Cadastro App Dez Novo",
      endereco: { cep: "78000-000", logradouro: "Rua A", numero: "10", complemento: "", bairro: "Centro", cidadeIbge: 5103403 },
    });
    expect(pessoa).toMatchObject({ nome: "Teste Cadastro App Dez Novo", cidade: "Cuiabá", uf: "MT", cidadeIbge: "5103403", cep: "78000000", complemento: null });
    expect(pessoa.telefone).toBe(TEL(10));
  });

  test("PATCH com IBGE inexistente → 400 Cidade inválida", async () => {
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Onze", telefone: TEL(11) });
    const [{ uuid: user }] = await dataSource.query(`SELECT uuid FROM auth_users WHERE phone = $1`, [TEL(11)]);
    expect(await erro(() => perfil.alterar(A, user, { endereco: { cidadeIbge: 1 } }))).toEqual({ status: 400, message: "Cidade inválida" });
  });

  test("PATCH documento: CPF inválido → 400; CPF válido grava só dígitos; CNPJ exige tipo PJ", async () => {
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Doze", telefone: TEL(12) });
    const [{ uuid: user }] = await dataSource.query(`SELECT uuid FROM auth_users WHERE phone = $1`, [TEL(12)]);
    expect(await erro(() => perfil.alterar(A, user, { documento: "111.111.111-11" }))).toEqual({ status: 400, message: "CPF inválido" });
    const { pessoa } = await perfil.alterar(A, user, { documento: "123.456.789-09" });
    expect(pessoa.documento).toBe(CPF_VALIDO);
    expect(await erro(() => perfil.alterar(A, user, { tipo: "PJ" }))).toEqual({ status: 400, message: "CNPJ inválido" });
  });

  test("PATCH documento já usado por outra pessoa da empresa → 409", async () => {
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Treze", telefone: TEL(13) });
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Catorze", telefone: TEL(14) });
    const [{ uuid: u13 }] = await dataSource.query(`SELECT uuid FROM auth_users WHERE phone = $1`, [TEL(13)]);
    const [{ uuid: u14 }] = await dataSource.query(`SELECT uuid FROM auth_users WHERE phone = $1`, [TEL(14)]);
    await perfil.alterar(A, u13, { documento: CPF_VALIDO });
    expect((await erro(() => perfil.alterar(A, u14, { documento: CPF_VALIDO })))?.status).toBe(409);
  });

  describe("cadastro por e-mail e senha (sem celular)", () => {
    const cadastrarEmail = new CadastrarClienteEmailUsecase(repo);

    test("cria auth_users com senha e sem telefone, vínculo e servico_pessoas cliente; o login por e-mail e senha funciona", async () => {
      const { userUuid } = await cadastrarEmail.execute({ companyUuid: A, nome: "Teste Cadastro App Email", email: `  ${MAIL(50).toUpperCase()} `, senha: "segredo123" });
      const [usuario] = await dataSource.query(`SELECT email, phone, password FROM auth_users WHERE uuid = $1`, [userUuid]);
      expect(usuario.email).toBe(MAIL(50));
      expect(usuario.phone).toBeNull();
      expect(usuario.password).not.toBe("segredo123");
      const [vinculo] = await dataSource.query(`SELECT roles FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2`, [userUuid, A]);
      expect(vinculo.roles).toEqual(["usuario-externo"]);
      const pessoa = await repo.porUsuario(A, userUuid);
      expect(pessoa).toMatchObject({ nome: "Teste Cadastro App Email", telefone: null, email: MAIL(50), tipo: "PF", ehCliente: true });

      const login = new TokenGenerateUseCase(new TokenGenerateRepository(new ConnectionHub({ database: dataSource })));
      expect((await login.execute({ companyUuid: A, username: MAIL(50), password: "segredo123" })).token).toBeTruthy();
      expect(await erro(() => login.execute({ companyUuid: A, username: MAIL(50), password: "errada123" }))).toEqual({ status: 401, message: "Credenciais inválidas" });
    });

    test("e-mail já usado (qualquer caixa) → 409, sem criar outra conta", async () => {
      await cadastrarEmail.execute({ companyUuid: A, nome: "Teste Cadastro App Email Dois", email: MAIL(51), senha: "segredo123" });
      expect(await erro(() => cadastrarEmail.execute({ companyUuid: B, nome: "Teste Cadastro App Email Tres", email: MAIL(51).toUpperCase(), senha: "segredo123" }))).toEqual({
        status: 409,
        message: MSG_EMAIL_JA_CADASTRADO,
      });
      expect(await dataSource.query(`SELECT 1 FROM auth_users WHERE lower(email) = $1`, [MAIL(51)])).toHaveLength(1);
    });

    test("cadastros simultâneos com o mesmo e-mail: só um passa", async () => {
      const tentar = () => erro(() => cadastrarEmail.execute({ companyUuid: A, nome: "Teste Cadastro App Email Corrida", email: MAIL(52), senha: "segredo123" }));
      const resultados = await Promise.all([tentar(), tentar(), tentar()]);
      expect(resultados.filter((r) => r === null)).toHaveLength(1);
      expect(resultados.filter((r) => r?.status === 409)).toHaveLength(2);
    });

    test("validações: nome, e-mail, senha e tipo", async () => {
      const base = { companyUuid: A, nome: "Teste Cadastro App Email V", email: MAIL(53), senha: "segredo123" };
      expect(await erro(() => cadastrarEmail.execute({ ...base, nome: " " }))).toEqual({ status: 400, message: "Informe o nome" });
      expect(await erro(() => cadastrarEmail.execute({ ...base, email: "" }))).toEqual({ status: 400, message: "Informe o e-mail" });
      expect(await erro(() => cadastrarEmail.execute({ ...base, email: "nao-e-email" }))).toEqual({ status: 400, message: "E-mail inválido" });
      expect(await erro(() => cadastrarEmail.execute({ ...base, senha: "1234567" }))).toEqual({ status: 400, message: MSG_SENHA_CURTA });
      expect(await erro(() => cadastrarEmail.execute({ ...base, senha: 12345678 }))).toEqual({ status: 400, message: MSG_SENHA_CURTA });
      expect(await erro(() => cadastrarEmail.execute({ ...base, tipo: "XX" }))).toEqual({ status: 400, message: "Tipo inválido" });
      const { userUuid } = await cadastrarEmail.execute({ ...base, tipo: "PJ" });
      expect((await repo.porUsuario(A, userUuid))?.tipo).toBe("PJ");
    });
  });
});
