import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";

export type ArvoreCriada = { categoriaUuid: string; grupoUuid: string; servicosUuids: string[] };

export async function criarArvore(company: string, opts: { servicos?: number } = {}): Promise<ArvoreCriada> {
  const quantidade = opts.servicos ?? 1;
  const categoriaUuid = randomUUID();
  const grupoUuid = randomUUID();
  const servicosUuids: string[] = [];
  await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome) VALUES ($1, $2, $3)`, [
    categoriaUuid,
    company,
    `Cat ${categoriaUuid}`,
  ]);
  await dataSource.query(`INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome) VALUES ($1, $2, $3, $4)`, [
    grupoUuid,
    company,
    categoriaUuid,
    `Grupo ${grupoUuid}`,
  ]);
  for (let indice = 0; indice < quantidade; indice++) {
    const servicoUuid = randomUUID();
    await dataSource.query(`INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome) VALUES ($1, $2, $3, $4)`, [
      servicoUuid,
      company,
      grupoUuid,
      `Servico ${servicoUuid}`,
    ]);
    servicosUuids.push(servicoUuid);
  }
  return { categoriaUuid, grupoUuid, servicosUuids };
}

/** Para testes que já criam as categorias com uuids fixos: cria um grupo e um serviço em cada uma e devolve categoriaUuid -> servicoUuid. */
export async function criarServicosNasCategorias(categoriasUuids: string[]): Promise<Record<string, string>> {
  const servicoPorCategoria: Record<string, string> = {};
  for (const categoriaUuid of categoriasUuids) {
    const grupoUuid = randomUUID();
    const servicoUuid = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome) SELECT $1, company_uuid, uuid, 'Grupo' FROM servico_categorias WHERE uuid = $2`,
      [grupoUuid, categoriaUuid],
    );
    await dataSource.query(
      `INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome) SELECT $1, company_uuid, uuid, 'Servico' FROM servico_grupos WHERE uuid = $2`,
      [servicoUuid, grupoUuid],
    );
    servicoPorCategoria[categoriaUuid] = servicoUuid;
  }
  return servicoPorCategoria;
}
