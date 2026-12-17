import { randomUUID } from "crypto";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { travarPedido } from "../pedidos/travarPedido";

export class OcorrenciasRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** Cliente dono, pedido `contratado` há 7 dias ou mais: abre a ocorrência e fecha o pedido como `nao_realizado`. A nota não muda. */
  async registrarNaoRealizado(companyUuid: string, clienteUuid: string, pedidoUuid: string, relato: string | null, agora: Date) {
    return this.hub.database!.transaction(async (m) => {
      const pedido = await travarPedido(m, companyUuid, pedidoUuid, { cliente: clienteUuid });
      const novoStatus = pedido.entidade.transicionar("nao_realizado", agora);
      await m.query(
        `INSERT INTO servico_ocorrencias (uuid, company_uuid, pedido_uuid, prestador_uuid, cliente_uuid, tipo, relato, status)
         VALUES ($1, $2, $3, $4, $5, 'nao_realizado', $6, 'aberta')`,
        [randomUUID(), companyUuid, pedidoUuid, pedido.prestadorContratadoUuid, clienteUuid, relato],
      );
      await m.query(`UPDATE servico_pedidos SET status = $3, updated_at = now() WHERE uuid = $1 AND company_uuid = $2`, [pedidoUuid, companyUuid, novoStatus]);
      return { status: novoStatus };
    });
  }
}

export const MAX_MENSAGENS_OCORRENCIA = 500;

export type FiltroOcorrenciasPainel = { status?: "aberta" | "resolvida"; pagina: number; porPagina: number };

