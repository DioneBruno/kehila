import dataSource from "src/@infra/database/datasource";
import { criarArvore } from "./arvore.fixture";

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
  "servico_prestador_servicos",
  "servico_prestadores",
  "servico_pessoas",
  "servico_arquivos",
  "servico_planos",
  "servico_servicos",
  "servico_grupos",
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
  const arvore = await criarArvore(company);
  const id = uuid();
  await dataSource.query(
    `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo, status) VALUES ($1, $2, $3, $4, $5, 'Faxina', 'aberto')`,
    [id, company, cliente, arvore.categoriaUuid, arvore.servicosUuids[0]],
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
  test("identidade Google: (provedor, sub) e (user, provedor) são únicos entre ativas", async () => {
    const u1 = uuid();
    const u2 = uuid();
    for (const u of [u1, u2]) await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Teste Identidade') ON CONFLICT DO NOTHING`, [u]);
    const sub = `sub-${u1}`;
    const inserir = (user: string, s: string) =>
      dataSource.query(`INSERT INTO auth_user_identidades (uuid, user_uuid, provedor, sub, email) VALUES ($1, $2, 'google', $3, 'a@b.com')`, [uuid(), user, s]);
    try {
      expect(await codigoErro(() => inserir(u1, sub))).toBeUndefined();
      expect(await codigoErro(() => inserir(u2, sub))).toBe("23505");
      expect(await codigoErro(() => inserir(u1, `${sub}-outro`))).toBe("23505");
      await dataSource.query(`UPDATE auth_user_identidades SET deleted_at = now() WHERE user_uuid = $1`, [u1]);
      expect(await codigoErro(() => inserir(u2, sub))).toBeUndefined();
    } finally {
      await dataSource.query(`DELETE FROM auth_users WHERE uuid IN ($1, $2)`, [u1, u2]);
    }
  });

  test("telefone da pessoa pode ser nulo e várias pessoas da empresa podem ficar sem telefone", async () => {
    const inserir = async () => {
      const user = uuid();
      await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Teste Sem Telefone') ON CONFLICT DO NOTHING`, [user]);
      await dataSource.query(
        `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Sem Fone', NULL)`,
        [uuid(), companyA, user],
      );
    };
    expect(await codigoErro(inserir)).toBeUndefined();
    expect(await codigoErro(inserir)).toBeUndefined();
  });

  test("servico_config tem google_client_id", async () => {
    const [coluna] = await dataSource.query(
      `SELECT character_maximum_length AS tam, is_nullable FROM information_schema.columns WHERE table_name = 'servico_config' AND column_name = 'google_client_id'`,
    );
    expect(coluna).toEqual({ tam: 200, is_nullable: "YES" });
  });

  test("servico_config tem google_maps_key", async () => {
    const [coluna] = await dataSource.query(
      `SELECT character_maximum_length AS tam, is_nullable FROM information_schema.columns WHERE table_name = 'servico_config' AND column_name = 'google_maps_key'`,
    );
    expect(coluna).toEqual({ tam: 100, is_nullable: "YES" });
  });

  test("pedido sem servico_uuid viola not null", async () => {
    const cliente = await pessoa(companyA, "65999990008");
    const arvore = await criarArvore(companyA);
    const inserir = () =>
      dataSource.query(`INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, titulo) VALUES ($1, $2, $3, $4, 'Faxina')`, [
        uuid(),
        companyA,
        cliente,
        arvore.categoriaUuid,
      ]);
    expect(await codigoErro(inserir)).toBe("23502");
  });

  test("nome de grupo é único por categoria sem diferenciar maiúsculas; excluído não conta", async () => {
    const arvore = await criarArvore(companyA);
    const inserir = (nome: string) =>
      dataSource.query(`INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome) VALUES ($1, $2, $3, $4)`, [
        uuid(),
        companyA,
        arvore.categoriaUuid,
        nome,
      ]);
    expect(await codigoErro(() => inserir("Limpeza"))).toBeUndefined();
    expect(await codigoErro(() => inserir("LIMPEZA"))).toBe("23505");
    await dataSource.query(`UPDATE servico_grupos SET deleted_at = now() WHERE categoria_uuid = $1 AND nome = 'Limpeza'`, [arvore.categoriaUuid]);
    expect(await codigoErro(() => inserir("limpeza"))).toBeUndefined();
    const outra = await criarArvore(companyA);
    expect(
      await codigoErro(() =>
        dataSource.query(`INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome) VALUES ($1, $2, $3, 'limpeza')`, [
          uuid(),
          companyA,
          outra.categoriaUuid,
        ]),
      ),
    ).toBeUndefined();
  });

  test("nome de serviço é único por grupo sem diferenciar maiúsculas; excluído não conta", async () => {
    const arvore = await criarArvore(companyA, { servicos: 0 });
    const inserir = (nome: string) =>
      dataSource.query(`INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome) VALUES ($1, $2, $3, $4)`, [uuid(), companyA, arvore.grupoUuid, nome]);
    expect(await codigoErro(() => inserir("Faxina"))).toBeUndefined();
    expect(await codigoErro(() => inserir("faxina"))).toBe("23505");
    await dataSource.query(`UPDATE servico_servicos SET deleted_at = now() WHERE grupo_uuid = $1`, [arvore.grupoUuid]);
    expect(await codigoErro(() => inserir("FAXINA"))).toBeUndefined();
  });

  test("prestador não pode ter o mesmo serviço ativo duas vezes", async () => {
    const pessoaPrestador = await pessoa(companyA, "65999990009");
    const prestador = uuid();
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado')`, [
      prestador,
      companyA,
      pessoaPrestador,
    ]);
    const arvore = await criarArvore(companyA);
    const ligar = () =>
      dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES ($1, $2, $3, $4)`, [
        uuid(),
        companyA,
        prestador,
        arvore.servicosUuids[0],
      ]);
    expect(await codigoErro(ligar)).toBeUndefined();
    expect(await codigoErro(ligar)).toBe("23505");
  });

  test("servico_prestador_categorias não existe mais", async () => {
    const [linha] = await dataSource.query(`SELECT to_regclass('servico_prestador_categorias') AS tabela`);
    expect(linha.tabela).toBeNull();
  });
});
