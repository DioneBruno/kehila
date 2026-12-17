import dataSource from "src/@infra/database/datasource";

const companyA = "b0d70000-0000-4000-8000-0000000005a1";
const companyB = "b0d70000-0000-4000-8000-0000000005b1";
const userUuid = "b0d70000-0000-4000-8000-0000000005c1";
let seq = 0;
const uuid = () => `b0d70000-0000-4000-8000-${String(900000 + ++seq).padStart(12, "0")}`;

const TABELAS = [
  "servico_email_envios",
  "servico_ocorrencias",
  "servico_avaliacoes",
  "servico_mensagens",
  "servico_conversas",
  "servico_avisos",
  "servico_pedidos",
  "servico_prestador_cidades",
  "servico_prestador_categorias",
  "servico_prestadores",
  "servico_pessoas",
  "servico_arquivos",
  "servico_planos",
  "servico_categorias",
  "servico_config",
];

async function limpar() {
  for (const t of TABELAS) await dataSource.query(`DELETE FROM ${t} WHERE company_uuid IN ($1, $2)`, [companyA, companyB]);
}

async function codigoErro(fn: () => Promise<unknown>): Promise<string | undefined> {
  try {
    await fn();
  } catch (e: any) {
    return e.driverError?.code ?? e.code;
  }
  return undefined;
}

async function pessoa(company: string, telefone: string): Promise<string> {
  const id = uuid();
  const user = uuid();
  await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Teste Servicos') ON CONFLICT DO NOTHING`, [user]);
  await dataSource.query(
    `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Fulano', $4)`,
    [id, company, user, telefone],
  );
  return id;
}

async function pedido(company: string, cliente: string): Promise<string> {
  const cat = uuid();
  const id = uuid();
  await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome) VALUES ($1, $2, $3)`, [cat, company, `Cat ${cat}`]);
  await dataSource.query(
    `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, titulo, status) VALUES ($1, $2, $3, $4, 'Faxina', 'aberto')`,
    [id, company, cliente, cat],
  );
  return id;
}

describe("schema do módulo servicos", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [companyA, "test-serv-schema-a"],
      [companyB, "test-serv-schema-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Schema', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Usuário Servicos Schema') ON CONFLICT DO NOTHING`, [userUuid]);
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = 'Teste Servicos' OR uuid = $1`, [userUuid]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [companyA, companyB]);
    await dataSource.destroy();
  });

  test("telefone ativo duplicado na mesma empresa viola unique; em outra empresa é permitido", async () => {
    await pessoa(companyA, "65999990001");
    expect(await codigoErro(() => pessoa(companyA, "65999990001"))).toBe("23505");
    expect(await codigoErro(() => pessoa(companyB, "65999990001"))).toBeUndefined();
  });

  test("telefone de pessoa excluída pode ser reutilizado", async () => {
    const p = await pessoa(companyA, "65999990002");
    await dataSource.query(`UPDATE servico_pessoas SET deleted_at = now() WHERE uuid = $1`, [p]);
    expect(await codigoErro(() => pessoa(companyA, "65999990002"))).toBeUndefined();
  });

  test("nota fora de 1..5 viola check; segunda avaliação do pedido viola unique", async () => {
    const cliente = await pessoa(companyA, "65999990003");
    const prestadorPessoa = await pessoa(companyA, "65999990004");
    const prestador = uuid();
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado')`, [
      prestador,
      companyA,
      prestadorPessoa,
    ]);
    const ped = await pedido(companyA, cliente);
    const inserir = (nota: number) =>
      dataSource.query(
        `INSERT INTO servico_avaliacoes (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, nota) VALUES ($1, $2, $3, $4, $5, $6)`,
        [uuid(), companyA, ped, prestador, cliente, nota],
      );
    expect(await codigoErro(() => inserir(6))).toBe("23514");
    expect(await codigoErro(() => inserir(0))).toBe("23514");
    expect(await codigoErro(() => inserir(5))).toBeUndefined();
    expect(await codigoErro(() => inserir(4))).toBe("23505");
  });

  test("mensagem sem texto, arquivo nem sistema viola check", async () => {
    const cliente = await pessoa(companyA, "65999990005");
    const prestadorPessoa = await pessoa(companyA, "65999990006");
    const prestador = uuid();
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado')`, [
      prestador,
      companyA,
      prestadorPessoa,
    ]);
    const ped = await pedido(companyA, cliente);
    const conversa = uuid();
    await dataSource.query(
      `INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid, status) VALUES ($1, $2, $3, $4, 'ativa')`,
      [conversa, companyA, ped, prestador],
    );
    const msg = (texto: string | null, sistema: boolean) =>
      dataSource.query(
        `INSERT INTO servico_mensagens (uuid, company_uuid, conversa_uuid, autor_pessoa_uuid, texto, sistema) VALUES ($1, $2, $3, $4, $5, $6)`,
        [uuid(), companyA, conversa, cliente, texto, sistema],
      );
    expect(await codigoErro(() => msg(null, false))).toBe("23514");
    expect(await codigoErro(() => msg("oi", false))).toBeUndefined();
    expect(await codigoErro(() => msg(null, true))).toBeUndefined();
  });

  test("cor_primaria inválida viola check; hex válido é aceito; config é única por empresa", async () => {
    const inserir = (cor: string | null) =>
      dataSource.query(`INSERT INTO servico_config (uuid, company_uuid, nome_app, cor_primaria) VALUES ($1, $2, 'App', $3)`, [uuid(), companyA, cor]);
    expect(await codigoErro(() => inserir("azul"))).toBe("23514");
    expect(await codigoErro(() => inserir("#1a2B3c"))).toBeUndefined();
    expect(await codigoErro(() => inserir(null))).toBe("23505");
  });

  test("prioridade de plano ativo é única por empresa; inativo não conta", async () => {
    const plano = (prioridade: number, ativo: boolean) =>
      dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, ativo) VALUES ($1, $2, 'P', $3, $4)`, [
        uuid(),
        companyA,
        prioridade,
        ativo,
      ]);
    expect(await codigoErro(() => plano(1, true))).toBeUndefined();
    expect(await codigoErro(() => plano(1, true))).toBe("23505");
    expect(await codigoErro(() => plano(1, false))).toBeUndefined();
  });

  test("status de pedido inválido viola check", async () => {
    const cliente = await pessoa(companyA, "65999990007");
    const ped = await pedido(companyA, cliente);
    expect(await codigoErro(() => dataSource.query(`UPDATE servico_pedidos SET status = 'xyz' WHERE uuid = $1`, [ped]))).toBe("23514");
  });
});
