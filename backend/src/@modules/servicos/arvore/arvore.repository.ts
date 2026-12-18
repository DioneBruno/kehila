import { randomUUID } from "crypto";
import { EntityManager } from "typeorm";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { CategoriaComCaminho, MSG_CATEGORIA_NAO_ENCONTRADA } from "../categorias/categorias.repository";
import type { CategoriaComImagem } from "../categorias/categorias.usecases";
import { LIMITE_SERVICOS_PRESTADOR } from "../shared/servicos.tipos";

export const MSG_GRUPO_NAO_ENCONTRADO = "Grupo não encontrado";
export const MSG_SERVICO_NAO_ENCONTRADO = "Serviço não encontrado";
export const MSG_GRUPO_DUPLICADO = "Já existe um grupo com este nome";
export const MSG_SERVICO_DUPLICADO = "Já existe um serviço com este nome";
export const MSG_GRUPO_COM_SERVICOS = "Grupo com serviços: exclua ou desative os serviços antes";
export const MSG_SERVICO_EM_USO = "Serviço em uso: desative em vez de excluir";

export type ItemDados = { nome: string; ordem: number; ativo: boolean };
export type ServicoNo = { uuid: string; nome: string; ordem: number; ativo: boolean };
export type GrupoNo = { uuid: string; nome: string; ordem: number; ativo: boolean; servicos: ServicoNo[] };
export type CategoriaNo = CategoriaComImagem & { grupos: GrupoNo[] };
/** Como sai do banco: o caminho da imagem vira URL assinada nos usecases. */
export type CategoriaNoComCaminho = CategoriaComCaminho & { grupos: GrupoNo[] };
export type CategoriaPublicaNo = {
  uuid: string;
  nome: string;
  icone: string | null;
  imagemUrl: string | null;
  grupos: { uuid: string; nome: string; servicos: { uuid: string; nome: string }[] }[];
};

type LinhaCategoria = {
  uuid: string;
  nome: string;
  icone: string | null;
  ordem: number;
  ativa: boolean;
  imagem_arquivo_uuid: string | null;
  imagem_path: string | null;
};
type LinhaItem = { uuid: string; pai_uuid: string; nome: string; ordem: number; ativo: boolean };

/** Serviço visível: ele, o grupo e a categoria ativos e não excluídos (alias s, g, c). */
export const JOIN_VISIVEL = `JOIN servico_grupos g ON g.uuid = s.grupo_uuid AND g.company_uuid = s.company_uuid AND g.ativo AND g.deleted_at IS NULL
  JOIN servico_categorias c ON c.uuid = g.categoria_uuid AND c.company_uuid = s.company_uuid AND c.ativa AND c.deleted_at IS NULL`;

function lancarDuplicado(e: unknown, mensagem: string): never {
  if ((e as { code?: string })?.code === "23505") throw new ApiError(mensagem, 409);
  throw e;
}

function mapearItem(linha: LinhaItem): ServicoNo {
  return { uuid: linha.uuid, nome: linha.nome, ordem: linha.ordem, ativo: linha.ativo };
}

function agruparPorPai<T>(linhas: LinhaItem[], mapear: (linha: LinhaItem) => T): Map<string, T[]> {
  const porPai = new Map<string, T[]>();
  for (const linha of linhas) {
    const irmaos = porPai.get(linha.pai_uuid) ?? [];
    irmaos.push(mapear(linha));
    porPai.set(linha.pai_uuid, irmaos);
  }
  return porPai;
}

