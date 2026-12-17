import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PessoasRepository } from "../pessoas.repository";
import { CadastrarClienteUsecase, MeuPerfilUsecase } from "../pessoas.usecases";

const A = "b0d70000-0000-4000-8000-0000000007a1";
const B = "b0d70000-0000-4000-8000-0000000007b1";
const CPF_VALIDO = "12345678909";
// Telefones e e-mails exclusivos deste teste (DDD 99 fictício).
const TEL = (n: number) => `9998800${String(n).padStart(4, "0")}`;
const MAIL = (n: number) => `teste-cadastro-app-${n}@teste.invalid`;

const emailsTeste = `teste-cadastro-app-%@teste.invalid`;

async function limparUsuarios() {
  const ids = (await dataSource.query(`SELECT uuid FROM auth_users WHERE phone LIKE '999880%' OR email LIKE $1 OR name LIKE 'Teste Cadastro App%'`, [emailsTeste])).map(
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
    const saida = await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Um", telefone: TEL(1), email: MAIL(1) });
    expect(saida.telefone).toBe("(99) 9****-0001");
    expect(saida.telefone).not.toContain(TEL(1));
    expect(enviar.execute).toHaveBeenCalledWith({ companyUuid: A, username: TEL(1) });

    const [user] = await dataSource.query(`SELECT uuid, phone, cpf, email FROM auth_users WHERE phone = $1`, [TEL(1)]);
    expect(user.cpf).toBeNull();
    expect(user.email).toBe(MAIL(1));
    const [vinculo] = await dataSource.query(`SELECT roles, is_accepted FROM auth_users_companies WHERE user_uuid = $1 AND company_uuid = $2`, [user.uuid, A]);
    expect(vinculo.is_accepted).toBe(true);
    expect(typeof vinculo.roles === "string" ? JSON.parse(vinculo.roles) : vinculo.roles).toEqual(["usuario-externo"]);
    const [pessoa] = await dataSource.query(`SELECT tipo, eh_cliente, eh_prestador, telefone FROM servico_pessoas WHERE user_uuid = $1 AND company_uuid = $2`, [user.uuid, A]);
    expect(pessoa).toMatchObject({ tipo: "PF", eh_cliente: true, eh_prestador: false, telefone: TEL(1) });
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

  test("e-mail que já pertence a outro auth_users → 409 e esse usuário não é reaproveitado nem alterado", async () => {
    for (const phone of [null, TEL(70), "(99) 98800-0071"]) {
      const dono = randomUUID();
      await dataSource.query(`INSERT INTO auth_users (uuid, name, email, phone) VALUES ($1, 'Teste Cadastro App Dono', $2, $3)`, [dono, MAIL(7), phone]);
      const e = await erro(() => cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Sete", telefone: TEL(5), email: MAIL(7) }));
      expect(e).toEqual({ status: 409, message: "Este e-mail já está em uso. Cadastre sem e-mail ou entre com o código." });
      const [u] = await dataSource.query(`SELECT phone FROM auth_users WHERE uuid = $1`, [dono]);
      expect(u.phone).toBe(phone);
      expect(await dataSource.query(`SELECT 1 FROM auth_users_companies WHERE user_uuid = $1`, [dono])).toHaveLength(0);
      await dataSource.query(`DELETE FROM auth_users WHERE uuid = $1`, [dono]);
    }
    expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE company_uuid = $1`, [A])).toHaveLength(0);
    expect(enviar.execute).not.toHaveBeenCalled();
  });

  test("usuário achado pelo celular que já tem aquele e-mail é aceito", async () => {
    const dono = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name, email, phone) VALUES ($1, 'Teste Cadastro App Mesmo', $2, $3)`, [dono, MAIL(8), TEL(8)]);
    await cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App Mesmo", telefone: TEL(8), email: MAIL(8) });
    expect(await dataSource.query(`SELECT 1 FROM servico_pessoas WHERE user_uuid = $1`, [dono])).toHaveLength(1);
  });

  test("valida nome, celular, e-mail e tipo", async () => {
    expect((await erro(() => cadastrar.execute({ companyUuid: A, nome: "", telefone: TEL(8) })))?.status).toBe(400);
    expect(await erro(() => cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App", telefone: "123" }))).toEqual({ status: 400, message: "Celular inválido" });
    expect((await erro(() => cadastrar.execute({ companyUuid: A, nome: "Teste Cadastro App", telefone: TEL(8), email: "xx" })))?.status).toBe(400);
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
});
