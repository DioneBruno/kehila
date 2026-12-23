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

/**
 * `icone`: nome do Material Icons; vazio, o app usa o do pai (serviço → grupo → categoria).
 * `imagemArquivoUuid`: imagem (arquivo `grupo`/`servico`) que o app mostra no lugar do ícone.
 * `mostrarNoInicio`: o grupo marcado vira uma lista no início do app, com os seus serviços marcados.
 */
export type ItemDados = { nome: string; icone: string | null; ordem: number; ativo: boolean; imagemArquivoUuid: string | null; mostrarNoInicio: boolean };
/** Parâmetros do serviço que mudam o pedido: trajeto (partida, chegada e km) e mídia (áudio, fotos e vídeos). */
export type ParametrosServico = { pedeTrajeto: boolean; aceitaMidia: boolean };
export const PARAMETROS_PADRAO: ParametrosServico = { pedeTrajeto: false, aceitaMidia: true };
export type ServicoDados = ItemDados & ParametrosServico;
/** Como sai do banco: `imagemPath` é o caminho no storage (só para gerar a URL; não sai na API). */
type ItemNoComCaminho = ItemDados & { uuid: string; imagemPath: string | null };
export type ServicoNoComCaminho = ItemNoComCaminho & ParametrosServico;
export type GrupoNoComCaminho = ItemNoComCaminho & { servicos: ServicoNoComCaminho[] };
type ItemNo = ItemDados & { uuid: string; imagemUrl: string | null };
export type ServicoNo = ItemNo & ParametrosServico;
export type GrupoNo = ItemNo & { servicos: ServicoNo[] };
export type CategoriaNo = CategoriaComImagem & { grupos: GrupoNo[] };
/** Como sai do banco: o caminho da imagem vira URL assinada nos usecases. */
export type CategoriaNoComCaminho = CategoriaComCaminho & { grupos: GrupoNoComCaminho[] };
export type CategoriaPublicaNo = {
  uuid: string;
  nome: string;
  icone: string | null;
  imagemUrl: string | null;
  mostrarNoInicio: boolean;
  grupos: {
    uuid: string;
    nome: string;
    icone: string | null;
    imagemUrl: string | null;
    mostrarNoInicio: boolean;
    servicos: ({ uuid: string; nome: string; icone: string | null; imagemUrl: string | null; mostrarNoInicio: boolean } & ParametrosServico)[];
  }[];
};

export type ServicoVisivel = { nome: string; categoriaUuid: string } & ParametrosServico;

export type CatalogoItem = { nome: string; icone?: string | null; ordem: number; ativo: boolean };
export type CatalogoBase = { categorias: (CatalogoItem & { grupos: (CatalogoItem & { servicos: CatalogoItem[] })[] })[] };
export type ResultadoCatalogo = { categorias: number; grupos: number; servicos: number; existentes: number; ligados: number };

type LinhaCategoria = {
  uuid: string;
  nome: string;
  icone: string | null;
  ordem: number;
  ativa: boolean;
  mostrar_no_inicio: boolean;
  imagem_arquivo_uuid: string | null;
  imagem_path: string | null;
};
type LinhaItem = {
  uuid: string;
  pai_uuid: string;
  nome: string;
  icone: string | null;
  ordem: number;
  ativo: boolean;
  imagem_arquivo_uuid: string | null;
  imagem_path: string | null;
  mostrar_no_inicio: boolean;
};

/** Colunas de grupo/serviço (alias i) com o caminho da imagem confirmada (alias a). */
const COLUNAS_ITEM = `i.uuid, i.nome, i.icone, i.ordem, i.ativo, i.imagem_arquivo_uuid, i.mostrar_no_inicio, a.path AS imagem_path`;
const JOIN_IMAGEM_ITEM = `LEFT JOIN servico_arquivos a ON a.uuid = i.imagem_arquivo_uuid AND a.company_uuid = i.company_uuid AND a.confirmado AND a.deleted_at IS NULL`;
type LinhaServico = LinhaItem & { pede_trajeto: boolean; aceita_midia: boolean };

/** Serviço visível: ele, o grupo e a categoria ativos e não excluídos (alias s, g, c). */
export const JOIN_VISIVEL = `JOIN servico_grupos g ON g.uuid = s.grupo_uuid AND g.company_uuid = s.company_uuid AND g.ativo AND g.deleted_at IS NULL
  JOIN servico_categorias c ON c.uuid = g.categoria_uuid AND c.company_uuid = s.company_uuid AND c.ativa AND c.deleted_at IS NULL`;