/** Consultas do painel da empresa. Todo JOIN filtra `company_uuid` e `deleted_at`. */
export class PainelOcorrenciasRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async listar(companyUuid: string, f: FiltroOcorrenciasPainel) {
    const valores: unknown[] = [companyUuid];
    let where = `o.company_uuid = $1 AND o.deleted_at IS NULL`;
    if (f.status) {
      valores.push(f.status);
      where += ` AND o.status = $${valores.length}`;
    }
    const base = `FROM servico_ocorrencias o
         LEFT JOIN servico_pedidos p ON p.uuid = o.pedido_uuid AND p.company_uuid = o.company_uuid AND p.deleted_at IS NULL
         LEFT JOIN servico_pessoas cl ON cl.uuid = o.cliente_uuid AND cl.company_uuid = o.company_uuid AND cl.deleted_at IS NULL
         LEFT JOIN servico_prestadores pr ON pr.uuid = o.prestador_uuid AND pr.company_uuid = o.company_uuid AND pr.deleted_at IS NULL
         LEFT JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = o.company_uuid AND pe.deleted_at IS NULL
        WHERE ${where}`;
    const [{ total }] = await this.hub.database!.query(`SELECT count(*)::int AS total ${base}`, valores);
    const linhas = await this.hub.database!.query(
      `SELECT o.uuid, o.tipo, o.status, o.created_at, o.resolvida_em, p.uuid AS pedido_uuid, p.titulo, cl.nome AS cliente_nome, pe.nome AS prestador_nome
         ${base} ORDER BY (o.status = 'aberta') DESC, o.created_at DESC, o.uuid DESC LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, f.porPagina, (f.pagina - 1) * f.porPagina],
    );
    return {
      total: total as number,
      data: linhas.map((l: any) => ({
        uuid: l.uuid,
        tipo: l.tipo,
        status: l.status,
        pedido: { uuid: l.pedido_uuid, titulo: l.titulo ?? null },
        clienteNome: l.cliente_nome ?? null,
        prestadorNome: l.prestador_nome ?? null,
        criadaEm: l.created_at,
        resolvidaEm: l.resolvida_em,
      })),
    };
  }

  /** Única exceção à privacidade do chat: as mensagens da conversa do prestador contratado (as 500 mais recentes, em ordem cronológica). */
  async detalhe(companyUuid: string, uuid: string) {
    const db = this.hub.database!;
    const [o] = await db.query(
      `SELECT o.uuid, o.tipo, o.status, o.relato, o.created_at, o.resolvida_em, o.observacao_empresa, o.resolvida_por_uuid,
              p.uuid AS pedido_uuid, p.titulo, p.descricao, p.status AS pedido_status, p.contratado_em,
              cl.uuid AS cliente_uuid, cl.nome AS cliente_nome, cl.telefone AS cliente_telefone,
              pr.uuid AS prestador_uuid, pe.uuid AS prestador_pessoa_uuid, pe.nome AS prestador_nome, pe.telefone AS prestador_telefone
         FROM servico_ocorrencias o
         LEFT JOIN servico_pedidos p ON p.uuid = o.pedido_uuid AND p.company_uuid = o.company_uuid AND p.deleted_at IS NULL
         LEFT JOIN servico_pessoas cl ON cl.uuid = o.cliente_uuid AND cl.company_uuid = o.company_uuid AND cl.deleted_at IS NULL
         LEFT JOIN servico_prestadores pr ON pr.uuid = o.prestador_uuid AND pr.company_uuid = o.company_uuid AND pr.deleted_at IS NULL
         LEFT JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = o.company_uuid AND pe.deleted_at IS NULL
        WHERE o.uuid = $1 AND o.company_uuid = $2 AND o.deleted_at IS NULL`,
      [uuid, companyUuid],
    );
    if (!o) return null;
    const mensagens = await db.query(
      `SELECT * FROM (
         SELECT m.uuid, m.autor_pessoa_uuid, m.sistema, m.texto, m.created_at, a.uuid AS arquivo_uuid, a.midia, a.duracao_segundos
           FROM servico_conversas cv
           JOIN servico_mensagens m ON m.conversa_uuid = cv.uuid AND m.company_uuid = cv.company_uuid AND m.deleted_at IS NULL
           LEFT JOIN servico_arquivos a ON a.uuid = m.arquivo_uuid AND a.company_uuid = m.company_uuid AND a.deleted_at IS NULL
          WHERE cv.pedido_uuid = $1 AND cv.prestador_uuid = $2 AND cv.company_uuid = $3 AND cv.deleted_at IS NULL
          ORDER BY m.created_at DESC, m.uuid DESC
          LIMIT $4
       ) ultimas ORDER BY created_at ASC, uuid ASC`,
      [o.pedido_uuid, o.prestador_uuid, companyUuid, MAX_MENSAGENS_OCORRENCIA],
    );
    return {
      uuid: o.uuid,
      tipo: o.tipo,
      status: o.status,
      relato: o.relato,
      criadaEm: o.created_at,
      resolvidaEm: o.resolvida_em,
      observacao: o.observacao_empresa,
      resolvidaPorUuid: o.resolvida_por_uuid,
      pedido: { uuid: o.pedido_uuid, titulo: o.titulo ?? null, descricao: o.descricao ?? null, status: o.pedido_status ?? null, contratadoEm: o.contratado_em ?? null },
      cliente: { uuid: o.cliente_uuid, nome: o.cliente_nome ?? null, telefone: o.cliente_telefone ?? null },
      prestador: { uuid: o.prestador_uuid, nome: o.prestador_nome ?? null, telefone: o.prestador_telefone ?? null },
      mensagens: mensagens.map((m: any) => ({
        uuid: m.uuid,
        autorPessoaUuid: m.autor_pessoa_uuid,
        sistema: m.sistema,
        texto: m.texto,
        arquivo: m.arquivo_uuid ? { uuid: m.arquivo_uuid, midia: m.midia, duracaoSegundos: m.duracao_segundos } : null,
        criadoEm: m.created_at,
      })),
    };
  }

  /** `true` resolveu; `false` já estava resolvida; `null` não existe nesta empresa. */
  async resolver(companyUuid: string, uuid: string, usuarioUuid: string | null, observacao: string): Promise<boolean | null> {
    return this.hub.database!.transaction(async (m) => {
      const [o] = await m.query(`SELECT status FROM servico_ocorrencias WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL FOR UPDATE`, [uuid, companyUuid]);
      if (!o) return null;
      if (o.status !== "aberta") return false;
      await m.query(
        `UPDATE servico_ocorrencias SET status = 'resolvida', observacao_empresa = $3, resolvida_por_uuid = $4, resolvida_em = now(), updated_at = now()
          WHERE uuid = $1 AND company_uuid = $2`,
        [uuid, companyUuid, observacao, usuarioUuid],
      );
      return true;
    });
  }
}
