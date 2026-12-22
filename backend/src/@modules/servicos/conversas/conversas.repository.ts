import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PedidosRepository } from "../pedidos/pedidos.repository";
import { ConversaStatus, MidiaTipo } from "../shared/servicos.tipos";

export const POR_PAGINA = 50;
export const MSG_CONVERSA_NAO_ENCONTRADA = "Conversa não encontrada";
export const MSG_PEDIDO_NAO_ENCONTRADO = "Pedido não encontrado";
export const MSG_CONVERSA_ENCERRADA = "Conversa encerrada";
export const MSG_ARQUIVO_INVALIDO = "Arquivo inválido";
export const MSG_ANTES_DE_INVALIDO = "Mensagem de referência inválida";

/** O outro lado, o título do pedido e o que mais for preciso para avisar quem recebeu. */
export type MensagemGravada = { conversaUuid: string; mensagemUuid: string; destinatarioUuid: string; tituloPedido: string };

export type ConversaDoParticipante = { uuid: string; status: ConversaStatus; tituloPedido: string; outroUuid: string };

export type MensagemListada = {
  uuid: string;
  autorPessoaUuid: string | null;
  minha: boolean;
  sistema: boolean;
  texto: string | null;
  arquivo: { uuid: string; midia: MidiaTipo; duracaoSegundos: number | null } | null;
  lidaEm: Date | null;
  criadoEm: Date;
};

/** Dentro da transação: grava a mensagem e move `ultima_mensagem_em` da conversa. */
async function inserirMensagem(m: any, companyUuid: string, conversaUuid: string, autorUuid: string, texto: string | null, arquivoUuid: string | null) {
  const uuid = randomUUID();
  await m.query(
    `INSERT INTO servico_mensagens (uuid, company_uuid, conversa_uuid, autor_pessoa_uuid, texto, arquivo_uuid) VALUES ($1, $2, $3, $4, $5, $6)`,
    [uuid, companyUuid, conversaUuid, autorUuid, texto, arquivoUuid],
  );
  await m.query(`UPDATE servico_conversas SET ultima_mensagem_em = now(), updated_at = now() WHERE uuid = $1 AND company_uuid = $2`, [conversaUuid, companyUuid]);
  return uuid;
}

