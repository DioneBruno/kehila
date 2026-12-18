import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export const MSG_CATEGORIA_NAO_ENCONTRADA = "Categoria não encontrada";
export const MSG_CATEGORIA_DUPLICADA = "Já existe uma categoria com este nome";
export const MSG_CATEGORIA_EM_USO = "Categoria em uso: desative em vez de excluir";

export type CategoriaDados = { nome: string; icone: string | null; ordem: number; ativa: boolean; imagemArquivoUuid: string | null };
export type Categoria = CategoriaDados & { uuid: string };
/** Linha lida com o caminho da imagem no storage (só para gerar a URL; não sai na API). */
export type CategoriaComCaminho = Categoria & { imagemPath: string | null };

const COLUNAS = `c.uuid, c.nome, c.icone, c.ordem, c.ativa, c.imagem_arquivo_uuid, a.path AS imagem_path`;
const FROM = `FROM servico_categorias c
  LEFT JOIN servico_arquivos a ON a.uuid = c.imagem_arquivo_uuid AND a.company_uuid = c.company_uuid AND a.confirmado AND a.deleted_at IS NULL`;

function mapear(l: any): CategoriaComCaminho {
  return {
    uuid: l.uuid,
    nome: l.nome,
    icone: l.icone,
    ordem: l.ordem,
    ativa: l.ativa,
    imagemArquivoUuid: l.imagem_arquivo_uuid,
    imagemPath: l.imagem_path ?? null,
  };
}

function traduzirErro(e: any): never {
  if (e?.code === "23505") throw new ApiError(MSG_CATEGORIA_DUPLICADA, 409);
  throw e;
}

export class CategoriasRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async listar(companyUuid: string, somenteAtivas = false): Promise<CategoriaComCaminho[]> {
    const linhas = await this.hub.database!.query(
      `SELECT ${COLUNAS} ${FROM} WHERE c.company_uuid = $1 AND c.deleted_at IS NULL ${somenteAtivas ? "AND c.ativa = true" : ""} ORDER BY c.ordem, c.nome`,
      [companyUuid],
    );
    return linhas.map(mapear);
  }

  async buscar(companyUuid: string, uuid: string): Promise<CategoriaComCaminho | null> {
    const [linha] = await this.hub.database!.query(`SELECT ${COLUNAS} ${FROM} WHERE c.company_uuid = $1 AND c.uuid = $2 AND c.deleted_at IS NULL`, [
      companyUuid,
      uuid,
    ]);
    return linha ? mapear(linha) : null;
  }

  /** Imagem válida: arquivo `categoria` confirmado da própria empresa. */
  async imagemValida(companyUuid: string, arquivoUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(
      `SELECT 1 FROM servico_arquivos WHERE uuid = $1 AND company_uuid = $2 AND dono_tipo = 'categoria' AND confirmado AND deleted_at IS NULL`,
      [arquivoUuid, companyUuid],
    );
    return !!linha;
  }

  /** Para confirmar o upload: arquivo `categoria` da empresa enviado pela equipe (sem pessoa), confirmado ou não. */
  async imagemPendenteOuValida(companyUuid: string, arquivoUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(
      `SELECT 1 FROM servico_arquivos WHERE uuid = $1 AND company_uuid = $2 AND dono_tipo = 'categoria' AND enviado_por_pessoa_uuid IS NULL AND deleted_at IS NULL`,
      [arquivoUuid, companyUuid],
    );
    return !!linha;
  }

  async incluir(companyUuid: string, dados: CategoriaDados): Promise<Categoria> {
    const uuid = randomUUID();
    try {
      await this.hub.database!.query(
        `INSERT INTO servico_categorias (uuid, company_uuid, nome, icone, ordem, ativa, imagem_arquivo_uuid) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [uuid, companyUuid, dados.nome, dados.icone, dados.ordem, dados.ativa, dados.imagemArquivoUuid],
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
        `UPDATE servico_categorias SET nome = $3, icone = $4, ordem = $5, ativa = $6, imagem_arquivo_uuid = $7, updated_at = now()
         WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL RETURNING uuid`,
        [companyUuid, uuid, dados.nome, dados.icone, dados.ordem, dados.ativa, dados.imagemArquivoUuid],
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
