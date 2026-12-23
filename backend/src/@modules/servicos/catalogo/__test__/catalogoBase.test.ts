import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ArvoreRepository } from "../../arvore/arvore.repository";
import catalogoArquivo from "../../categorias/seed-service-catalog.json";
import { CatalogoBase, ImportarCatalogoBaseUsecase, lerCatalogo } from "../catalogoBase.usecase";

const C = "b0f30000-0000-4000-8000-0000000000c1";
const D = "b0f30000-0000-4000-8000-0000000000d1";
const NOME_USER = "Usuário Servicos Catalogo Base";
const TABELAS = ["servico_prestador_servicos", "servico_prestadores", "servico_pessoas", "servico_servicos", "servico_grupos", "servico_categorias"];

async function limpar() {
  for (const t of TABELAS) await dataSource.query(`DELETE FROM ${t} WHERE company_uuid IN ($1, $2)`, [C, D]);
}

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

function item(nome: string, ordem = 1, ativo = true) {
  return { nome, ordem, ativo };
}

/** Casa › Hidráulica (Vazamento, Torneira inativa) e Elétrica (Tomada); Aulas › Idiomas (Inglês). */
const PEQUENO: CatalogoBase = {
  categorias: [
    {
      ...item("Casa", 1),
      grupos: [
        { ...item("Hidráulica", 1), servicos: [item("Vazamento", 1), item("Torneira", 2, false)] },
        { ...item("Elétrica", 2), servicos: [item("Tomada", 1)] },
      ],
    },
    { ...item("Aulas", 2, false), grupos: [{ ...item("Idiomas", 1), servicos: [item("Inglês", 1)] }] },
  ],
};

async function linhas(tabela: string, company = C) {
  return dataSource.query(`SELECT * FROM ${tabela} WHERE company_uuid = $1 AND deleted_at IS NULL ORDER BY nome`, [company]);
}

