import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { Poligono } from "./perimetro";

export const MSG_CIDADE_NAO_ENCONTRADA = "Cidade não encontrada";
export const MSG_CIDADE_DUPLICADA = "Esta cidade já está cadastrada";

export type CidadeAtendida = { uuid: string; ibge: number; nome: string; uf: string; poligonos: Poligono[] };

function mapear(l: any): CidadeAtendida {
  return { uuid: l.uuid, ibge: Number(l.cidade_ibge), nome: l.cidade, uf: l.uf, poligonos: l.poligonos ?? [] };
}

function traduzirErro(e: any): never {
  if (e?.code === "23505") throw new ApiError(MSG_CIDADE_DUPLICADA, 409);
  throw e;
}

export class CidadesAtendidasRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async listar(companyUuid: string): Promise<CidadeAtendida[]> {
    const linhas = await this.hub.database!.query(
      `SELECT uuid, cidade_ibge, cidade, uf, poligonos FROM servico_cidades WHERE company_uuid = $1 AND deleted_at IS NULL ORDER BY uf, cidade`,
      [companyUuid],
    );
    return linhas.map(mapear);
  }

  async incluir(companyUuid: string, c: Omit<CidadeAtendida, "uuid">): Promise<CidadeAtendida> {
    const uuid = randomUUID();
    try {
      await this.hub.database!.query(
        `INSERT INTO servico_cidades (uuid, company_uuid, cidade_ibge, cidade, uf, poligonos) VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
        [uuid, companyUuid, String(c.ibge), c.nome, c.uf, JSON.stringify(c.poligonos)],
      );
    } catch (e) {
      traduzirErro(e);
    }
    return { uuid, ...c };
  }

  async alterar(companyUuid: string, uuid: string, c: Omit<CidadeAtendida, "uuid">): Promise<void> {
    let afetadas: number;
    try {
      const [, quantidade] = await this.hub.database!.query(
        `UPDATE servico_cidades SET cidade_ibge = $3, cidade = $4, uf = $5, poligonos = $6::jsonb, updated_at = now()
          WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
        [companyUuid, uuid, String(c.ibge), c.nome, c.uf, JSON.stringify(c.poligonos)],
      );
      afetadas = quantidade;
    } catch (e) {
      traduzirErro(e);
    }
    if (!afetadas) throw new ApiError(MSG_CIDADE_NAO_ENCONTRADA, 404);
  }

  async deletar(companyUuid: string, uuid: string): Promise<void> {
    const [, quantidade] = await this.hub.database!.query(
      `UPDATE servico_cidades SET deleted_at = now(), updated_at = now() WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    if (!quantidade) throw new ApiError(MSG_CIDADE_NAO_ENCONTRADA, 404);
  }
}
