import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ArquivoDono, MidiaTipo } from "../shared/servicos.tipos";

export type ArquivoServico = {
  uuid: string;
  companyUuid: string;
  donoTipo: ArquivoDono;
  donoUuid: string | null;
  midia: MidiaTipo;
  path: string;
  mime: string | null;
  tamanhoBytes: number | null;
  duracaoSegundos: number | null;
  confirmado: boolean;
  enviadoPorPessoaUuid: string | null;
};

export type ArquivoNovo = Omit<ArquivoServico, "confirmado">;

const COLUNAS = `uuid, company_uuid, dono_tipo, dono_uuid, midia, path, mime, tamanho_bytes, duracao_segundos, confirmado, enviado_por_pessoa_uuid`;

function mapear(l: any): ArquivoServico {
  return {
    uuid: l.uuid,
    companyUuid: l.company_uuid,
    donoTipo: l.dono_tipo,
    donoUuid: l.dono_uuid,
    midia: l.midia,
    path: l.path,
    mime: l.mime,
    tamanhoBytes: l.tamanho_bytes === null ? null : Number(l.tamanho_bytes),
    duracaoSegundos: l.duracao_segundos,
    confirmado: l.confirmado,
    enviadoPorPessoaUuid: l.enviado_por_pessoa_uuid,
  };
}

/** Pendente de associação (ou sem confirmar) há mais de 24 h deixa de contar nos limites. */
const VALIDO_PARA_LIMITE = `(confirmado OR created_at > now() - interval '24 hours')`;

export class ArquivosRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async inserir(novo: ArquivoNovo): Promise<void> {
    await this.hub.database!.query(
      `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, dono_uuid, midia, path, mime, tamanho_bytes, duracao_segundos, confirmado, enviado_por_pessoa_uuid)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, $10)`,
      [novo.uuid, novo.companyUuid, novo.donoTipo, novo.donoUuid, novo.midia, novo.path, novo.mime, novo.tamanhoBytes, novo.duracaoSegundos, novo.enviadoPorPessoaUuid],
    );
  }

  async buscar(companyUuid: string, uuid: string): Promise<ArquivoServico | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_arquivos WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`,
      [uuid, companyUuid],
    );
    return linha ? mapear(linha) : null;
  }

  async confirmar(companyUuid: string, uuid: string, tamanhoBytes: number): Promise<void> {
    await this.hub.database!.query(
      `UPDATE servico_arquivos SET confirmado = true, tamanho_bytes = $3, updated_at = now() WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`,
      [uuid, companyUuid, tamanhoBytes],
    );
  }

  async excluir(companyUuid: string, uuid: string): Promise<void> {
    await this.hub.database!.query(`UPDATE servico_arquivos SET deleted_at = now(), updated_at = now() WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`, [
      uuid,
      companyUuid,
    ]);
  }

  /** Foto de perfil anterior (confirmada) da pessoa, para substituição. Exclui o arquivo informado. */
  async fotosPessoaAnteriores(companyUuid: string, pessoaUuid: string, exceto: string): Promise<ArquivoServico[]> {
    const linhas = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_arquivos
        WHERE company_uuid = $1 AND dono_tipo = 'foto_pessoa' AND dono_uuid = $2 AND uuid <> $3 AND confirmado AND deleted_at IS NULL`,
      [companyUuid, pessoaUuid, exceto],
    );
    return linhas.map(mapear);
  }

  async pedidoDoCliente(companyUuid: string, pedidoUuid: string, pessoaUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(
      `SELECT 1 FROM servico_pedidos WHERE uuid = $1 AND company_uuid = $2 AND cliente_uuid = $3 AND deleted_at IS NULL`,
      [pedidoUuid, companyUuid, pessoaUuid],
    );
    return !!linha;
  }

  async prestadorDaPessoa(companyUuid: string, pessoaUuid: string): Promise<{ uuid: string } | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT uuid FROM servico_prestadores WHERE company_uuid = $1 AND pessoa_uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, pessoaUuid],
    );
    return linha ? { uuid: linha.uuid } : null;
  }

  /** A pessoa é o cliente do pedido ou o prestador da conversa. */
  async participaDaConversa(companyUuid: string, conversaUuid: string, pessoaUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(
      `SELECT 1
         FROM servico_conversas c
         JOIN servico_pedidos p ON p.uuid = c.pedido_uuid AND p.deleted_at IS NULL
         JOIN servico_prestadores pr ON pr.uuid = c.prestador_uuid AND pr.deleted_at IS NULL
        WHERE c.uuid = $1 AND c.company_uuid = $2 AND c.deleted_at IS NULL
          AND (p.cliente_uuid = $3 OR pr.pessoa_uuid = $3)`,
      [conversaUuid, companyUuid, pessoaUuid],
    );
    return !!linha;
  }

  /** Arquivos de pedido da pessoa: pendentes (sem pedido, recentes) + os já associados ao pedido. */
  async contarMidiaPedido(companyUuid: string, pessoaUuid: string, pedidoUuid: string | null, midia: MidiaTipo): Promise<number> {
    const [linha] = await this.hub.database!.query(
      `SELECT count(*)::int AS total FROM servico_arquivos
        WHERE company_uuid = $1 AND dono_tipo = 'pedido' AND midia = $2 AND deleted_at IS NULL
          AND ((dono_uuid IS NULL AND enviado_por_pessoa_uuid = $3 AND created_at > now() - interval '24 hours')
               OR ($4::uuid IS NOT NULL AND dono_uuid = $4::uuid AND ${VALIDO_PARA_LIMITE}))`,
      [companyUuid, midia, pessoaUuid, pedidoUuid],
    );
    return linha.total;
  }

  async contarPortfolio(companyUuid: string, prestadorUuid: string): Promise<number> {
    const [linha] = await this.hub.database!.query(
      `SELECT count(*)::int AS total FROM servico_arquivos
        WHERE company_uuid = $1 AND dono_tipo = 'portfolio' AND dono_uuid = $2 AND deleted_at IS NULL AND ${VALIDO_PARA_LIMITE}`,
      [companyUuid, prestadorUuid],
    );
    return linha.total;
  }

  // Consultas de acesso (leitura).

  async pedidoVisivel(companyUuid: string, pedidoUuid: string, pessoaUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(
      `SELECT 1 FROM servico_pedidos p
        WHERE p.uuid = $1 AND p.company_uuid = $2 AND p.deleted_at IS NULL
          AND (p.cliente_uuid = $3
               OR EXISTS (SELECT 1 FROM servico_avisos a
                            JOIN servico_prestadores pr ON pr.uuid = a.prestador_uuid AND pr.deleted_at IS NULL AND pr.status = 'aprovado'
                           WHERE a.pedido_uuid = p.uuid AND a.deleted_at IS NULL AND a.liberar_em <= now() AND pr.pessoa_uuid = $3)
               OR EXISTS (SELECT 1 FROM servico_conversas c
                            JOIN servico_prestadores pr ON pr.uuid = c.prestador_uuid AND pr.deleted_at IS NULL
                           WHERE c.pedido_uuid = p.uuid AND c.deleted_at IS NULL AND pr.pessoa_uuid = $3))`,
      [pedidoUuid, companyUuid, pessoaUuid],
    );
    return !!linha;
  }
}