function lancarDuplicado(e: unknown, mensagem: string): never {
  if ((e as { code?: string })?.code === "23505") throw new ApiError(mensagem, 409);
  throw e;
}

function mapearDados(linha: Omit<LinhaItem, "uuid" | "pai_uuid" | "imagem_path">): ItemDados {
  return {
    nome: linha.nome,
    icone: linha.icone,
    ordem: linha.ordem,
    ativo: linha.ativo,
    imagemArquivoUuid: linha.imagem_arquivo_uuid,
    mostrarNoInicio: linha.mostrar_no_inicio,
  };
}

function mapearItem(linha: LinhaItem): ItemNoComCaminho {
  return { uuid: linha.uuid, ...mapearDados(linha), imagemPath: linha.imagem_path ?? null };
}

function mapearServico(linha: LinhaServico): ServicoNoComCaminho {
  return { ...mapearItem(linha), pedeTrajeto: linha.pede_trajeto, aceitaMidia: linha.aceita_midia };
}

function agruparPorPai<L extends LinhaItem, T>(linhas: L[], mapear: (linha: L) => T): Map<string, T[]> {
  const porPai = new Map<string, T[]>();
  for (const linha of linhas) {
    const irmaos = porPai.get(linha.pai_uuid) ?? [];
    irmaos.push(mapear(linha));
    porPai.set(linha.pai_uuid, irmaos);
  }
  return porPai;
}

/**
 * Insere o item se não houver um de mesmo nome (sem diferenciar maiúsculas) no pai; senão devolve o uuid do existente.
 * No existente, só preenche o ícone se estiver vazio (o resto fica como está). INSERT: $6 é o ícone e $7 o pai.
 */
async function garantirItem(
  manager: EntityManager,
  input: {
    tabela: "servico_categorias" | "servico_grupos" | "servico_servicos";
    inserir: string;
    buscar: string;
    companyUuid: string;
    paiUuid: string | null;
    item: CatalogoItem;
  },
): Promise<{ uuid: string; criado: boolean }> {
  const { companyUuid, paiUuid, item } = input;
  const extra = paiUuid ? [paiUuid] : [];
  const [inserido] = await manager.query(input.inserir, [randomUUID(), companyUuid, item.nome, item.ordem, item.ativo, item.icone ?? null, ...extra]);
  if (inserido) return { uuid: inserido.uuid, criado: true };
  const [existente] = await manager.query(input.buscar, [companyUuid, item.nome, ...extra]);
  // Só some se o conflitante foi excluído ou desfeito entre o INSERT e o SELECT: aborta a importação, que pode ser repetida.
  if (!existente) throw new ApiError("O cadastro mudou durante a importação; tente de novo", 409);
  if (item.icone)
    await manager.query(`UPDATE ${input.tabela} SET icone = $3, updated_at = now() WHERE company_uuid = $1 AND uuid = $2 AND icone IS NULL`, [
      companyUuid,
      existente.uuid,
      item.icone,
    ]);
  return { uuid: existente.uuid, criado: false };
}

