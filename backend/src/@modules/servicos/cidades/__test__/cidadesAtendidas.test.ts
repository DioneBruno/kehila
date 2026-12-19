import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { CidadesAtendidasRepository } from "../cidadesAtendidas.repository";
import {
  AlterarCidadeAtendidaUsecase,
  DeletarCidadeAtendidaUsecase,
  IncluirCidadeAtendidaUsecase,
  ListarCidadesAtendidasUsecase,
  LocalizarCidadeUsecase,
} from "../cidadesAtendidas.usecases";

const A = "b0e80000-0000-4000-8000-0000000000a1";
const B = "b0e80000-0000-4000-8000-0000000000b1";
const CUIABA = 5103403;
const VARZEA = 5108402;

const quadrado = (lat: number, lng: number, d = 0.1) => [
  { latitude: lat + d, longitude: lng - d },
  { latitude: lat + d, longitude: lng + d },
  { latitude: lat - d, longitude: lng + d },
  { latitude: lat - d, longitude: lng - d },
];

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

describe("cidades atendidas (painel) e localização por perímetro", () => {
  const repo = new CidadesAtendidasRepository(new ConnectionHub({ database: dataSource }));
  const listar = new ListarCidadesAtendidasUsecase(repo);
  const incluir = new IncluirCidadeAtendidaUsecase(repo);
  const alterar = new AlterarCidadeAtendidaUsecase(repo);
  const deletar = new DeletarCidadeAtendidaUsecase(repo);
  const localizar = new LocalizarCidadeUsecase(repo);

  const limpar = () => dataSource.query(`DELETE FROM servico_cidades WHERE company_uuid IN ($1, $2)`, [A, B]);

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [A, "test-serv-cidades-a"],
      [B, "test-serv-cidades-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Cidades', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await limpar();
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("inclui com nome e UF do IBGE e vários polígonos; lista só da empresa", async () => {
    const criada = await incluir.execute({ companyUuid: A, cidadeIbge: CUIABA, poligonos: [quadrado(-15.6, -56.1), quadrado(-15.4, -56.3, 0.05)] });
    expect(criada).toMatchObject({ ibge: CUIABA, nome: "Cuiabá", uf: "MT" });
    await incluir.execute({ companyUuid: B, cidadeIbge: VARZEA, poligonos: [] });
    const lista = await listar.execute(A);
    expect(lista).toHaveLength(1);
    expect(lista[0].poligonos).toHaveLength(2);
    expect(lista[0].poligonos[0][0]).toEqual({ latitude: -15.5, longitude: -56.2 });
  });

  test("mesma cidade duas vezes na empresa → 409; cidade inválida → 400", async () => {
    await incluir.execute({ companyUuid: A, cidadeIbge: CUIABA, poligonos: [] });
    expect(await erro(() => incluir.execute({ companyUuid: A, cidadeIbge: CUIABA, poligonos: [] }))).toEqual({ status: 409, message: "Esta cidade já está cadastrada" });
    expect(await erro(() => incluir.execute({ companyUuid: A, cidadeIbge: 1, poligonos: [] }))).toEqual({ status: 400, message: "Cidade inválida" });
  });

  test("altera polígonos, exclui; de outra empresa ou inexistente → 404", async () => {
    const c = await incluir.execute({ companyUuid: A, cidadeIbge: CUIABA, poligonos: [] });
    await alterar.execute({ companyUuid: A, uuid: c.uuid, cidadeIbge: CUIABA, poligonos: [quadrado(-15.6, -56.1)] });
    expect((await listar.execute(A))[0].poligonos).toHaveLength(1);
    expect(await erro(() => alterar.execute({ companyUuid: B, uuid: c.uuid, cidadeIbge: CUIABA, poligonos: [] }))).toEqual({ status: 404, message: "Cidade não encontrada" });
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: randomUUID() }))).toEqual({ status: 404, message: "Cidade não encontrada" });
    expect(await erro(() => deletar.execute({ companyUuid: A, uuid: "x" }))).toEqual({ status: 404, message: "Cidade não encontrada" });
    await deletar.execute({ companyUuid: A, uuid: c.uuid });
    expect(await listar.execute(A)).toEqual([]);
    // Excluída, pode ser cadastrada de novo.
    await incluir.execute({ companyUuid: A, cidadeIbge: CUIABA, poligonos: [] });
  });

  test("localizar: a cidade cujo polígono contém o ponto; fora de todos ou de outra empresa → null", async () => {
    await incluir.execute({ companyUuid: A, cidadeIbge: CUIABA, poligonos: [quadrado(-15.6, -56.1), quadrado(-14, -55, 0.05)] });
    await incluir.execute({ companyUuid: A, cidadeIbge: VARZEA, poligonos: [quadrado(-15.65, -56.35, 0.05)] });
    expect(await localizar.execute(A, { latitude: -15.6, longitude: -56.1 })).toEqual({ ibge: CUIABA, nome: "Cuiabá", uf: "MT" });
    expect(await localizar.execute(A, { latitude: -14.01, longitude: -55.01 })).toEqual({ ibge: CUIABA, nome: "Cuiabá", uf: "MT" });
    expect((await localizar.execute(A, { latitude: -15.66, longitude: -56.34 }))?.ibge).toBe(VARZEA);
    expect(await localizar.execute(A, { latitude: -10, longitude: -50 })).toBeNull();
    expect(await localizar.execute(B, { latitude: -15.6, longitude: -56.1 })).toBeNull();
  });
});
