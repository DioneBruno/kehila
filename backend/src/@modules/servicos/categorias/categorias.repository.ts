import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export const MSG_CATEGORIA_NAO_ENCONTRADA = "Categoria não encontrada";
export const MSG_CATEGORIA_DUPLICADA = "Já existe uma categoria com este nome";
export const MSG_CATEGORIA_EM_USO = "Categoria em uso: desative em vez de excluir";

export type Categoria = { uuid: string; nome: string; icone: string | null; ordem: number; ativa: boolean };
export type CategoriaDados = { nome: string; icone: string | null; ordem: number; ativa: boolean };

const COLUNAS = `uuid, nome, icone, ordem, ativa`;

function mapear(l: any): Categoria {
  return { uuid: l.uuid, nome: l.nome, icone: l.icone, ordem: l.ordem, ativa: l.ativa };
}

function traduzirErro(e: any): never {
  if (e?.code === "23505") throw new ApiError(MSG_CATEGORIA_DUPLICADA, 409);
  throw e;
}

export class CategoriasRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async listar(companyUuid: string): Promise<Categoria[]> {
    const linhas = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_categorias WHERE company_uuid = $1 AND deleted_at IS NULL ORDER BY ordem, nome`,
      [companyUuid],
    );
    return linhas.map(mapear);
  }

  async buscar(companyUuid: string, uuid: string): Promise<Categoria | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_categorias WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return linha ? mapear(linha) : null;
  }

  async incluir(companyUuid: string, dados: CategoriaDados): Promise<Categoria> {
    const uuid = randomUUID();
    try {
      await this.hub.database!.query(
        `INSERT INTO servico_categorias (uuid, company_uuid, nome, icone, ordem, ativa) VALUES ($1, $2, $3, $4, $5, $6)`,
        [uuid, companyUuid, dados.nome, dados.icone, dados.ordem, dados.ativa],
      );
    } catch (e) {
      traduzirErro(e);
    }
    return { uuid, ...dados };
  }

  async alterar(companyUuid: string, uuid: string, dados: CategoriaDados): Promise<void> {
    let linhas: any[] | undefined;
    try {
      // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
      [linhas] = await this.hub.database!.query(
        `UPDATE servico_categorias SET nome = $3, icone = $4, ordem = $5, ativa = $6, updated_at = now()
         WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL RETURNING uuid`,
        [companyUuid, uuid, dados.nome, dados.icone, dados.ordem, dados.ativa],
      );
    } catch (e) {
      traduzirErro(e);
    }
    if (!linhas?.length) throw new ApiError(MSG_CATEGORIA_NAO_ENCONTRADA, 404);
  }

  /** Numa transação: trava a categoria, recusa se há pedido ou prestador ligado e faz o soft delete. */
  async deletar(companyUuid: string, uuid: string): Promise<void> {
    await this.hub.database!.transaction(async (manager) => {
      const [categoria] = await manager.query(
        `SELECT uuid FROM servico_categorias WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR UPDATE`,
        [companyUuid, uuid],
      );
      if (!categoria) throw new ApiError(MSG_CATEGORIA_NAO_ENCONTRADA, 404);
      const [uso] = await manager.query(
        `SELECT 1 FROM servico_pedidos WHERE company_uuid = $1 AND categoria_uuid = $2 AND deleted_at IS NULL
         UNION ALL
         SELECT 1 FROM servico_prestador_categorias WHERE company_uuid = $1 AND categoria_uuid = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [companyUuid, uuid],
      );
      if (uso) throw new ApiError(MSG_CATEGORIA_EM_USO, 409);
      await manager.query(
        `UPDATE servico_categorias SET deleted_at = now(), updated_at = now() WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
        [companyUuid, uuid],
      );
    });
  }
}