export class ArvoreRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** Três consultas (categorias, grupos, serviços) montadas em memória; `somenteVisiveis` corta inativos e ramos sem serviço. */
  async arvore(companyUuid: string, somenteVisiveis: boolean): Promise<CategoriaNoComCaminho[]> {
    const filtroCategoria = somenteVisiveis ? "AND c.ativa" : "";
    const filtroItem = somenteVisiveis ? "AND ativo" : "";
    const categorias: LinhaCategoria[] = await this.hub.database!.query(
      `SELECT c.uuid, c.nome, c.icone, c.ordem, c.ativa, c.imagem_arquivo_uuid, a.path AS imagem_path
       FROM servico_categorias c
       LEFT JOIN servico_arquivos a ON a.uuid = c.imagem_arquivo_uuid AND a.company_uuid = c.company_uuid AND a.confirmado AND a.deleted_at IS NULL
       WHERE c.company_uuid = $1 AND c.deleted_at IS NULL ${filtroCategoria}
       ORDER BY c.ordem, c.nome, c.uuid`,
      [companyUuid],
    );
    const grupos: LinhaItem[] = await this.hub.database!.query(
      `SELECT uuid, categoria_uuid AS pai_uuid, nome, ordem, ativo FROM servico_grupos
       WHERE company_uuid = $1 AND deleted_at IS NULL ${filtroItem} ORDER BY ordem, nome, uuid`,
      [companyUuid],
    );
    const servicos: LinhaItem[] = await this.hub.database!.query(
      `SELECT uuid, grupo_uuid AS pai_uuid, nome, ordem, ativo FROM servico_servicos
       WHERE company_uuid = $1 AND deleted_at IS NULL ${filtroItem} ORDER BY ordem, nome, uuid`,
      [companyUuid],
    );
    const servicosPorGrupo = agruparPorPai(servicos, mapearItem);
    const gruposPorCategoria = agruparPorPai(grupos, (g): GrupoNo => ({ ...mapearItem(g), servicos: servicosPorGrupo.get(g.uuid) ?? [] }));
    const arvore = categorias.map(
      (c): CategoriaNoComCaminho => ({
        uuid: c.uuid,
        nome: c.nome,
        icone: c.icone,
        ordem: c.ordem,
        ativa: c.ativa,
        imagemArquivoUuid: c.imagem_arquivo_uuid,
        imagemPath: c.imagem_path ?? null,
        grupos: gruposPorCategoria.get(c.uuid) ?? [],
      }),
    );
    if (!somenteVisiveis) return arvore;
    return arvore.map((c) => ({ ...c, grupos: c.grupos.filter((g) => g.servicos.length > 0) })).filter((c) => c.grupos.length > 0);
  }

  async buscarGrupo(companyUuid: string, uuid: string): Promise<ItemDados | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT nome, ordem, ativo FROM servico_grupos WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return linha ? { nome: linha.nome, ordem: linha.ordem, ativo: linha.ativo } : null;
  }

  async buscarServico(companyUuid: string, uuid: string): Promise<ItemDados | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT nome, ordem, ativo FROM servico_servicos WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return linha ? { nome: linha.nome, ordem: linha.ordem, ativo: linha.ativo } : null;
  }

  /** Trava a categoria (FOR SHARE) para não incluir grupo numa categoria sendo excluída. */
  async incluirGrupo(companyUuid: string, categoriaUuid: string, dados: ItemDados): Promise<{ uuid: string }> {
    const uuid = randomUUID();
    await this.hub.database!.transaction(async (manager) => {
      const [categoria] = await manager.query(
        `SELECT uuid FROM servico_categorias WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR SHARE`,
        [companyUuid, categoriaUuid],
      );
      if (!categoria) throw new ApiError(MSG_CATEGORIA_NAO_ENCONTRADA, 404);
      await manager
        .query(`INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome, ordem, ativo) VALUES ($1, $2, $3, $4, $5, $6)`, [
          uuid,
          companyUuid,
          categoriaUuid,
          dados.nome,
          dados.ordem,
          dados.ativo,
        ])
        .catch((e: unknown) => lancarDuplicado(e, MSG_GRUPO_DUPLICADO));
    });
    return { uuid };
  }

  async alterarGrupo(companyUuid: string, uuid: string, dados: ItemDados): Promise<void> {
    await this.alterarItem({
      tabela: "servico_grupos",
      companyUuid,
      uuid,
      dados,
      duplicado: MSG_GRUPO_DUPLICADO,
      naoEncontrado: MSG_GRUPO_NAO_ENCONTRADO,
    });
  }

  async alterarServico(companyUuid: string, uuid: string, dados: ItemDados): Promise<void> {
    await this.alterarItem({
      tabela: "servico_servicos",
      companyUuid,
      uuid,
      dados,
      duplicado: MSG_SERVICO_DUPLICADO,
      naoEncontrado: MSG_SERVICO_NAO_ENCONTRADO,
    });
  }

  /** Numa transação: trava o grupo, recusa se há serviço não excluído e faz o soft delete. */
  async deletarGrupo(companyUuid: string, uuid: string): Promise<void> {
    await this.hub.database!.transaction(async (manager) => {
      await this.travarParaExcluir(manager, "servico_grupos", companyUuid, uuid, MSG_GRUPO_NAO_ENCONTRADO);
      const [servico] = await manager.query(
        `SELECT 1 FROM servico_servicos WHERE company_uuid = $1 AND grupo_uuid = $2 AND deleted_at IS NULL LIMIT 1`,
        [companyUuid, uuid],
      );
      if (servico) throw new ApiError(MSG_GRUPO_COM_SERVICOS, 409);
      await manager.query(`UPDATE servico_grupos SET deleted_at = now(), updated_at = now() WHERE company_uuid = $1 AND uuid = $2`, [
        companyUuid,
        uuid,
      ]);
    });
  }

  /**
   * Na mesma transação do INSERT, liga o serviço novo a quem tinha todos os serviços visíveis do grupo
   * (grupo sem visíveis não liga ninguém), pulando quem já está no limite de serviços visíveis.
   * O grupo fica travado (FOR SHARE) só para não ser excluído no meio; o lock compartilhado não impede outro incluirServico em paralelo no mesmo grupo.
   */
  async incluirServico(companyUuid: string, grupoUuid: string, dados: ItemDados): Promise<{ uuid: string; ligados: number }> {
    const uuid = randomUUID();
    const ligados = await this.hub.database!.transaction(async (manager) => {
      const [grupo] = await manager.query(`SELECT uuid FROM servico_grupos WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR SHARE`, [
        companyUuid,
        grupoUuid,
      ]);
      if (!grupo) throw new ApiError(MSG_GRUPO_NAO_ENCONTRADO, 404);
      await manager
        .query(`INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome, ordem, ativo) VALUES ($1, $2, $3, $4, $5, $6)`, [
          uuid,
          companyUuid,
          grupoUuid,
          dados.nome,
          dados.ordem,
          dados.ativo,
        ])
        .catch((e: unknown) => lancarDuplicado(e, MSG_SERVICO_DUPLICADO));
      return this.ligarAQuemTemOGrupo(manager, { companyUuid, grupoUuid, servicoUuid: uuid });
    });
    return { uuid, ligados };
  }

  /** Numa transação: trava o serviço, recusa se há pedido ou prestador ligado e faz o soft delete. */
  async deletarServico(companyUuid: string, uuid: string): Promise<void> {
    await this.hub.database!.transaction(async (manager) => {
      await this.travarParaExcluir(manager, "servico_servicos", companyUuid, uuid, MSG_SERVICO_NAO_ENCONTRADO);
      const [uso] = await manager.query(
        `SELECT 1 FROM servico_pedidos WHERE company_uuid = $1 AND servico_uuid = $2 AND deleted_at IS NULL
         UNION ALL
         SELECT 1 FROM servico_prestador_servicos WHERE company_uuid = $1 AND servico_uuid = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [companyUuid, uuid],
      );
      if (uso) throw new ApiError(MSG_SERVICO_EM_USO, 409);
      await manager.query(`UPDATE servico_servicos SET deleted_at = now(), updated_at = now() WHERE company_uuid = $1 AND uuid = $2`, [
        companyUuid,
        uuid,
      ]);
    });
  }

  async servicoVisivel(companyUuid: string, uuid: string): Promise<{ nome: string; categoriaUuid: string } | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT s.nome, c.uuid AS categoria_uuid FROM servico_servicos s ${JOIN_VISIVEL}
       WHERE s.company_uuid = $1 AND s.uuid = $2 AND s.ativo AND s.deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return linha ? { nome: linha.nome, categoriaUuid: linha.categoria_uuid } : null;
  }

  /** Quantos dos uuids (sem repetição) são serviços visíveis da empresa. */
  async contarVisiveis(companyUuid: string, uuids: string[]): Promise<number> {
    if (!uuids.length) return 0;
    const [linha]: { total: number }[] = await this.hub.database!.query(
      `SELECT count(*)::int AS total FROM servico_servicos s ${JOIN_VISIVEL}
       WHERE s.company_uuid = $1 AND s.uuid = ANY($2::uuid[]) AND s.ativo AND s.deleted_at IS NULL`,
      [companyUuid, uuids],
    );
    return linha.total;
  }

  private async alterarItem(input: {
    tabela: "servico_grupos" | "servico_servicos";
    companyUuid: string;
    uuid: string;
    dados: ItemDados;
    duplicado: string;
    naoEncontrado: string;
  }): Promise<void> {
    const { tabela, companyUuid, uuid, dados } = input;
    // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
    const [linhas] = await this.hub
      .database!.query(
        `UPDATE ${tabela} SET nome = $3, ordem = $4, ativo = $5, updated_at = now()
         WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL RETURNING uuid`,
        [companyUuid, uuid, dados.nome, dados.ordem, dados.ativo],
      )
      .catch((e: unknown) => lancarDuplicado(e, input.duplicado));
    if (!linhas?.length) throw new ApiError(input.naoEncontrado, 404);
  }

  private async travarParaExcluir(
    manager: EntityManager,
    tabela: "servico_grupos" | "servico_servicos",
    companyUuid: string,
    uuid: string,
    naoEncontrado: string,
  ): Promise<void> {
    const [linha] = await manager.query(`SELECT uuid FROM ${tabela} WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR UPDATE`, [
      companyUuid,
      uuid,
    ]);
    if (!linha) throw new ApiError(naoEncontrado, 404);
  }

  private async ligarAQuemTemOGrupo(manager: EntityManager, ids: { companyUuid: string; grupoUuid: string; servicoUuid: string }): Promise<number> {
    await this.travarPrestadoresDoGrupo(manager, ids.companyUuid, ids.grupoUuid);
    const ligados: { prestador_uuid: string }[] = await manager.query(
      `WITH visiveis_do_grupo AS (
         SELECT s.uuid FROM servico_servicos s ${JOIN_VISIVEL}
         WHERE s.company_uuid = $1 AND s.grupo_uuid = $2 AND s.uuid <> $3 AND s.ativo AND s.deleted_at IS NULL
       ),
       com_o_grupo_todo AS (
         SELECT ps.prestador_uuid FROM servico_prestador_servicos ps
         JOIN servico_prestadores p ON p.uuid = ps.prestador_uuid AND p.deleted_at IS NULL
         WHERE ps.company_uuid = $1 AND ps.deleted_at IS NULL AND ps.servico_uuid IN (SELECT uuid FROM visiveis_do_grupo)
         GROUP BY ps.prestador_uuid
         HAVING count(DISTINCT ps.servico_uuid) = (SELECT count(*) FROM visiveis_do_grupo)
       ),
       abaixo_do_limite AS (
         SELECT ps.prestador_uuid FROM servico_prestador_servicos ps
         JOIN servico_servicos s ON s.uuid = ps.servico_uuid AND s.ativo AND s.deleted_at IS NULL
         ${JOIN_VISIVEL}
         WHERE ps.company_uuid = $1 AND ps.deleted_at IS NULL AND ps.prestador_uuid IN (SELECT prestador_uuid FROM com_o_grupo_todo)
         GROUP BY ps.prestador_uuid
         HAVING count(*) < $4
       )
       INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid)
       SELECT gen_random_uuid(), $1, prestador_uuid, $3 FROM abaixo_do_limite
       RETURNING prestador_uuid`,
      [ids.companyUuid, ids.grupoUuid, ids.servicoUuid, LIMITE_SERVICOS_PRESTADOR],
    );
    return ligados.length;
  }

  /**
   * Trava (na ordem do uuid) os prestadores com marcação no grupo, a mesma trava do salvar perfil:
   * a contagem do limite que vem depois não corre junto com um perfil sendo salvo.
   */
  private async travarPrestadoresDoGrupo(manager: EntityManager, companyUuid: string, grupoUuid: string): Promise<void> {
    await manager.query(
      `SELECT p.uuid FROM servico_prestadores p
       WHERE p.company_uuid = $1 AND p.deleted_at IS NULL
         AND EXISTS (SELECT 1 FROM servico_prestador_servicos ps JOIN servico_servicos s ON s.uuid = ps.servico_uuid
                     WHERE ps.prestador_uuid = p.uuid AND ps.deleted_at IS NULL AND s.grupo_uuid = $2)
       ORDER BY p.uuid FOR UPDATE OF p`,
      [companyUuid, grupoUuid],
    );
  }
}
