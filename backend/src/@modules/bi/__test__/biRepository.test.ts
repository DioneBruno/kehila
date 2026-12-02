import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { BiEntity } from "../bi.enitty";
import { BiRepository } from "../biRepostiory";

const empresaA = randomUUID();
const empresaB = randomUUID();
const biA = randomUUID();
const biB = randomUUID();
// Palavra única para a pesquisa não depender dos BIs que já existem no banco.
const marcador = `zz${randomUUID().replace(/-/g, "")}`;

const novoBi = (companyUuid: string, uuid: string) =>
  new BiEntity({
    companyUuid,
    uuid,
    gateway: "metabase",
    titulo: `000 ${marcador}`,
    descricao: "teste",
    referencia: { tipo: "dashboard", valor: "1" },
  });

describe("BiRepository (banco)", () => {
  let repo: BiRepository;

  beforeAll(async () => {
    await dataSource.initialize();
    repo = new BiRepository(dataSource);
    for (const bi of [novoBi(empresaA, biA), novoBi(empresaB, biB)]) {
      await dataSource.query(
        `INSERT INTO bi_sumario (uuid, company_uuid, gateway, referencia, titulo, descricao) VALUES ($1, $2, $3, $4, $5, $6)`,
        [bi.uuid(), bi.companyUuid(), bi.gateway(), bi.referencia(), bi.titulo(), bi.descricao()],
      );
    }
  });

  afterAll(async () => {
    await dataSource.query(`DELETE FROM bi_sumario WHERE company_uuid = ANY($1::uuid[])`, [[empresaA, empresaB]]);
    await dataSource.destroy();
  });

  test("biListar devolve só os BIs da empresa", async () => {
    const { data } = await repo.biListar(empresaA, randomUUID(), {});
    expect(data.map((b) => b.uuid)).toEqual([biA]);
  });

  test("biListar com pesquisa devolve só os BIs da empresa", async () => {
    const { data } = await repo.biListar(empresaA, randomUUID(), { pesquisa: marcador });
    expect(data.map((b) => b.uuid)).toEqual([biA]);
  });
});