describe("catálogo base de serviços", () => {
  const repo = new ArvoreRepository(new ConnectionHub({ database: dataSource }));

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [C, "test-serv-catalogo-c"],
      [D, "test-serv-catalogo-d"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Catalogo', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
  });

  beforeEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = $1`, [NOME_USER]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [C, D]);
    await dataSource.destroy();
  });

  test("o arquivo do repositório é válido e bate com as contagens do metadata", () => {
    const catalogo = lerCatalogo(catalogoArquivo);
    const grupos = catalogo.categorias.flatMap((c) => c.grupos);
    const servicos = grupos.flatMap((g) => g.servicos);
    expect(catalogo.categorias).toHaveLength(catalogoArquivo.metadata.counts.categories);
    expect(grupos).toHaveLength(catalogoArquivo.metadata.counts.groups);
    expect(servicos).toHaveLength(catalogoArquivo.metadata.counts.services);
    expect(servicos.filter((s) => !s.ativo).length).toBeGreaterThan(0);
    const semIcone = [...catalogo.categorias, ...grupos, ...servicos].filter((i) => !i.icone).map((i) => i.nome);
    expect(semIcone).toEqual([]);
  });

  test("ícone do catálogo: entra nos itens novos e, nos existentes, só preenche o que está vazio", async () => {
    const comIcones: CatalogoBase = {
      categorias: [
        {
          ...item("Casa", 1),
          icone: "home",
          grupos: [{ ...item("Hidráulica", 1), icone: "plumbing", servicos: [{ ...item("Vazamento", 1), icone: "water_drop" }] }],
        },
        { ...item("Aulas", 2), icone: "school", grupos: [{ ...item("Idiomas", 1), icone: "translate", servicos: [item("Inglês", 1)] }] },
      ],
    };
    const casa = randomUUID();
    const hidraulica = randomUUID();
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, icone) VALUES ($1, $2, 'Casa', 'cottage')`, [casa, C]);
    await dataSource.query(`INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome) VALUES ($1, $2, $3, 'Hidráulica')`, [
      hidraulica,
      C,
      casa,
    ]);
    await new ImportarCatalogoBaseUsecase(repo, comIcones).execute(C);
    expect((await linhas("servico_categorias")).map((c: any) => [c.nome, c.icone])).toEqual([
      ["Aulas", "school"],
      ["Casa", "cottage"],
    ]);
    expect((await linhas("servico_grupos")).map((g: any) => [g.nome, g.icone])).toEqual([
      ["Hidráulica", "plumbing"],
      ["Idiomas", "translate"],
    ]);
    expect((await linhas("servico_servicos")).map((s: any) => [s.nome, s.icone])).toEqual([
      ["Inglês", null],
      ["Vazamento", "water_drop"],
    ]);
  });

  test("banco vazio: cria tudo com ordem e ativo do arquivo, sem ícone", async () => {
    const r = await new ImportarCatalogoBaseUsecase(repo, PEQUENO).execute(C);
    expect(r).toEqual({ categorias: 2, grupos: 3, servicos: 4, existentes: 0, ligados: 0 });
    const categorias = await linhas("servico_categorias");
    expect(categorias.map((c: any) => [c.nome, c.ordem, c.ativa, c.icone])).toEqual([
      ["Aulas", 2, false, null],
      ["Casa", 1, true, null],
    ]);
    const servicos = await linhas("servico_servicos");
    expect(servicos.map((s: any) => [s.nome, s.ordem, s.ativo])).toEqual([
      ["Inglês", 1, true],
      ["Tomada", 1, true],
      ["Torneira", 2, false],
      ["Vazamento", 1, true],
    ]);
    expect(await linhas("servico_servicos", D)).toEqual([]);
  });

  test("segunda vez não cria nada: tudo conta como existente", async () => {
    const usecase = new ImportarCatalogoBaseUsecase(repo, PEQUENO);
    await usecase.execute(C);
    expect(await usecase.execute(C)).toEqual({ categorias: 0, grupos: 0, servicos: 0, existentes: 9, ligados: 0 });
    expect(await linhas("servico_servicos")).toHaveLength(4);
  });

  test("existente com outra caixa é reaproveitado sem mudar nome, ordem, ativo nem ícone", async () => {
    const casa = randomUUID();
    const hidraulica = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_categorias (uuid, company_uuid, nome, icone, ordem, ativa) VALUES ($1, $2, 'CASA', 'home', 9, false)`,
      [casa, C],
    );
    await dataSource.query(
      `INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome, ordem, ativo) VALUES ($1, $2, $3, 'hidráulica', 7, false)`,
      [hidraulica, C, casa],
    );
    const r = await new ImportarCatalogoBaseUsecase(repo, PEQUENO).execute(C);
    expect(r).toEqual({ categorias: 1, grupos: 2, servicos: 4, existentes: 2, ligados: 0 });
    const [cat] = await dataSource.query(`SELECT nome, icone, ordem, ativa FROM servico_categorias WHERE uuid = $1`, [casa]);
    expect(cat).toEqual({ nome: "CASA", icone: "home", ordem: 9, ativa: false });
    const [grp] = await dataSource.query(`SELECT nome, ordem, ativo FROM servico_grupos WHERE uuid = $1`, [hidraulica]);
    expect(grp).toEqual({ nome: "hidráulica", ordem: 7, ativo: false });
    const doGrupo = await dataSource.query(`SELECT nome FROM servico_servicos WHERE grupo_uuid = $1 ORDER BY nome`, [hidraulica]);
    expect(doGrupo.map((s: any) => s.nome)).toEqual(["Torneira", "Vazamento"]);
  });

  test("categoria excluída (soft delete) não é reaproveitada: o catálogo cria outra", async () => {
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, deleted_at) VALUES ($1, $2, 'Casa', now())`, [randomUUID(), C]);
    expect((await new ImportarCatalogoBaseUsecase(repo, PEQUENO).execute(C)).categorias).toBe(2);
  });

  test("serviço novo em grupo existente liga quem tinha o grupo todo", async () => {
    const casa = randomUUID();
    const hidraulica = randomUUID();
    const vazamento = randomUUID();
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome) VALUES ($1, $2, 'Casa')`, [casa, C]);
    await dataSource.query(`INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome) VALUES ($1, $2, $3, 'Hidráulica')`, [
      hidraulica,
      C,
      casa,
    ]);
    await dataSource.query(`INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome) VALUES ($1, $2, $3, 'Vazamento')`, [
      vazamento,
      C,
      hidraulica,
    ]);
    const user = randomUUID();
    const pessoa = randomUUID();
    const prestador = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, $2)`, [user, NOME_USER]);
    await dataSource.query(
      `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', 'Fulano', '65999990001')`,
      [pessoa, C, user],
    );
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado')`, [
      prestador,
      C,
      pessoa,
    ]);
    await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES ($1, $2, $3, $4)`, [
      randomUUID(),
      C,
      prestador,
      vazamento,
    ]);
    const r = await new ImportarCatalogoBaseUsecase(repo, PEQUENO).execute(C);
    expect(r.ligados).toBe(1);
    const marcados = await dataSource.query(
      `SELECT s.nome FROM servico_prestador_servicos ps JOIN servico_servicos s ON s.uuid = ps.servico_uuid
       WHERE ps.prestador_uuid = $1 AND ps.deleted_at IS NULL ORDER BY s.nome`,
      [prestador],
    );
    expect(marcados.map((m: any) => m.nome)).toEqual(["Torneira", "Vazamento"]);
  });

  test("catálogo inválido é recusado antes de gravar", async () => {
    const ruim = {
      categories: [{ name: "Casa", sortOrder: 1, isActive: true, groups: [{ name: " ", sortOrder: 1, isActive: true, services: [] }] }],
    };
    expect(() => lerCatalogo(ruim)).toThrow("Catálogo base inválido");
    expect(() => lerCatalogo({ categories: [{ name: "X", icon: "Não é ícone", sortOrder: 1, isActive: true, groups: [] }] })).toThrow(
      "Catálogo base inválido",
    );
    expect(() => lerCatalogo({ categories: "x" })).toThrow("Catálogo base inválido");
    const repetido = {
      categories: [
        { name: "Casa", sortOrder: 1, isActive: true, groups: [] },
        { name: "CASA", sortOrder: 2, isActive: true, groups: [] },
      ],
    };
    expect(() => lerCatalogo(repetido)).toThrow("Catálogo base inválido");
    expect(await erro(() => new ImportarCatalogoBaseUsecase(repo, PEQUENO).execute(""))).toEqual({
      status: 401,
      message: "Empresa não identificada",
    });
    expect(await linhas("servico_categorias")).toEqual([]);
  });

  test("catálogo do arquivo inteiro entra numa empresa vazia", async () => {
    const r = await new ImportarCatalogoBaseUsecase(repo).execute(C);
    expect(r).toEqual({ categorias: 10, grupos: 79, servicos: 294, existentes: 0, ligados: 0 });
    const [{ inativos }] = await dataSource.query(`SELECT count(*)::int AS inativos FROM servico_servicos WHERE company_uuid = $1 AND NOT ativo`, [
      C,
    ]);
    expect(inativos).toBe(58);
  });
});
