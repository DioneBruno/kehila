import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PlanosRepository } from "../planos.repository";
import { AlterarPlanoUsecase, DeletarPlanoUsecase, IncluirPlanoUsecase, ListarPlanosUsecase } from "../planos.usecases";

const A = "b0e70000-0000-4000-8000-0000000000a1";
const B = "b0e70000-0000-4000-8000-0000000000b1";
const USER = "b0e70000-0000-4000-8000-0000000000c1";

const TABELAS = [
  "servico_pedidos",
  "servico_prestador_servicos",
  "servico_prestadores",
  "servico_pessoas",
  "servico_config",
  "servico_arquivos",
  "servico_planos",
  "servico_servicos",
  "servico_grupos",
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

const valido = { nome: "Básico", prioridade: 1, atrasoAvisoMinutos: 30, valorMensal: 49.9, diasGratis: 7 };

describe("planos (painel)", () => {
  const repo = new PlanosRepository(new ConnectionHub({ database: dataSource }));
  const listar = new ListarPlanosUsecase(repo);
  const incluir = new IncluirPlanoUsecase(repo);
  const alterar = new AlterarPlanoUsecase(repo);
  const deletar = new DeletarPlanoUsecase(repo);

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [A, "test-serv-plano-a"],
      [B, "test-serv-plano-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Planos', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Usuário Servicos Planos') ON CONFLICT DO NOTHING`, [USER]);
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = $1`, [USER]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("inclui, devolve valor numérico e lista por prioridade inclusive inativos", async () => {
    const p = await incluir.execute({ companyUuid: A, ...valido });
    expect(p).toMatchObject({ nome: "Básico", prioridade: 1, atrasoAvisoMinutos: 30, valorMensal: 49.9, diasGratis: 7, ativo: true });
    await incluir.execute({ companyUuid: A, ...valido, nome: "Premium", prioridade: 2, ativo: false });
    const lista = await listar.execute(A);
    expect(lista.map((x) => [x.nome, x.valorMensal, x.ativo])).toEqual([
      ["Básico", 49.9, true],
      ["Premium", 49.9, false],
    ]);
  });

  test.each([
    ["nome vazio", { nome: " " }],
    ["nome com 61", { nome: "x".repeat(61) }],
    ["prioridade 0", { prioridade: 0 }],
    ["prioridade fracionada", { prioridade: 1.5 }],
    ["atraso negativo", { atrasoAvisoMinutos: -1 }],
    ["atraso acima de 10080", { atrasoAvisoMinutos: 10081 }],
    ["valor negativo", { valorMensal: -1 }],
    ["valor como texto", { valorMensal: "10" }],
    ["dias grátis negativo", { diasGratis: -1 }],
  ])("rejeita %s (400)", async (_nome, mudanca) => {
    expect((await erro(() => incluir.execute({ companyUuid: A, ...valido, ...mudanca })))?.status).toBe(400);
  });

  test("aceita os limites: atraso 0 e 10080, valor 0, dias grátis 0", async () => {
    expect(await erro(() => incluir.execute({ companyUuid: A, ...valido, atrasoAvisoMinutos: 10080, valorMensal: 0, diasGratis: 0 }))).toBeNull();
    expect(await erro(() => incluir.execute({ companyUuid: A, ...valido, prioridade: 2, atrasoAvisoMinutos: 0 }))).toBeNull();
  });

  test("prioridade repetida entre ativos é 409; inativo e outra empresa não contam", async () => {
    await incluir.execute({ companyUuid: A, ...valido });
    expect(await erro(() => incluir.execute({ companyUuid: A, ...valido, nome: "Outro" }))).toEqual({
      status: 409,
      message: "Já existe um plano com esta prioridade",
    });
    expect(await erro(() => incluir.execute({ companyUuid: A, ...valido, nome: "Inativo", ativo: false }))).toBeNull();
    expect(await erro(() => incluir.execute({ companyUuid: B, ...valido }))).toBeNull();
  });

  test("alterar parcial mantém o resto; mover para prioridade ocupada ou reativar em conflito é 409", async () => {
    const p1 = await incluir.execute({ companyUuid: A, ...valido });
    const p2 = await incluir.execute({ companyUuid: A, ...valido, nome: "Plus", prioridade: 2 });
    await alterar.execute({ companyUuid: A, uuid: p1.uuid, valorMensal: 99 });
    expect((await listar.execute(A))[0]).toMatchObject({ nome: "Básico", prioridade: 1, valorMensal: 99, diasGratis: 7 });
    const conflito = { status: 409, message: "Já existe um plano com esta prioridade" };
    expect(await erro(() => alterar.execute({ companyUuid: A, uuid: p2.uuid, prioridade: 1 }))).toEqual(conflito);
    await alterar.execute({ companyUuid: A, uuid: p2.uuid, ativo: false });
    await alterar.execute({ companyUuid: A, uuid: p2.uuid, prioridade: 1 });
    expect(await erro(() => alterar.execute({ companyUuid: A, uuid: p2.uuid, ativo: true }))).toEqual(conflito);
  });

  test("isolamento: plano de outra empresa não é listado, alterado nem excluído (404)", async () => {
    const doB = await incluir.execute({ companyUuid: B, ...valido });
    expect(await listar.execute(A)).toEqual([]);
    const esperado = { status: 404, message: "Plano não encontrado" };
    expect(await erro(() => alterar.execute({ companyUuid: A, uuid: doB.uuid, nome: "Invadido" }))).toEqual(esperado);
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: doB.uuid }))).toEqual(esperado);
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: "nao-e-uuid" }))).toEqual(esperado);
    expect(await listar.execute(B)).toHaveLength(1);
  });

  test("repositório: alterar plano que sumiu entre a leitura e o UPDATE (outra empresa ou excluído) → 404", async () => {
    const doB = await incluir.execute({ companyUuid: B, ...valido });
    const dados = { ...valido, ativo: true };
    expect(await erro(() => repo.alterar(A, doB.uuid, dados))).toEqual({ status: 404, message: "Plano não encontrado" });
    await repo.deletar(B, doB.uuid);
    expect(await erro(() => repo.alterar(B, doB.uuid, dados))).toEqual({ status: 404, message: "Plano não encontrado" });
    expect(await erro(() => repo.alterar(B, randomUUID(), dados))).toEqual({ status: 404, message: "Plano não encontrado" });
  });

  test("exclui plano sem uso (soft delete) e libera a prioridade; com prestador é 409", async () => {
    const livre = await incluir.execute({ companyUuid: A, ...valido });
    await deletar.execute({ companyUuid: A, uuid: livre.uuid });
    expect(await listar.execute(A)).toEqual([]);

    const usado = await incluir.execute({ companyUuid: A, ...valido });
    const pessoa = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Fulano', '65999990201')`,
      [pessoa, A, USER],
    );
    await dataSource.query(
      `INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, plano_uuid) VALUES ($1, $2, $3, 'aprovado', $4)`,
      [randomUUID(), A, pessoa, usado.uuid],
    );
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: usado.uuid }))).toEqual({ status: 409, message: "Plano em uso" });
    expect(await listar.execute(A)).toHaveLength(1);
  });
});