export class ConversasRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /**
   * "Tenho interesse": só com o pedido disponível para o prestador (mesma regra da lista dele). Cria a conversa, ou reaproveita
   * a do par pedido/prestador, e grava a mensagem. O pedido fica travado, então não corre com cancelamento ou expiração.
   */
  async interesse(companyUuid: string, pessoaUuid: string, pedidoUuid: string, texto: string): Promise<MensagemGravada> {
    return this.hub.database!.transaction(async (m) => {
      const [p] = await m.query(
        `SELECT pr.uuid AS prestador_uuid, p.cliente_uuid, p.titulo
         ${PedidosRepository.DISPONIVEL} AND p.uuid = $3
         FOR UPDATE OF p`,
        [companyUuid, pessoaUuid, pedidoUuid],
      );
      if (!p) throw new ApiError(MSG_PEDIDO_NAO_ENCONTRADO, 404);
      const [conversa] = await m.query(
        `INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid, status) VALUES ($1, $2, $3, $4, 'ativa')
         ON CONFLICT (pedido_uuid, prestador_uuid) WHERE deleted_at IS NULL DO UPDATE SET updated_at = now()
         RETURNING uuid`,
        [randomUUID(), companyUuid, pedidoUuid, p.prestador_uuid],
      );
      const mensagemUuid = await inserirMensagem(m, companyUuid, conversa.uuid, pessoaUuid, texto, null);
      return { conversaUuid: conversa.uuid, mensagemUuid, destinatarioUuid: p.cliente_uuid, tituloPedido: p.titulo };
    });
  }

  /** A conversa, se a pessoa for o cliente do pedido ou o prestador dela; senão null. */
  async doParticipante(companyUuid: string, conversaUuid: string, pessoaUuid: string): Promise<ConversaDoParticipante | null> {
    const [c] = await this.hub.database!.query(
      `SELECT c.uuid, c.status, p.titulo, p.cliente_uuid, pr.pessoa_uuid AS prestador_pessoa_uuid
         FROM servico_conversas c
         JOIN servico_pedidos p ON p.uuid = c.pedido_uuid AND p.company_uuid = c.company_uuid AND p.deleted_at IS NULL
         JOIN servico_prestadores pr ON pr.uuid = c.prestador_uuid AND pr.company_uuid = c.company_uuid AND pr.deleted_at IS NULL
        WHERE c.uuid = $1 AND c.company_uuid = $2 AND c.deleted_at IS NULL AND (p.cliente_uuid = $3 OR pr.pessoa_uuid = $3)`,
      [conversaUuid, companyUuid, pessoaUuid],
    );
    if (!c) return null;
    return {
      uuid: c.uuid,
      status: c.status,
      tituloPedido: c.titulo,
      outroUuid: c.cliente_uuid === pessoaUuid ? c.prestador_pessoa_uuid : c.cliente_uuid,
    };
  }

  /** Grava a mensagem do participante. A conversa é travada: cancelar/expirar o pedido não corre com o envio. */
  async enviar(companyUuid: string, conversa: ConversaDoParticipante, autorUuid: string, texto: string | null, arquivoUuid: string | null): Promise<MensagemGravada> {
    return this.hub.database!.transaction(async (m) => {
      const [atual] = await m.query(`SELECT status FROM servico_conversas WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL FOR UPDATE`, [
        conversa.uuid,
        companyUuid,
      ]);
      if (!atual) throw new ApiError(MSG_CONVERSA_NAO_ENCONTRADA, 404);
      if (atual.status !== "ativa") throw new ApiError(MSG_CONVERSA_ENCERRADA, 409);
      if (arquivoUuid) {
        const [arquivo] = await m.query(
          `SELECT 1 FROM servico_arquivos a
            WHERE a.uuid = $1 AND a.company_uuid = $2 AND a.dono_tipo = 'mensagem' AND a.dono_uuid = $3 AND a.confirmado AND a.midia IN ('foto', 'audio')
              AND a.enviado_por_pessoa_uuid = $4 AND a.deleted_at IS NULL
              AND NOT EXISTS (SELECT 1 FROM servico_mensagens x WHERE x.arquivo_uuid = a.uuid AND x.deleted_at IS NULL)`,
          [arquivoUuid, companyUuid, conversa.uuid, autorUuid],
        );
        if (!arquivo) throw new ApiError(MSG_ARQUIVO_INVALIDO, 400);
      }
      const mensagemUuid = await inserirMensagem(m, companyUuid, conversa.uuid, autorUuid, texto, arquivoUuid);
      return { conversaUuid: conversa.uuid, mensagemUuid, destinatarioUuid: conversa.outroUuid, tituloPedido: conversa.tituloPedido };
    });
  }

  /** Conversas da pessoa (como cliente ou prestador), da atividade mais recente para a mais antiga. */
  async listar(companyUuid: string, pessoaUuid: string) {
    const linhas = await this.hub.database!.query(
      `SELECT c.uuid, c.status, p.uuid AS pedido_uuid, p.titulo, p.status AS pedido_status, p.cliente_uuid, c.prestador_uuid,
              outro.nome AS outro_nome, foto.path AS foto_path, pr.nota_media,
              ult.texto AS ult_texto, ult.arquivo_uuid AS ult_arquivo, ult.sistema AS ult_sistema, ult.created_at AS ult_em, ult.autor_pessoa_uuid AS ult_autor,
              (SELECT count(*) FROM servico_mensagens n
                WHERE n.conversa_uuid = c.uuid AND n.deleted_at IS NULL AND n.sistema = false AND n.lida_em IS NULL
                  AND n.autor_pessoa_uuid IS DISTINCT FROM $2)::int AS nao_lidas
         FROM servico_conversas c
         JOIN servico_pedidos p ON p.uuid = c.pedido_uuid AND p.company_uuid = c.company_uuid AND p.deleted_at IS NULL
         JOIN servico_prestadores pr ON pr.uuid = c.prestador_uuid AND pr.company_uuid = c.company_uuid AND pr.deleted_at IS NULL
         JOIN servico_pessoas outro ON outro.uuid = CASE WHEN p.cliente_uuid = $2 THEN pr.pessoa_uuid ELSE p.cliente_uuid END
         LEFT JOIN servico_arquivos foto ON foto.uuid = outro.foto_arquivo_uuid AND foto.deleted_at IS NULL AND foto.confirmado
         LEFT JOIN LATERAL (SELECT texto, arquivo_uuid, sistema, created_at, autor_pessoa_uuid FROM servico_mensagens
                             WHERE conversa_uuid = c.uuid AND deleted_at IS NULL ORDER BY created_at DESC, uuid DESC LIMIT 1) ult ON true
        WHERE c.company_uuid = $1 AND c.deleted_at IS NULL AND (p.cliente_uuid = $2 OR pr.pessoa_uuid = $2)
        ORDER BY COALESCE(c.ultima_mensagem_em, c.created_at) DESC, c.uuid`,
      [companyUuid, pessoaUuid],
    );
    return linhas.map((l: any) => {
      const souCliente = l.cliente_uuid === pessoaUuid;
      return {
        uuid: l.uuid as string,
        pedido: { uuid: l.pedido_uuid as string, titulo: l.titulo as string, status: l.pedido_status as string },
        // Nota só aparece para o cliente, que escolhe entre prestadores.
        outro: { nome: l.outro_nome as string, fotoPath: l.foto_path as string | null, ...(souCliente && l.nota_media !== null ? { notaMedia: Number(l.nota_media) } : {}) },
        // Só o cliente dono do pedido pode contratar pela conversa.
        ...(souCliente ? { prestadorUuid: l.prestador_uuid as string } : {}),
        ultimaMensagem: l.ult_em
          ? { texto: l.ult_texto as string | null, temArquivo: !!l.ult_arquivo, sistema: l.ult_sistema as boolean, minha: l.ult_autor === pessoaUuid && !l.ult_sistema, criadoEm: l.ult_em as Date }
          : null,
        naoLidas: l.nao_lidas as number,
        status: l.status as ConversaStatus,
      };
    });
  }

  /**
   * Uma página de mensagens, das mais novas para as mais antigas (o chamador inverte). `antesDe` é o uuid de uma mensagem desta
   * conversa; a ordem é (created_at, uuid), então não depende da precisão de timestamp do cliente.
   */
  async mensagens(companyUuid: string, conversaUuid: string, pessoaUuid: string, antesDe: string | null): Promise<{ mensagens: MensagemListada[]; temMais: boolean }> {
    if (antesDe) {
      const [ref] = await this.hub.database!.query(`SELECT 1 FROM servico_mensagens WHERE uuid = $1 AND conversa_uuid = $2 AND company_uuid = $3 AND deleted_at IS NULL`, [
        antesDe,
        conversaUuid,
        companyUuid,
      ]);
      if (!ref) throw new ApiError(MSG_ANTES_DE_INVALIDO, 400);
    }
    const linhas = await this.hub.database!.query(
      `SELECT m.uuid, m.autor_pessoa_uuid, m.sistema, m.texto, m.lida_em, m.created_at, a.uuid AS arquivo_uuid, a.midia, a.duracao_segundos
         FROM servico_mensagens m
         LEFT JOIN servico_arquivos a ON a.uuid = m.arquivo_uuid AND a.deleted_at IS NULL
        WHERE m.conversa_uuid = $1 AND m.company_uuid = $2 AND m.deleted_at IS NULL
          AND ($3::uuid IS NULL OR (m.created_at, m.uuid) < (SELECT r.created_at, r.uuid FROM servico_mensagens r WHERE r.uuid = $3))
        ORDER BY m.created_at DESC, m.uuid DESC
        LIMIT $4`,
      [conversaUuid, companyUuid, antesDe, POR_PAGINA + 1],
    );
    return {
      temMais: linhas.length > POR_PAGINA,
      mensagens: linhas.slice(0, POR_PAGINA).map((l: any) => ({
        uuid: l.uuid,
        autorPessoaUuid: l.autor_pessoa_uuid,
        minha: !l.sistema && l.autor_pessoa_uuid === pessoaUuid,
        sistema: l.sistema,
        texto: l.texto,
        arquivo: l.arquivo_uuid ? { uuid: l.arquivo_uuid, midia: l.midia, duracaoSegundos: l.duracao_segundos } : null,
        lidaEm: l.lida_em,
        criadoEm: l.created_at,
      })),
    };
  }

  /** Marca como lidas as mensagens do outro lado; devolve quantas mudaram. */
  async marcarLidas(companyUuid: string, conversaUuid: string, pessoaUuid: string): Promise<number> {
    // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
    const [linhas] = await this.hub.database!.query(
      `UPDATE servico_mensagens SET lida_em = now(), updated_at = now()
        WHERE conversa_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL AND sistema = false AND lida_em IS NULL
          AND autor_pessoa_uuid IS DISTINCT FROM $3
        RETURNING uuid`,
      [conversaUuid, companyUuid, pessoaUuid],
    );
    return linhas.length;
  }
}
