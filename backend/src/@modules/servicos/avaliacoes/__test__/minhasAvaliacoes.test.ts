import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { criarArvore } from "../../__test__/arvore.fixture";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MinhasAvaliacoesRepository } from "../avaliacoes.repository";
import { MinhasAvaliacoesUsecase } from "../avaliacoes.usecases";

const id = (n: number) => `b0e50000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const NOME_USER = "Usuário Servicos MinhasAval";
const TABELAS = ["servico_avaliacoes", "servico_pedidos", "servico_prestadores", "servico_pessoas", "servico_servicos", "servico_grupos", "servico_categorias"];

async function limpar() {
  for (const t of TABELAS) await dataSource.query(`DELETE FROM ${t} WHERE company_uuid IN ($1, $2)`, [A, B]);
}

async function erro(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

describe("minhas avaliações (prestador)", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const minhas = new MinhasAvaliacoesUsecase(new MinhasAvaliacoesRepository(hub));
  let n = 0;
  const servicoDaCategoria = new Map<string, string>();

  async function pessoa(company = A, prestador = true) {
    const user = randomUUID();
    const uuid = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, $2)`, [user, NOME_USER]);
    await dataSource.query(
      `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, eh_cliente, eh_prestador) VALUES ($1, $2, $3, 'PF', 'Pessoa', $4, true, $5)`,
      [uuid, company, user, `1197710${String(++n).padStart(4, "0")}`, prestador],
    );
    if (!prestador) return { uuid, prestador: null as string | null };
    const pr = randomUUID();
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado')`, [pr, company, uuid]);
    return { uuid, prestador: pr as string | null };
  }
  async function avaliacao(company: string, prestadorUuid: string, clienteUuid: string, cat: string, nota: number, comentario: string, oculto = false, createdAt = "now()") {
    const pedido = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo, descricao, cidade, uf, cidade_ibge, status) VALUES ($1, $2, $3, $4, $6, 'Pedido ' || $5::text, 'D', 'São Paulo', 'SP', '3550308', 'avaliado')`,
      [pedido, company, clienteUuid, cat, nota, servicoDaCategoria.get(cat)],
    );
    const uuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_avaliacoes (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, nota, comentario, comentario_oculto, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, ${createdAt}::timestamp)`,
      [uuid, company, pedido, prestadorUuid, clienteUuid, nota, comentario, oculto],
    );
    return uuid;
  }
  async function categoria(company = A) {
    const { categoriaUuid, servicosUuids } = await criarArvore(company);
    servicoDaCategoria.set(categoriaUuid, servicosUuids[0]);
    return categoriaUuid;
  }

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [uuid, tenant] of [
      [A, "test-serv-minhaval-a"],
      [B, "test-serv-minhaval-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos MinhasAval', '00000000000000') ON CONFLICT DO NOTHING`,
        [uuid, tenant],
      );
    }
  });
  afterEach(limpar);
  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = $1`, [NOME_USER]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("traz só as avaliações do próprio prestador, com média e quantidade; comentário oculto vem sem texto", async () => {
    const cat = await categoria();
    const cliente = await pessoa(A, false);
    const eu = await pessoa();
    const outro = await pessoa();
    await avaliacao(A, eu.prestador!, cliente.uuid, cat, 5, "Excelente", false, "'2026-01-02'");
    await avaliacao(A, eu.prestador!, cliente.uuid, cat, 3, "Texto secreto", true, "'2026-01-01'");
    await avaliacao(A, outro.prestador!, cliente.uuid, cat, 1, "De outro prestador");
    await dataSource.query(`UPDATE servico_prestadores SET nota_media = 4.00, avaliacoes_qtd = 2 WHERE uuid = $1`, [eu.prestador]);

    const r = await minhas.execute(A, eu.uuid, {});
    expect(r.meta).toEqual({ total: 2, notaMedia: 4 });
    expect(r.data.map((a) => [a.nota, a.comentario, a.comentarioOculto])).toEqual([
      [5, "Excelente", false],
      [3, null, true],
    ]);
    expect(JSON.stringify(r)).not.toContain("secreto");
    expect(JSON.stringify(r)).not.toContain("outro prestador");
  });

  test("pagina; quem ainda não tem avaliações recebe lista vazia e média nula", async () => {
    const cat = await categoria();
    const cliente = await pessoa(A, false);
    const eu = await pessoa();
    expect(await minhas.execute(A, eu.uuid, {})).toEqual({ data: [], meta: { total: 0, notaMedia: null } });
    await avaliacao(A, eu.prestador!, cliente.uuid, cat, 4, "a", false, "'2026-01-02'");
    await avaliacao(A, eu.prestador!, cliente.uuid, cat, 2, "b", false, "'2026-01-01'");
    const p2 = await minhas.execute(A, eu.uuid, { pagina: "2", porPagina: "1" });
    expect(p2.data.map((a) => a.nota)).toEqual([2]);
  });

  test("quem não é prestador (ou é de outra empresa) → 403", async () => {
    const cliente = await pessoa(A, false);
    const deB = await pessoa(B);
    expect(await erro(() => minhas.execute(A, cliente.uuid, {}))).toMatchObject({ status: 403 });
    expect(await erro(() => minhas.execute(A, deB.uuid, {}))).toMatchObject({ status: 403 });
  });
});
