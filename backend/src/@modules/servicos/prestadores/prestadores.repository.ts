import { randomUUID } from "crypto";
import { EntityManager } from "typeorm";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { JOIN_VISIVEL } from "../arvore/arvore.repository";
import { PessoaTipo, PrestadorStatus } from "../shared/servicos.tipos";

export const MSG_DOCUMENTO_JA_CADASTRADO = "Já existe um cadastro com este documento";
export const MSG_SERVICO_INVALIDO = "Serviço inválido";

export type ServicoDoPrestador = { uuid: string; nome: string };

type ConsultaSql = Pick<EntityManager, "query">;

/** Serviços visíveis marcados pelo prestador (as marcações em serviços ocultos ficam guardadas, mas não aparecem). */
export async function buscarServicosVisiveis(db: ConsultaSql, companyUuid: string, prestadorUuid: string): Promise<ServicoDoPrestador[]> {
  const linhas: ServicoDoPrestador[] = await db.query(
    `SELECT s.uuid, s.nome FROM servico_prestador_servicos ps
       JOIN servico_servicos s ON s.uuid = ps.servico_uuid AND s.ativo AND s.deleted_at IS NULL
       ${JOIN_VISIVEL}
      WHERE ps.prestador_uuid = $1 AND ps.company_uuid = $2 AND ps.deleted_at IS NULL ORDER BY s.nome, s.uuid`,
    [prestadorUuid, companyUuid],
  );
  return linhas.map((linha) => ({ uuid: linha.uuid, nome: linha.nome }));
}

export type PerfilPrestadorDados = {
  tipo: PessoaTipo;
  documento: string;
  nome: string;
  nomeFantasia: string | null;
  descricao: string | null;
  /** Só serviços visíveis; as marcações em serviços ocultos são preservadas. */
  servicosUuids: string[];
  cidades: { ibge: number; nome: string; uf: string }[];
  /** undefined = não mexe; null = remove a foto. */
  fotoArquivoUuid?: string | null;
  /** undefined = não mexe; lista = substitui o portfólio. */
  portfolioUuids?: string[];
};

export type PrestadorResumo = { uuid: string; pessoaUuid: string; status: PrestadorStatus };

export type ListarPrestadoresFiltro = {
  status?: PrestadorStatus;
  /** Prestador com algum serviço (não excluído) desta categoria. */
  categoriaUuid?: string;
  servicoUuid?: string;
  cidadeIbge?: number;
  busca?: string;
  pagina: number;
  porPagina: number;
};

/** Status depois de o prestador salvar o perfil. */
export function statusAposSalvar(atual: PrestadorStatus, mudouDocumentoOuNome: boolean): PrestadorStatus {
  if (atual === "recusado") return "pendente";
  if (atual === "aprovado" && mudouDocumentoOuNome) return "pendente";
  return atual;
}

