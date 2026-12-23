import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MidiaTipo, PedidoStatus } from "../shared/servicos.tipos";
import { coordenadas, trajetoDaLinha } from "./pedidos.repository";

export type FiltroPedidosPainel = {
  status?: PedidoStatus;
  categoriaUuid?: string;
  servicoUuid?: string;
  cidadeIbge?: string;
  /** Data `YYYY-MM-DD` ou instante ISO normalizado (UTC). */
  de?: string;
  ate?: string;
  /** `ate` veio só com a data: vale o dia inteiro. */
  ateDiaInteiro?: boolean;
  pagina: number;
  porPagina: number;
};

/** Consultas do painel da empresa. Todo JOIN filtra `company_uuid` e `deleted_at`. */
export class PainelPedidosRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async listar(companyUuid: string, f: FiltroPedidosPainel) {
    const valores: unknown[] = [companyUuid];
    const par = (v: unknown) => {
      valores.push(v);
      return `$${valores.length}`;
    };
    let where = `p.company_uuid = $1 AND p.deleted_at IS NULL`;
    if (f.status) where += ` AND p.status = ${par(f.status)}`;
    if (f.categoriaUuid) where += ` AND p.categoria_uuid = ${par(f.categoriaUuid)}`;
    if (f.servicoUuid) where += ` AND p.servico_uuid = ${par(f.servicoUuid)}`;
    if (f.cidadeIbge) where += ` AND p.cidade_ibge = ${par(f.cidadeIbge)}`;
    // `created_at` é `timestamp` (sem fuso, gravado pelo now() da sessão): data de calendário compara como data; instante com fuso vira timestamptz.
    if (f.de) where += ` AND p.created_at >= ${par(f.de)}::timestamptz`;
    if (f.ate) where += f.ateDiaInteiro ? ` AND p.created_at < (${par(f.ate)}::date + 1)` : ` AND p.created_at <= ${par(f.ate)}::timestamptz`;
    const base = `FROM servico_pedidos p
         LEFT JOIN servico_categorias c ON c.uuid = p.categoria_uuid AND c.company_uuid = p.company_uuid AND c.deleted_at IS NULL
         LEFT JOIN servico_servicos s ON s.uuid = p.servico_uuid AND s.company_uuid = p.company_uuid AND s.deleted_at IS NULL
         LEFT JOIN servico_pessoas cl ON cl.uuid = p.cliente_uuid AND cl.company_uuid = p.company_uuid AND cl.deleted_at IS NULL
        WHERE ${where}`;
    const [{ total }] = await this.hub.database!.query(`SELECT count(*)::int AS total ${base}`, valores);
    const linhas = await this.hub.database!.query(
      `SELECT p.uuid, p.titulo, p.status, p.cidade, p.uf, p.cidade_ibge, p.created_at, c.nome AS categoria_nome, p.servico_uuid, s.nome AS servico_nome, cl.nome AS cliente_nome
         ${base} ORDER BY p.created_at DESC, p.uuid DESC LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, f.porPagina, (f.pagina - 1) * f.porPagina],
    );
    return {
      total: total as number,
      data: linhas.map((l: any) => ({
        uuid: l.uuid,
        titulo: l.titulo,
        status: l.status as PedidoStatus,
        categoriaNome: l.categoria_nome ?? null,
        servico: { uuid: l.servico_uuid, nome: l.servico_nome ?? null },
        clienteNome: l.cliente_nome ?? null,
        cidade: l.cidade,
        uf: l.uf,
        cidadeIbge: l.cidade_ibge,
        criadoEm: l.created_at,
      })),
    };
  }

  /** Pedido completo para a equipe. Nunca carrega mensagens: o chat é privado entre cliente e prestador. */
  async detalhe(companyUuid: string, uuid: string) {
    const db = this.hub.database!;
    const [p] = await db.query(
      `SELECT p.*, c.nome AS categoria_nome, s.nome AS servico_nome, cl.nome AS cliente_nome, cl.telefone AS cliente_telefone, cl.email AS cliente_email,
              pe.nome AS contratado_nome, pe.telefone AS contratado_telefone
         FROM servico_pedidos p
         LEFT JOIN servico_categorias c ON c.uuid = p.categoria_uuid AND c.company_uuid = p.company_uuid AND c.deleted_at IS NULL
         LEFT JOIN servico_servicos s ON s.uuid = p.servico_uuid AND s.company_uuid = p.company_uuid AND s.deleted_at IS NULL
         LEFT JOIN servico_pessoas cl ON cl.uuid = p.cliente_uuid AND cl.company_uuid = p.company_uuid AND cl.deleted_at IS NULL
         LEFT JOIN servico_prestadores pr ON pr.uuid = p.prestador_contratado_uuid AND pr.company_uuid = p.company_uuid AND pr.deleted_at IS NULL
         LEFT JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = p.company_uuid AND pe.deleted_at IS NULL
        WHERE p.uuid = $1 AND p.company_uuid = $2 AND p.deleted_at IS NULL`,
      [uuid, companyUuid],
    );
    if (!p) return null;
    const arquivos = await db.query(
      `SELECT uuid, midia, duracao_segundos FROM servico_arquivos
        WHERE company_uuid = $1 AND dono_tipo = 'pedido' AND dono_uuid = $2 AND confirmado AND deleted_at IS NULL ORDER BY created_at`,
      [companyUuid, uuid],
    );
    const interessados = await db.query(
      `SELECT cv.prestador_uuid AS uuid, pe.nome, cv.status AS conversa_status
         FROM servico_conversas cv
         LEFT JOIN servico_prestadores pr ON pr.uuid = cv.prestador_uuid AND pr.company_uuid = cv.company_uuid AND pr.deleted_at IS NULL
         LEFT JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = cv.company_uuid AND pe.deleted_at IS NULL
        WHERE cv.pedido_uuid = $1 AND cv.company_uuid = $2 AND cv.deleted_at IS NULL
        ORDER BY cv.created_at, cv.uuid`,
      [uuid, companyUuid],
    );
    return {
      uuid: p.uuid,
      titulo: p.titulo,
      descricao: p.descricao,
      quando: p.quando,
      status: p.status as PedidoStatus,
      categoria: { uuid: p.categoria_uuid, nome: p.categoria_nome ?? null },
      servico: { uuid: p.servico_uuid, nome: p.servico_nome ?? null },
      cliente: { uuid: p.cliente_uuid, nome: p.cliente_nome ?? null, telefone: p.cliente_telefone ?? null, email: p.cliente_email ?? null },
      endereco: {
        cep: p.cep,
        logradouro: p.logradouro,
        numero: p.numero,
        complemento: p.complemento,
        bairro: p.bairro,
        cidade: p.cidade,
        uf: p.uf,
        cidadeIbge: p.cidade_ibge,
        ...coordenadas(p),
      },
      trajeto: trajetoDaLinha(p, true),
      criadoEm: p.created_at,
      contratadoEm: p.contratado_em,
      finalizadoEm: p.finalizado_em,
      canceladoEm: p.cancelado_em,
      expiraEm: p.expira_em,
      contratado: p.prestador_contratado_uuid ? { uuid: p.prestador_contratado_uuid, nome: p.contratado_nome ?? null, telefone: p.contratado_telefone ?? null } : null,
      arquivos: arquivos.map((a: any) => ({ uuid: a.uuid, midia: a.midia as MidiaTipo, duracaoSegundos: a.duracao_segundos })),
      interessados: interessados.map((i: any) => ({ uuid: i.uuid, nome: i.nome ?? null, conversaStatus: i.conversa_status })),
    };
  }
}