export class ArvoreRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** Três consultas (categorias, grupos, serviços) montadas em memória; `somenteVisiveis` corta inativos e ramos sem serviço. */
  async arvore(companyUuid: string, somenteVisiveis: boolean): Promise<CategoriaNoComCaminho[]> {
    const filtroCategoria = somenteVisiveis ? "AND c.ativa" : "";
    const filtroItem = somenteVisiveis ? "AND i.ativo" : "";
    const categorias: LinhaCategoria[] = await this.hub.database!.query(
      `SELECT c.uuid, c.nome, c.icone, c.ordem, c.ativa, c.mostrar_no_inicio, c.imagem_arquivo_uuid, a.path AS imagem_path
       FROM servico_categorias c
       LEFT JOIN servico_arquivos a ON a.uuid = c.imagem_arquivo_uuid AND a.company_uuid = c.company_uuid AND a.confirmado AND a.deleted_at IS NULL
       WHERE c.company_uuid = $1 AND c.deleted_at IS NULL ${filtroCategoria}
       ORDER BY c.ordem, c.nome, c.uuid`,
      [companyUuid],
    );
    const grupos: LinhaItem[] = await this.hub.database!.query(
      `SELECT ${COLUNAS_ITEM}, i.categoria_uuid AS pai_uuid FROM servico_grupos i ${JOIN_IMAGEM_ITEM}
       WHERE i.company_uuid = $1 AND i.deleted_at IS NULL ${filtroItem} ORDER BY i.ordem, i.nome, i.uuid`,
      [companyUuid],
    );
    const servicos: LinhaServico[] = await this.hub.database!.query(
      `SELECT ${COLUNAS_ITEM}, i.grupo_uuid AS pai_uuid, i.pede_trajeto, i.aceita_midia FROM servico_servicos i ${JOIN_IMAGEM_ITEM}
       WHERE i.company_uuid = $1 AND i.deleted_at IS NULL ${filtroItem} ORDER BY i.ordem, i.nome, i.uuid`,
      [companyUuid],
    );
    const servicosPorGrupo = agruparPorPai(servicos, mapearServico);
    const gruposPorCategoria = agruparPorPai(grupos, (g): GrupoNoComCaminho => ({ ...mapearItem(g), servicos: servicosPorGrupo.get(g.uuid) ?? [] }));
    const arvore = categorias.map(
      (c): CategoriaNoComCaminho => ({
        uuid: c.uuid,
        nome: c.nome,
        icone: c.icone,
        ordem: c.ordem,
        ativa: c.ativa,
        mostrarNoInicio: c.mostrar_no_inicio,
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
      `SELECT nome, icone, ordem, ativo, imagem_arquivo_uuid, mostrar_no_inicio FROM servico_grupos WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return linha ? mapearDados(linha) : null;
  }

  /** Imagem válida: arquivo do tipo (`grupo` ou `servico`) confirmado da própria empresa. */
  async imagemValida(companyUuid: string, donoTipo: "grupo" | "servico", arquivoUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(
      `SELECT 1 FROM servico_arquivos WHERE uuid = $1 AND company_uuid = $2 AND dono_tipo = $3 AND confirmado AND deleted_at IS NULL`,
      [arquivoUuid, companyUuid, donoTipo],
    );
    return !!linha;
  }

  async buscarServico(companyUuid: string, uuid: string): Promise<ServicoDados | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT nome, icone, ordem, ativo, imagem_arquivo_uuid, mostrar_no_inicio, pede_trajeto, aceita_midia
       FROM servico_servicos WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return linha ? { ...mapearDados(linha), pedeTrajeto: linha.pede_trajeto, aceitaMidia: linha.aceita_midia } : null;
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
        .query(
          `INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome, ordem, ativo, icone, imagem_arquivo_uuid, mostrar_no_inicio)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [uuid, companyUuid, categoriaUuid, dados.nome, dados.ordem, dados.ativo, dados.icone, dados.imagemArquivoUuid, dados.mostrarNoInicio],
        )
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

  async alterarServico(companyUuid: string, uuid: string, dados: ServicoDados): Promise<void> {
    // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
    const [linhas] = await this.hub
      .database!.query(
        `UPDATE servico_servicos SET nome = $3, ordem = $4, ativo = $5, pede_trajeto = $6, aceita_midia = $7, icone = $8,
           imagem_arquivo_uuid = $9, mostrar_no_inicio = $10, updated_at = now()
         WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL RETURNING uuid`,
        [
          companyUuid,
          uuid,
          dados.nome,
          dados.ordem,
          dados.ativo,
          dados.pedeTrajeto,
          dados.aceitaMidia,
          dados.icone,
          dados.imagemArquivoUuid,
          dados.mostrarNoInicio,
        ],
      )
      .catch((e: unknown) => lancarDuplicado(e, MSG_SERVICO_DUPLICADO));
    if (!linhas?.length) throw new ApiError(MSG_SERVICO_NAO_ENCONTRADO, 404);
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
  async incluirServico(companyUuid: string, grupoUuid: string, dados: ServicoDados): Promise<{ uuid: string; ligados: number }> {
    const uuid = randomUUID();
    const ligados = await this.hub.database!.transaction(async (manager) => {
      const [grupo] = await manager.query(`SELECT uuid FROM servico_grupos WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR SHARE`, [
        companyUuid,
        grupoUuid,
      ]);
      if (!grupo) throw new ApiError(MSG_GRUPO_NAO_ENCONTRADO, 404);
      await manager
        .query(
          `INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome, ordem, ativo, pede_trajeto, aceita_midia, icone, imagem_arquivo_uuid, mostrar_no_inicio)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            uuid,
            companyUuid,
            grupoUuid,
            dados.nome,
            dados.ordem,
            dados.ativo,
            dados.pedeTrajeto,
            dados.aceitaMidia,
            dados.icone,
            dados.imagemArquivoUuid,
            dados.mostrarNoInicio,
          ],
        )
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

  async servicoVisivel(companyUuid: string, uuid: string): Promise<ServicoVisivel | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT s.nome, c.uuid AS categoria_uuid, s.pede_trajeto, s.aceita_midia FROM servico_servicos s ${JOIN_VISIVEL}
       WHERE s.company_uuid = $1 AND s.uuid = $2 AND s.ativo AND s.deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return linha ? { nome: linha.nome, categoriaUuid: linha.categoria_uuid, pedeTrajeto: linha.pede_trajeto, aceitaMidia: linha.aceita_midia } : null;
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

  /**
   * Numa transação, acrescenta o que falta do catálogo: casa pelo nome (sem diferenciar maiúsculas) dentro do mesmo pai
   * e não altera o que já existe. INSERT … ON CONFLICT DO NOTHING nos índices únicos de lower(nome): quem perde a corrida
   * reaproveita a linha. Serviço novo em grupo que já existia passa pela mesma auto-ligação de incluirServico.
   * As travas dos prestadores (grupo a grupo) ficam até o fim da transação: um incluirServico em paralelo pode dar
   * deadlock e o Postgres aborta um dos dois; a importação volta inteira e pode ser repetida.
   */
  async importarCatalogo(companyUuid: string, catalogo: CatalogoBase): Promise<ResultadoCatalogo> {
    return this.hub.database!.transaction(async (manager) => {
      const r: ResultadoCatalogo = { categorias: 0, grupos: 0, servicos: 0, existentes: 0, ligados: 0 };
      for (const c of catalogo.categorias) {
        const categoria = await garantirItem(manager, {
          tabela: "servico_categorias",
          inserir: `INSERT INTO servico_categorias (uuid, company_uuid, nome, ordem, ativa, icone) VALUES ($1, $2, $3, $4, $5, $6)
                    ON CONFLICT (company_uuid, lower(nome)) WHERE deleted_at IS NULL DO NOTHING RETURNING uuid`,
          buscar: `SELECT uuid FROM servico_categorias WHERE company_uuid = $1 AND lower(nome) = lower($2) AND deleted_at IS NULL`,
          companyUuid,
          paiUuid: null,
          item: c,
        });
        r[categoria.criado ? "categorias" : "existentes"]++;
        for (const g of c.grupos) {
          const grupo = await garantirItem(manager, {
            tabela: "servico_grupos",
            inserir: `INSERT INTO servico_grupos (uuid, company_uuid, categoria_uuid, nome, ordem, ativo, icone) VALUES ($1, $2, $7, $3, $4, $5, $6)
                      ON CONFLICT (categoria_uuid, lower(nome)) WHERE deleted_at IS NULL DO NOTHING RETURNING uuid`,
            buscar: `SELECT uuid FROM servico_grupos WHERE company_uuid = $1 AND lower(nome) = lower($2) AND categoria_uuid = $3 AND deleted_at IS NULL`,
            companyUuid,
            paiUuid: categoria.uuid,
            item: g,
          });
          r[grupo.criado ? "grupos" : "existentes"]++;
          for (const s of g.servicos) {
            const servico = await garantirItem(manager, {
              tabela: "servico_servicos",
              inserir: `INSERT INTO servico_servicos (uuid, company_uuid, grupo_uuid, nome, ordem, ativo, icone) VALUES ($1, $2, $7, $3, $4, $5, $6)
                        ON CONFLICT (grupo_uuid, lower(nome)) WHERE deleted_at IS NULL DO NOTHING RETURNING uuid`,
              buscar: `SELECT uuid FROM servico_servicos WHERE company_uuid = $1 AND lower(nome) = lower($2) AND grupo_uuid = $3 AND deleted_at IS NULL`,
              companyUuid,
              paiUuid: grupo.uuid,
              item: s,
            });
            if (!servico.criado) {
              r.existentes++;
              continue;
            }
            r.servicos++;
            // Grupo criado agora não tem marcação de ninguém: só o grupo que já existia pode ligar prestadores.
            if (!grupo.criado)
              r.ligados += await this.ligarAQuemTemOGrupo(manager, { companyUuid, grupoUuid: grupo.uuid, servicoUuid: servico.uuid });
          }
        }
      }
      return r;
    });
  }

  private async alterarItem(input: {
    tabela: "servico_grupos";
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
        `UPDATE ${tabela} SET nome = $3, ordem = $4, ativo = $5, icone = $6, imagem_arquivo_uuid = $7, mostrar_no_inicio = $8, updated_at = now()
         WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL RETURNING uuid`,
        [companyUuid, uuid, dados.nome, dados.ordem, dados.ativo, dados.icone, dados.imagemArquivoUuid, dados.mostrarNoInicio],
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