export class PrestadoresRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** Quantos dos arquivos são confirmados, do tipo e enviados pela pessoa. */
  async arquivosDaPessoa(companyUuid: string, pessoaUuid: string, donoTipo: "foto_pessoa" | "portfolio", uuids: string[]): Promise<number> {
    const [l] = await this.hub.database!.query(
      `SELECT count(*)::int AS total FROM servico_arquivos
        WHERE company_uuid = $1 AND uuid = ANY($2::uuid[]) AND dono_tipo = $3 AND confirmado AND enviado_por_pessoa_uuid = $4 AND deleted_at IS NULL`,
      [companyUuid, uuids, donoTipo, pessoaUuid],
    );
    return l.total;
  }

  async planoAtivo(companyUuid: string, planoUuid: string): Promise<boolean> {
    const [l] = await this.hub.database!.query(
      `SELECT 1 FROM servico_planos WHERE company_uuid = $1 AND uuid = $2 AND ativo AND deleted_at IS NULL`,
      [companyUuid, planoUuid],
    );
    return !!l;
  }

  /** Salva o perfil numa transação; devolve os paths das fotos de perfil substituídas (para remover do storage). */
  async salvarPerfil(companyUuid: string, pessoaUuid: string, dados: PerfilPrestadorDados): Promise<{ fotosRemovidas: string[] }> {
    try {
      return await this.hub.database!.transaction(async (m) => {
        const [antes] = await m.query(`SELECT tipo, documento, nome FROM servico_pessoas WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR UPDATE`, [
          companyUuid,
          pessoaUuid,
        ]);
        await m.query(
          `UPDATE servico_pessoas
              SET tipo = $3, documento = $4, nome = $5, nome_fantasia = $6, eh_prestador = true,
                  foto_arquivo_uuid = CASE WHEN $7::boolean THEN $8::uuid ELSE foto_arquivo_uuid END, updated_at = now()
            WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
          [companyUuid, pessoaUuid, dados.tipo, dados.documento, dados.nome, dados.nomeFantasia, dados.fotoArquivoUuid !== undefined, dados.fotoArquivoUuid ?? null],
        );
        const mudou = antes?.documento !== dados.documento || antes?.nome !== dados.nome || antes?.tipo !== dados.tipo;

        const [existente] = await m.query(
          `SELECT uuid, status FROM servico_prestadores WHERE company_uuid = $1 AND pessoa_uuid = $2 AND deleted_at IS NULL FOR UPDATE`,
          [companyUuid, pessoaUuid],
        );
        let prestadorUuid: string;
        if (!existente) {
          prestadorUuid = randomUUID();
          await m.query(
            `INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, descricao, status) VALUES ($1, $2, $3, $4, 'pendente')`,
            [prestadorUuid, companyUuid, pessoaUuid, dados.descricao],
          );
        } else {
          prestadorUuid = existente.uuid;
          const status = statusAposSalvar(existente.status, mudou);
          const limparMotivo = status === "pendente" && existente.status !== "pendente";
          await m.query(
            `UPDATE servico_prestadores
                SET descricao = $3, status = $4, motivo_status = CASE WHEN $5::boolean THEN NULL ELSE motivo_status END, updated_at = now()
              WHERE company_uuid = $1 AND uuid = $2`,
            [companyUuid, prestadorUuid, dados.descricao, status, limparMotivo],
          );
        }

        await this.travarServicosVisiveis(m, companyUuid, dados.servicosUuids);
        await this.trocarServicosVisiveis(m, { companyUuid, prestadorUuid, servicosUuids: dados.servicosUuids });

        // Cidades.
        const ibges = dados.cidades.map((c) => String(c.ibge));
        await m.query(
          `UPDATE servico_prestador_cidades SET deleted_at = now(), updated_at = now()
            WHERE company_uuid = $1 AND prestador_uuid = $2 AND deleted_at IS NULL AND cidade_ibge <> ALL($3::text[])`,
          [companyUuid, prestadorUuid, ibges],
        );
        for (const c of dados.cidades) {
          await m.query(
            `INSERT INTO servico_prestador_cidades (uuid, company_uuid, prestador_uuid, cidade_ibge, cidade, uf)
             SELECT $1::uuid, $2::uuid, $3::uuid, $4::varchar, $5::varchar, $6::varchar
              WHERE NOT EXISTS (SELECT 1 FROM servico_prestador_cidades x
                                 WHERE x.prestador_uuid = $3::uuid AND x.cidade_ibge = $4::varchar AND x.deleted_at IS NULL)`,
            [randomUUID(), companyUuid, prestadorUuid, String(c.ibge), c.nome, c.uf],
          );
        }

        // Portfólio enviado substitui o anterior.
        if (dados.portfolioUuids) {
          await m.query(
            `UPDATE servico_arquivos SET deleted_at = now(), updated_at = now()
              WHERE company_uuid = $1 AND dono_tipo = 'portfolio' AND dono_uuid = $2 AND deleted_at IS NULL AND uuid <> ALL($3::uuid[])`,
            [companyUuid, prestadorUuid, dados.portfolioUuids],
          );
          await m.query(
            `UPDATE servico_arquivos SET dono_uuid = $2, updated_at = now()
              WHERE company_uuid = $1 AND dono_tipo = 'portfolio' AND uuid = ANY($3::uuid[]) AND deleted_at IS NULL`,
            [companyUuid, prestadorUuid, dados.portfolioUuids],
          );
        }

        // Foto de perfil: a troca (ou remoção) acontece aqui; as outras fotos confirmadas da pessoa saem.
        if (dados.fotoArquivoUuid === undefined) return { fotosRemovidas: [] };
        // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
        const [removidas] = await m.query(
          `UPDATE servico_arquivos SET deleted_at = now(), updated_at = now()
            WHERE company_uuid = $1 AND dono_tipo = 'foto_pessoa' AND dono_uuid = $2 AND confirmado AND deleted_at IS NULL
              AND ($3::uuid IS NULL OR uuid <> $3::uuid)
            RETURNING path`,
          [companyUuid, pessoaUuid, dados.fotoArquivoUuid],
        );
        return { fotosRemovidas: removidas.map((l: any) => l.path as string) };
      });
    } catch (e: any) {
      if (e?.code === "23505") throw new ApiError(MSG_DOCUMENTO_JA_CADASTRADO, 409);
      throw e;
    }
  }

  /**
   * Trava (FOR SHARE) os serviços enviados e exige que todos estejam visíveis: a linha do serviço (não
   * a do grupo/categoria) fica travada, então excluir ou desativar o próprio serviço em paralelo espera este
   * salvar terminar, ou faz o salvar falhar com 400.
   */
  private async travarServicosVisiveis(m: EntityManager, companyUuid: string, servicosUuids: string[]): Promise<void> {
    const visiveis: { uuid: string }[] = await m.query(
      `SELECT s.uuid FROM servico_servicos s ${JOIN_VISIVEL}
        WHERE s.company_uuid = $1 AND s.uuid = ANY($2::uuid[]) AND s.ativo AND s.deleted_at IS NULL
        ORDER BY s.uuid FOR SHARE OF s`,
      [companyUuid, servicosUuids],
    );
    if (visiveis.length !== servicosUuids.length) throw new ApiError(MSG_SERVICO_INVALIDO, 400);
  }

  /** Remove só as marcações visíveis que saíram (as ocultas ficam guardadas) e insere as novas. */
  private async trocarServicosVisiveis(
    m: EntityManager,
    ids: { companyUuid: string; prestadorUuid: string; servicosUuids: string[] },
  ): Promise<void> {
    await m.query(
      `UPDATE servico_prestador_servicos ps SET deleted_at = now(), updated_at = now()
         FROM servico_servicos s ${JOIN_VISIVEL}
        WHERE ps.company_uuid = $1 AND ps.prestador_uuid = $2 AND ps.deleted_at IS NULL AND ps.servico_uuid <> ALL($3::uuid[])
          AND s.uuid = ps.servico_uuid AND s.ativo AND s.deleted_at IS NULL`,
      [ids.companyUuid, ids.prestadorUuid, ids.servicosUuids],
    );
    await m.query(
      `INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid)
       SELECT gen_random_uuid(), $1, $2, novo FROM unnest($3::uuid[]) AS novo
        WHERE NOT EXISTS (SELECT 1 FROM servico_prestador_servicos x
                           WHERE x.prestador_uuid = $2 AND x.servico_uuid = novo AND x.deleted_at IS NULL)`,
      [ids.companyUuid, ids.prestadorUuid, ids.servicosUuids],
    );
  }

  async resumo(companyUuid: string, uuid: string): Promise<PrestadorResumo | null> {
    const [l] = await this.hub.database!.query(
      `SELECT uuid, pessoa_uuid, status FROM servico_prestadores WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return l ? { uuid: l.uuid, pessoaUuid: l.pessoa_uuid, status: l.status } : null;
  }

  /** Muda o status só se ainda estiver no esperado (evita corrida entre dois cliques). */
  async mudarStatus(
    companyUuid: string,
    uuid: string,
    de: PrestadorStatus,
    para: PrestadorStatus,
    extra: { motivo?: string | null; planoUuid?: string; aprovadoPorUuid?: string },
  ): Promise<boolean> {
    const aprovando = para === "aprovado";
    // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
    const [linhas] = await this.hub.database!.query(
      `UPDATE servico_prestadores
          SET status = $4, motivo_status = $5,
              plano_uuid = COALESCE($6::uuid, plano_uuid),
              aprovado_em = CASE WHEN $7::boolean THEN now() ELSE aprovado_em END,
              aprovado_por_uuid = CASE WHEN $7::boolean THEN $8::uuid ELSE aprovado_por_uuid END,
              updated_at = now()
        WHERE company_uuid = $1 AND uuid = $2 AND status = $3 AND deleted_at IS NULL RETURNING uuid`,
      [companyUuid, uuid, de, para, extra.motivo ?? null, extra.planoUuid ?? null, aprovando, extra.aprovadoPorUuid ?? null],
    );
    return linhas.length > 0;
  }

  async trocarPlano(companyUuid: string, uuid: string, planoUuid: string): Promise<void> {
    await this.hub.database!.query(`UPDATE servico_prestadores SET plano_uuid = $3, updated_at = now() WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`, [
      companyUuid,
      uuid,
      planoUuid,
    ]);
  }

  async listar(companyUuid: string, f: ListarPrestadoresFiltro) {
    const valores: unknown[] = [companyUuid];
    let where = `p.company_uuid = $1 AND p.deleted_at IS NULL`;
    if (f.status) {
      valores.push(f.status);
      where += ` AND p.status = $${valores.length}`;
    }
    if (f.categoriaUuid) {
      valores.push(f.categoriaUuid);
      where += ` AND EXISTS (SELECT 1 FROM servico_prestador_servicos ps
                              JOIN servico_servicos s ON s.uuid = ps.servico_uuid AND s.deleted_at IS NULL
                              JOIN servico_grupos g ON g.uuid = s.grupo_uuid AND g.deleted_at IS NULL
                             WHERE ps.prestador_uuid = p.uuid AND ps.deleted_at IS NULL AND g.categoria_uuid = $${valores.length})`;
    }
    if (f.servicoUuid) {
      valores.push(f.servicoUuid);
      where += ` AND EXISTS (SELECT 1 FROM servico_prestador_servicos ps WHERE ps.prestador_uuid = p.uuid AND ps.servico_uuid = $${valores.length} AND ps.deleted_at IS NULL)`;
    }
    if (f.cidadeIbge) {
      valores.push(String(f.cidadeIbge));
      where += ` AND EXISTS (SELECT 1 FROM servico_prestador_cidades pci WHERE pci.prestador_uuid = p.uuid AND pci.cidade_ibge = $${valores.length} AND pci.deleted_at IS NULL)`;
    }
    const busca = f.busca?.trim();
    if (busca) {
      valores.push(`%${busca.replace(/[\\%_]/g, "\\$&")}%`);
      where += ` AND (pe.nome ILIKE $${valores.length} OR pe.nome_fantasia ILIKE $${valores.length}`;
      const digitos = busca.replace(/\D/g, "");
      if (digitos) {
        valores.push(`%${digitos}%`);
        where += ` OR pe.documento LIKE $${valores.length} OR pe.telefone LIKE $${valores.length}`;
      }
      where += `)`;
    }
    const base = `FROM servico_prestadores p JOIN servico_pessoas pe ON pe.uuid = p.pessoa_uuid LEFT JOIN servico_planos pl ON pl.uuid = p.plano_uuid WHERE ${where}`;
    const [{ total }] = await this.hub.database!.query(`SELECT count(*)::int AS total ${base}`, valores);
    const linhas = await this.hub.database!.query(
      `SELECT p.uuid, p.status, p.nota_media, p.avaliacoes_qtd, p.created_at, pe.nome, pe.nome_fantasia, pe.documento, pe.telefone, pe.email,
              p.plano_uuid, pl.nome AS plano_nome
         ${base} ORDER BY (p.status = 'pendente') DESC, pe.nome ASC, p.uuid ASC LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, f.porPagina, (f.pagina - 1) * f.porPagina],
    );
    return {
      total: total as number,
      data: linhas.map((l: any) => ({
        uuid: l.uuid,
        status: l.status,
        nome: l.nome,
        nomeFantasia: l.nome_fantasia,
        documento: l.documento,
        telefone: l.telefone,
        email: l.email,
        plano: l.plano_uuid ? { uuid: l.plano_uuid, nome: l.plano_nome } : null,
        notaMedia: l.nota_media === null ? null : Number(l.nota_media),
        avaliacoesQtd: l.avaliacoes_qtd,
        createdAt: l.created_at,
      })),
    };
  }

  async detalhe(companyUuid: string, uuid: string) {
    const db = this.hub.database!;
    const [l] = await db.query(
      `SELECT p.uuid, p.pessoa_uuid, p.status, p.descricao, p.motivo_status, p.plano_uuid, p.aprovado_em, p.nota_media, p.avaliacoes_qtd, p.created_at,
              pe.tipo, pe.documento, pe.nome, pe.nome_fantasia, pe.telefone, pe.email, pe.foto_arquivo_uuid, pl.nome AS plano_nome
         FROM servico_prestadores p
         JOIN servico_pessoas pe ON pe.uuid = p.pessoa_uuid
         LEFT JOIN servico_planos pl ON pl.uuid = p.plano_uuid
        WHERE p.company_uuid = $1 AND p.uuid = $2 AND p.deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    if (!l) return null;
    const servicos = await buscarServicosVisiveis(db, companyUuid, uuid);
    const cidades = await db.query(
      `SELECT cidade_ibge, cidade, uf FROM servico_prestador_cidades WHERE prestador_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL ORDER BY cidade`,
      [uuid, companyUuid],
    );
    const portfolio = await db.query(
      `SELECT uuid FROM servico_arquivos WHERE company_uuid = $1 AND dono_tipo = 'portfolio' AND dono_uuid = $2 AND confirmado AND deleted_at IS NULL ORDER BY created_at`,
      [companyUuid, uuid],
    );
    const avaliacoes = await db.query(
      `SELECT a.uuid, a.nota, a.comentario, a.comentario_oculto, a.created_at, c.nome AS cliente_nome
         FROM servico_avaliacoes a JOIN servico_pessoas c ON c.uuid = a.cliente_uuid
        WHERE a.prestador_uuid = $1 AND a.company_uuid = $2 AND a.deleted_at IS NULL ORDER BY a.created_at DESC`,
      [uuid, companyUuid],
    );
    return {
      uuid: l.uuid,
      status: l.status,
      motivoStatus: l.motivo_status,
      descricao: l.descricao,
      aprovadoEm: l.aprovado_em,
      createdAt: l.created_at,
      notaMedia: l.nota_media === null ? null : Number(l.nota_media),
      avaliacoesQtd: l.avaliacoes_qtd,
      plano: l.plano_uuid ? { uuid: l.plano_uuid, nome: l.plano_nome } : null,
      pessoa: {
        uuid: l.pessoa_uuid,
        tipo: l.tipo,
        documento: l.documento,
        nome: l.nome,
        nomeFantasia: l.nome_fantasia,
        telefone: l.telefone,
        email: l.email,
        fotoArquivoUuid: l.foto_arquivo_uuid,
      },
      servicos,
      cidades: cidades.map((c: any) => ({ ibge: Number(c.cidade_ibge), nome: c.cidade, uf: c.uf })),
      portfolioUuids: portfolio.map((p: any) => p.uuid),
      avaliacoes: avaliacoes.map((a: any) => ({
        uuid: a.uuid,
        nota: a.nota,
        comentario: a.comentario,
        comentarioOculto: a.comentario_oculto,
        cliente: a.cliente_nome,
        createdAt: a.created_at,
      })),
    };
  }
}
