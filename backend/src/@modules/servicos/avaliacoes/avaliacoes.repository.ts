import { randomUUID } from "crypto";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { travarPedido } from "../pedidos/travarPedido";

export type AvaliacaoNova = { nota: number; comentario: string | null };

export class AvaliacoesRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /**
   * Cliente dono, pedido `finalizado`: grava a avaliação, move o pedido para `avaliado` e recalcula a nota do prestador.
   * O prestador é travado antes do cálculo: duas avaliações simultâneas do mesmo prestador não perdem uma à outra.
   */
  async avaliar(companyUuid: string, clienteUuid: string, pedidoUuid: string, nova: AvaliacaoNova, agora: Date) {
    return this.hub.database!.transaction(async (m) => {
      const pedido = await travarPedido(m, companyUuid, pedidoUuid, { cliente: clienteUuid });
      const novoStatus = pedido.entidade.transicionar("avaliar", agora);
      const prestadorUuid = pedido.prestadorContratadoUuid!;
      await m.query(`SELECT 1 FROM servico_prestadores WHERE uuid = $1 AND company_uuid = $2 FOR UPDATE`, [prestadorUuid, companyUuid]);
      await m.query(
        `INSERT INTO servico_avaliacoes (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, nota, comentario) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [randomUUID(), companyUuid, pedidoUuid, prestadorUuid, clienteUuid, nova.nota, nova.comentario],
      );
      await m.query(`UPDATE servico_pedidos SET status = $3, updated_at = now() WHERE uuid = $1 AND company_uuid = $2`, [pedidoUuid, companyUuid, novoStatus]);
      // Todas as avaliações entram na média, inclusive as de comentário oculto.
      const [nota] = await m.query(
        `UPDATE servico_prestadores
            SET nota_media = s.media, avaliacoes_qtd = s.qtd, updated_at = now()
           FROM (SELECT round(avg(nota)::numeric, 2) AS media, count(*)::int AS qtd FROM servico_avaliacoes
                  WHERE prestador_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL) s
          WHERE uuid = $1 AND company_uuid = $2
        RETURNING nota_media`,
        [prestadorUuid, companyUuid],
      );
      return { status: novoStatus, notaMedia: Number(nota[0].nota_media) };
    });
  }
}

/** Avaliações que o próprio prestador recebeu. Comentário oculto aparece sem o texto. */
export class MinhasAvaliacoesRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** `null` quando a pessoa não é prestador nesta empresa. */
  async doPrestador(companyUuid: string, pessoaUuid: string, f: { pagina: number; porPagina: number }) {
    const db = this.hub.database!;
    const [pr] = await db.query(
      `SELECT uuid, nota_media, avaliacoes_qtd FROM servico_prestadores WHERE company_uuid = $1 AND pessoa_uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, pessoaUuid],
    );
    if (!pr) return null;
    const linhas = await db.query(
      `SELECT a.uuid, a.nota, a.comentario, a.comentario_oculto, a.created_at, p.titulo
         FROM servico_avaliacoes a
         LEFT JOIN servico_pedidos p ON p.uuid = a.pedido_uuid AND p.company_uuid = a.company_uuid AND p.deleted_at IS NULL
        WHERE a.company_uuid = $1 AND a.prestador_uuid = $2 AND a.deleted_at IS NULL
        ORDER BY a.created_at DESC, a.uuid DESC LIMIT $3 OFFSET $4`,
      [companyUuid, pr.uuid, f.porPagina, (f.pagina - 1) * f.porPagina],
    );
    return {
      notaMedia: pr.nota_media === null ? null : Number(pr.nota_media),
      total: Number(pr.avaliacoes_qtd) as number,
      data: linhas.map((l: any) => ({
        uuid: l.uuid,
        nota: l.nota as number,
        comentario: l.comentario_oculto ? null : l.comentario,
        comentarioOculto: !!l.comentario_oculto,
        criadaEm: l.created_at,
        pedidoTitulo: l.titulo ?? null,
      })),
    };
  }
}

/** Consultas do painel da empresa. Ocultar o comentário não mexe na nota nem na média do prestador. */
export class PainelAvaliacoesRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async listar(companyUuid: string, f: { prestadorUuid?: string; pagina: number; porPagina: number }) {
    const valores: unknown[] = [companyUuid];
    let where = `a.company_uuid = $1 AND a.deleted_at IS NULL`;
    if (f.prestadorUuid) {
      valores.push(f.prestadorUuid);
      where += ` AND a.prestador_uuid = $${valores.length}`;
    }
    const base = `FROM servico_avaliacoes a
         LEFT JOIN servico_pessoas cl ON cl.uuid = a.cliente_uuid AND cl.company_uuid = a.company_uuid AND cl.deleted_at IS NULL
         LEFT JOIN servico_prestadores pr ON pr.uuid = a.prestador_uuid AND pr.company_uuid = a.company_uuid AND pr.deleted_at IS NULL
         LEFT JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = a.company_uuid AND pe.deleted_at IS NULL
         LEFT JOIN servico_pedidos p ON p.uuid = a.pedido_uuid AND p.company_uuid = a.company_uuid AND p.deleted_at IS NULL
        WHERE ${where}`;
    const [{ total }] = await this.hub.database!.query(`SELECT count(*)::int AS total ${base}`, valores);
    const linhas = await this.hub.database!.query(
      `SELECT a.uuid, a.nota, a.comentario, a.comentario_oculto, a.created_at, a.prestador_uuid, a.pedido_uuid, p.titulo, cl.nome AS cliente_nome, pe.nome AS prestador_nome
         ${base} ORDER BY a.created_at DESC, a.uuid DESC LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, f.porPagina, (f.pagina - 1) * f.porPagina],
    );
    return {
      total: total as number,
      data: linhas.map((l: any) => ({
        uuid: l.uuid,
        nota: l.nota,
        comentario: l.comentario,
        comentarioOculto: l.comentario_oculto,
        criadaEm: l.created_at,
        pedido: { uuid: l.pedido_uuid, titulo: l.titulo ?? null },
        prestador: { uuid: l.prestador_uuid, nome: l.prestador_nome ?? null },
        clienteNome: l.cliente_nome ?? null,
      })),
    };
  }

  /** Idempotente. `false` quando a avaliação não existe nesta empresa. */
  async definirComentarioOculto(companyUuid: string, uuid: string, oculto: boolean): Promise<boolean> {
    const [a] = await this.hub.database!.query(`SELECT 1 FROM servico_avaliacoes WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`, [uuid, companyUuid]);
    if (!a) return false;
    await this.hub.database!.query(
      `UPDATE servico_avaliacoes SET comentario_oculto = $3, updated_at = now() WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL AND comentario_oculto <> $3`,
      [uuid, companyUuid, oculto],
    );
    return true;
  }
}
