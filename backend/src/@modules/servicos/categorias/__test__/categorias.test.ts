import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { CategoriasRepository } from "../categorias.repository";
import { AlterarCategoriaUsecase, DeletarCategoriaUsecase, IncluirCategoriaUsecase, ListarCategoriasUsecase } from "../categorias.usecases";

const A = "b0d70000-0000-4000-8000-0000000006a1";
const B = "b0d70000-0000-4000-8000-0000000006b1";

const TABELAS = [
  "servico_pedidos",
  "servico_prestador_categorias",
  "servico_prestadores",
  "servico_pessoas",
  "servico_config",
  "servico_arquivos",
  "servico_planos",
  "servico_categorias",
];

async function limpar() {
  for (const t of TABELAS) await dataSource.query(`DELETE FROM ${t} WHERE company_uuid IN ($1, $2)`, [A, B]);
}

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

async function pessoa(company: string, telefone: string) {
  const id = randomUUID();
  const user = randomUUID();
  await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Usuário Servicos Categorias') ON CONFLICT DO NOTHING`, [user]);
  await dataSource.query(
    `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Fulano', $4)`,
    [id, company, user, telefone],
  );
  return id;
}

describe("categorias (painel)", () => {
  const repo = new CategoriasRepository(new ConnectionHub({ database: dataSource }));
  const listar = new ListarCategoriasUsecase(repo);
  const incluir = new IncluirCategoriaUsecase(repo);
  const alterar = new AlterarCategoriaUsecase(repo);
  const deletar = new DeletarCategoriaUsecase(repo);

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [A, "test-serv-cat-a"],
      [B, "test-serv-cat-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Categorias', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = 'Usuário Servicos Categorias'`);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("inclui com padrões, apara o nome e lista inclusive inativas, ordenadas", async () => {
    const c = await incluir.execute({ companyUuid: A, nome: "  Eletricista  " });
    expect(c).toMatchObject({ nome: "Eletricista", icone: null, ordem: 0, ativa: true });
    await incluir.execute({ companyUuid: A, nome: "Pintor", icone: "format_paint", ordem: -1, ativa: false });
    const lista = await listar.execute(A);
    expect(lista.map((x) => [x.nome, x.ativa])).toEqual([
      ["Pintor", false],
      ["Eletricista", true],
    ]);
  });

  test("valida o nome (1..80)", async () => {
    expect((await erro(() => incluir.execute({ companyUuid: A, nome: "   " })))?.status).toBe(400);
    expect((await erro(() => incluir.execute({ companyUuid: A, nome: "x".repeat(81) })))?.status).toBe(400);
    expect(await erro(() => incluir.execute({ companyUuid: A, nome: "x".repeat(80) }))).toBeNull();
  });

  test("nome duplicado na empresa, sem caixa, é 409; em outra empresa é permitido", async () => {
    await incluir.execute({ companyUuid: A, nome: "Encanador" });
    expect(await erro(() => incluir.execute({ companyUuid: A, nome: "ENCANADOR " }))).toEqual({
      status: 409,
      message: "Já existe uma categoria com este nome",
    });
    expect(await erro(() => incluir.execute({ companyUuid: B, nome: "Encanador" }))).toBeNull();
  });

  test("alterar parcial mantém o resto; renomear para nome existente é 409", async () => {
    const c = await incluir.execute({ companyUuid: A, nome: "Jardineiro", ordem: 3 });
    await incluir.execute({ companyUuid: A, nome: "Faxineira" });
    await alterar.execute({ companyUuid: A, uuid: c.uuid, ativa: false });
    expect((await listar.execute(A)).find((x) => x.uuid === c.uuid)).toMatchObject({ nome: "Jardineiro", ordem: 3, ativa: false });
    expect(await erro(() => alterar.execute({ companyUuid: A, uuid: c.uuid, nome: "faxineira" }))).toEqual({
      status: 409,
      message: "Já existe uma categoria com este nome",
    });
  });

  test("isolamento: categoria de outra empresa não é listada, alterada nem excluída (404)", async () => {
    const doB = await incluir.execute({ companyUuid: B, nome: "Só da B" });
    expect(await listar.execute(A)).toEqual([]);
    const esperado = { status: 404, message: "Categoria não encontrada" };
    expect(await erro(() => alterar.execute({ companyUuid: A, uuid: doB.uuid, nome: "Invadida" }))).toEqual(esperado);
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: doB.uuid }))).toEqual(esperado);
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: "nao-e-uuid" }))).toEqual(esperado);
    expect((await listar.execute(B))[0].nome).toBe("Só da B");
  });

  test("repositório: alterar categoria que sumiu entre a leitura e o UPDATE (outra empresa ou excluída) → 404", async () => {
    const doB = await incluir.execute({ companyUuid: B, nome: "Some" });
    const dados = { nome: "Outro", icone: null, ordem: 0, ativa: true };
    expect(await erro(() => repo.alterar(A, doB.uuid, dados))).toEqual({ status: 404, message: "Categoria não encontrada" });
    await repo.deletar(B, doB.uuid);
    expect(await erro(() => repo.alterar(B, doB.uuid, dados))).toEqual({ status: 404, message: "Categoria não encontrada" });
  });

  test("exclui categoria sem uso (soft delete) e libera o nome", async () => {
    const c = await incluir.execute({ companyUuid: A, nome: "Chaveiro" });
    await deletar.execute({ companyUuid: A, uuid: c.uuid });
    expect(await listar.execute(A)).toEqual([]);
    expect(await erro(() => incluir.execute({ companyUuid: A, nome: "Chaveiro" }))).toBeNull();
  });

  test("não exclui categoria com pedido ou com prestador ligado (409)", async () => {
    const comPedido = await incluir.execute({ companyUuid: A, nome: "Com pedido" });
    const comPrestador = await incluir.execute({ companyUuid: A, nome: "Com prestador" });
    const cliente = await pessoa(A, "65999990101");
    await dataSource.query(
      `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, titulo) VALUES ($1, $2, $3, $4, 'Faxina')`,
      [randomUUID(), A, cliente, comPedido.uuid],
    );
    const prestador = randomUUID();
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado')`, [
      prestador,
      A,
      await pessoa(A, "65999990102"),
    ]);
    await dataSource.query(`INSERT INTO servico_prestador_categorias (uuid, company_uuid, prestador_uuid, categoria_uuid) VALUES ($1, $2, $3, $4)`, [
      randomUUID(),
      A,
      prestador,
      comPrestador.uuid,
    ]);
    const esperado = { status: 409, message: "Categoria em uso: desative em vez de excluir" };
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: comPedido.uuid }))).toEqual(esperado);
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: comPrestador.uuid }))).toEqual(esperado);
    expect(await listar.execute(A)).toHaveLength(2);
  });
});
