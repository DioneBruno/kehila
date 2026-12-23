import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ArvoreRepository, ServicoVisivel } from "../arvore/arvore.repository";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MidiaTipo, PedidoStatus } from "../shared/servicos.tipos";
import { gerarAvisos } from "./elegiveis";
import { PedidoEntity } from "./pedido.entity";
import { travarPedido } from "./travarPedido";

export const DIAS_PARA_EXPIRAR = 30;

/** numeric do Postgres chega como texto: devolve números (ou os dois nulos). */
export function coordenadas(l: { latitude: string | number | null; longitude: string | number | null }): { latitude: number | null; longitude: number | null } {
  if (l.latitude === null || l.latitude === undefined || l.longitude === null || l.longitude === undefined) return { latitude: null, longitude: null };
  return { latitude: Number(l.latitude), longitude: Number(l.longitude) };
}

export type EnderecoPedido = {
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  /** Opcional quando o local foi marcado no mapa. */
  bairro: string | null;
  cidade: string;
  uf: string;
  cidadeIbge: string;
  /** Local exato (opcional): os dois juntos ou nenhum. */
  latitude: number | null;
  longitude: number | null;
};

/** Serviço com trajeto: o endereço do pedido é a partida; aqui ficam a chegada e a distância em linha reta. */
export type TrajetoPedido = {
  destino: { latitude: number; longitude: number; cidade: string | null; uf: string | null };
  distanciaKm: number;
};

/** Trajeto como sai nas consultas (null em pedido sem trajeto); `completo` inclui o ponto exato da chegada. */
export function trajetoDaLinha(l: any, completo: boolean) {
  if (l.distancia_km === null || l.distancia_km === undefined) return null;
  const destino = { cidade: l.destino_cidade as string | null, uf: l.destino_uf as string | null };
  return {
    distanciaKm: Number(l.distancia_km),
    destino: completo ? { ...destino, ...coordenadas({ latitude: l.destino_latitude, longitude: l.destino_longitude }) } : destino,
  };
}

export const COLUNAS_TRAJETO = `p.destino_latitude, p.destino_longitude, p.destino_cidade, p.destino_uf, p.distancia_km`;

export type PedidoNovo = {
  companyUuid: string;
  clienteUuid: string;
  servicoUuid: string;
  categoriaUuid: string;
  titulo: string;
  descricao: string | null;
  quando: string | null;
  endereco: EnderecoPedido;
  arquivosUuids: string[];
  trajeto?: TrajetoPedido | null;
};

/** Quem precisa saber que o pedido saiu de `aberto`. */
export type PrestadorAfetado = { companyUuid: string; pessoaUuid: string; pedidoUuid: string; status: PedidoStatus };

export type Contratacao = {
  titulo: string;
  status: PedidoStatus;
  /** Pessoa do prestador contratado. */
  contratadoPessoaUuid: string;
  /** Pessoas de todos os prestadores com conversa (inclui o contratado). */
  prestadoresPessoaUuids: string[];
};

export type Finalizacao = { titulo: string; status: PedidoStatus; clienteUuid: string; prestadorNome: string };

export type ContatoPedido = {
  nome: string;
  /** Celular é opcional (cadastro por e-mail ou Google): nulo deixa só o e-mail como contato. */
  telefone: string | null;
  email: string | null;
  whatsappUrl: string | null;
  endereco?: {
    cep: string | null;
    logradouro: string | null;
    numero: string | null;
    complemento: string | null;
    bairro: string | null;
    cidade: string;
    uf: string;
    latitude: number | null;
    longitude: number | null;
  };
  /** Só para o prestador contratado, em pedido com trajeto. */
  trajeto?: ReturnType<typeof trajetoDaLinha>;
};

export const MSG_CONTRATADO = "Prestador contratado! Agora vocês podem ver o contato um do outro.";
export const MSG_OUTRO_PRESTADOR = "O cliente fechou com outro prestador";
export const MSG_ARQUIVO_INVALIDO = "Arquivo inválido";
export const MSG_PEDIDO_SEM_CONTEUDO = "Conte o que precisa por texto, áudio ou foto";

export class PedidosRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** Serviço visível (ele, o grupo e a categoria ativos) da empresa, com a categoria de origem; ou null. */
  servicoVisivel(companyUuid: string, servicoUuid: string): Promise<ServicoVisivel | null> {
    return new ArvoreRepository(this.hub).servicoVisivel(companyUuid, servicoUuid);
  }

  /** Cria o pedido, associa os arquivos e gera os avisos, tudo numa transação. */
  async criar(novo: PedidoNovo): Promise<string> {
    const uuid = randomUUID();
    await this.hub.database!.transaction(async (m) => {
      const e = novo.endereco;
      const t = novo.trajeto ?? null;
      await m.query(
        `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo, descricao, quando,
                                      cep, logradouro, numero, complemento, bairro, cidade, uf, cidade_ibge, latitude, longitude, status, expira_em,
                                      destino_latitude, destino_longitude, destino_cidade, destino_uf, distancia_km)
         VALUES ($1, $2, $3, $4, $17, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $18, $19, 'aberto', now() + $16 * interval '1 day',
                 $20, $21, $22, $23, $24)`,
        [uuid, novo.companyUuid, novo.clienteUuid, novo.categoriaUuid, novo.titulo, novo.descricao, novo.quando,
         e.cep, e.logradouro, e.numero, e.complemento, e.bairro, e.cidade, e.uf, e.cidadeIbge, DIAS_PARA_EXPIRAR, novo.servicoUuid,
         e.latitude, e.longitude,
         t?.destino.latitude ?? null, t?.destino.longitude ?? null, t?.destino.cidade ?? null, t?.destino.uf ?? null, t?.distanciaKm ?? null],
      );

      let midias: MidiaTipo[] = [];
      if (novo.arquivosUuids.length) {
        // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
        const [associados] = await m.query(
          `UPDATE servico_arquivos SET dono_uuid = $1, updated_at = now()
            WHERE company_uuid = $2 AND uuid = ANY($3::uuid[]) AND dono_tipo = 'pedido' AND dono_uuid IS NULL
              AND confirmado AND enviado_por_pessoa_uuid = $4 AND deleted_at IS NULL
            RETURNING midia`,
          [uuid, novo.companyUuid, novo.arquivosUuids, novo.clienteUuid],
        );
        if (associados.length !== novo.arquivosUuids.length) throw new ApiError(MSG_ARQUIVO_INVALIDO, 400);
        midias = associados.map((l: any) => l.midia);
      }
      // Vídeo sozinho não basta para explicar o pedido; o trajeto basta.
      if (!t && !novo.descricao && !midias.some((midia) => midia === "audio" || midia === "foto")) throw new ApiError(MSG_PEDIDO_SEM_CONTEUDO, 400);

      await gerarAvisos(m, { uuid, companyUuid: novo.companyUuid, servicoUuid: novo.servicoUuid, cidadeIbge: e.cidadeIbge, clienteUuid: novo.clienteUuid });
    });
    return uuid;
  }

  async meus(companyUuid: string, clienteUuid: string) {
    const linhas = await this.hub.database!.query(
      `SELECT p.uuid, p.titulo, p.status, p.quando, p.bairro, p.cidade, p.uf, p.created_at, p.expira_em, c.nome AS categoria_nome, p.servico_uuid, s.nome AS servico_nome,
              ${COLUNAS_TRAJETO},
              (SELECT count(*) FROM servico_conversas cv
                WHERE cv.pedido_uuid = p.uuid AND cv.company_uuid = p.company_uuid AND cv.deleted_at IS NULL)::int AS conversas_qtd,
              (SELECT count(*) FROM servico_mensagens m
                 JOIN servico_conversas cv ON cv.uuid = m.conversa_uuid
                 JOIN servico_prestadores pr ON pr.uuid = cv.prestador_uuid
                WHERE cv.pedido_uuid = p.uuid AND cv.company_uuid = p.company_uuid AND cv.deleted_at IS NULL
                  AND m.deleted_at IS NULL AND m.sistema = false AND m.lida_em IS NULL AND m.autor_pessoa_uuid = pr.pessoa_uuid)::int AS nao_lidas
         FROM servico_pedidos p
         JOIN servico_categorias c ON c.uuid = p.categoria_uuid
         JOIN servico_servicos s ON s.uuid = p.servico_uuid
        WHERE p.company_uuid = $1 AND p.cliente_uuid = $2 AND p.deleted_at IS NULL
        ORDER BY p.created_at DESC`,
      [companyUuid, clienteUuid],
    );
    return linhas.map((l: any) => ({
      uuid: l.uuid,
      titulo: l.titulo,
      status: l.status as PedidoStatus,
      quando: l.quando,
      categoriaNome: l.categoria_nome,
      servicoUuid: l.servico_uuid,
      servicoNome: l.servico_nome,
      bairro: l.bairro,
      cidade: l.cidade,
      uf: l.uf,
      criadoEm: l.created_at,
      expiraEm: l.expira_em,
      conversasQtd: l.conversas_qtd,
      naoLidas: l.nao_lidas,
      trajeto: trajetoDaLinha(l, false),
    }));
  }

  /** Pedido com tudo, só para o cliente dono. */
  async detalhe(companyUuid: string, clienteUuid: string, uuid: string) {
    const [p] = await this.hub.database!.query(
      `SELECT p.*, c.nome AS categoria_nome, s.nome AS servico_nome
         FROM servico_pedidos p JOIN servico_categorias c ON c.uuid = p.categoria_uuid JOIN servico_servicos s ON s.uuid = p.servico_uuid
        WHERE p.uuid = $1 AND p.company_uuid = $2 AND p.cliente_uuid = $3 AND p.deleted_at IS NULL`,
      [uuid, companyUuid, clienteUuid],
    );
    if (!p) return null;
    const arquivos = await this.hub.database!.query(
      `SELECT uuid, midia, duracao_segundos FROM servico_arquivos
        WHERE company_uuid = $1 AND dono_tipo = 'pedido' AND dono_uuid = $2 AND confirmado AND deleted_at IS NULL ORDER BY created_at`,
      [companyUuid, uuid],
    );
    const interessados = await this.hub.database!.query(
      `SELECT pr.uuid AS prestador_uuid, pe.nome, pr.descricao, pr.nota_media, pr.avaliacoes_qtd, cv.uuid AS conversa_uuid, cv.status AS conversa_status,
              ar.path AS foto_path
         FROM servico_conversas cv
         JOIN servico_prestadores pr ON pr.uuid = cv.prestador_uuid
         JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid
         LEFT JOIN servico_arquivos ar ON ar.uuid = pe.foto_arquivo_uuid AND ar.deleted_at IS NULL AND ar.confirmado
        WHERE cv.pedido_uuid = $1 AND cv.company_uuid = $2 AND cv.deleted_at IS NULL
        ORDER BY cv.created_at`,
      [uuid, companyUuid],
    );
    const prestadores = interessados.map((i: any) => i.prestador_uuid);
    // Uma consulta por tipo de dado para todos os interessados (sem N+1).
    const portfolio = prestadores.length
      ? await this.hub.database!.query(
          `SELECT dono_uuid, uuid FROM servico_arquivos
            WHERE company_uuid = $1 AND dono_tipo = 'portfolio' AND dono_uuid = ANY($2::uuid[]) AND confirmado AND deleted_at IS NULL
            ORDER BY created_at, uuid`,
          [companyUuid, prestadores],
        )
      : [];
    const comentarios = prestadores.length
      ? await this.hub.database!.query(
          `SELECT prestador_uuid, nota, comentario, criada_em FROM (
             SELECT prestador_uuid, nota, comentario, created_at AS criada_em,
                    row_number() OVER (PARTITION BY prestador_uuid ORDER BY created_at DESC, uuid DESC) AS posicao
               FROM servico_avaliacoes
              WHERE company_uuid = $1 AND prestador_uuid = ANY($2::uuid[]) AND deleted_at IS NULL
                AND comentario_oculto = false AND comentario IS NOT NULL AND btrim(comentario) <> ''
           ) t WHERE posicao <= 3 ORDER BY prestador_uuid, criada_em DESC`,
          [companyUuid, prestadores],
        )
      : [];
    return {
      pedido: {
        uuid: p.uuid,
        titulo: p.titulo,
        descricao: p.descricao,
        quando: p.quando,
        status: p.status as PedidoStatus,
        categoriaUuid: p.categoria_uuid,
        categoriaNome: p.categoria_nome,
        servicoUuid: p.servico_uuid,
        servicoNome: p.servico_nome,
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
        prestadorContratadoUuid: p.prestador_contratado_uuid,
        criadoEm: p.created_at,
        contratadoEm: p.contratado_em,
        finalizadoEm: p.finalizado_em,
        canceladoEm: p.cancelado_em,
        expiraEm: p.expira_em,
      },
      arquivos: arquivos.map((a: any) => ({ uuid: a.uuid, midia: a.midia as MidiaTipo, duracaoSegundos: a.duracao_segundos })),
      interessados: interessados.map((i: any) => ({
        prestadorUuid: i.prestador_uuid,
        nome: i.nome,
        descricao: i.descricao as string | null,
        fotoPath: i.foto_path as string | null,
        notaMedia: i.nota_media === null ? null : Number(i.nota_media),
        avaliacoesQtd: i.avaliacoes_qtd,
        conversaUuid: i.conversa_uuid,
        portfolioUuids: portfolio.filter((a: any) => a.dono_uuid === i.prestador_uuid).map((a: any) => a.uuid as string),
        comentarios: comentarios
          .filter((c: any) => c.prestador_uuid === i.prestador_uuid)
          .map((c: any) => ({ nota: Number(c.nota), comentario: c.comentario as string, criadaEm: c.criada_em as Date })),
      })),
    };
  }

  /**
   * Regra central: o pedido só existe para o prestador com aviso liberado (`liberar_em <= now()`), prestador `aprovado`
   * e pedido `aberto`. Vale para a lista e para o detalhe.
   */
  static readonly DISPONIVEL = `
      FROM servico_pedidos p
      JOIN servico_avisos a ON a.pedido_uuid = p.uuid AND a.company_uuid = p.company_uuid AND a.deleted_at IS NULL AND a.liberar_em <= now()
      JOIN servico_prestadores pr ON pr.uuid = a.prestador_uuid AND pr.company_uuid = p.company_uuid AND pr.deleted_at IS NULL AND pr.status = 'aprovado'
      JOIN servico_categorias c ON c.uuid = p.categoria_uuid
      JOIN servico_servicos s ON s.uuid = p.servico_uuid
     WHERE p.company_uuid = $1 AND pr.pessoa_uuid = $2 AND p.cliente_uuid <> pr.pessoa_uuid
       AND p.status = 'aberto' AND p.deleted_at IS NULL`;

  private static readonly JA_CONVERSANDO = `EXISTS (SELECT 1 FROM servico_conversas cv
                WHERE cv.pedido_uuid = p.uuid AND cv.prestador_uuid = pr.uuid AND cv.company_uuid = p.company_uuid AND cv.deleted_at IS NULL) AS ja_conversando`;

  private async arquivosDosPedidos(companyUuid: string, pedidos: string[]) {
    if (!pedidos.length) return [];
    return this.hub.database!.query(
      `SELECT uuid, dono_uuid, midia FROM servico_arquivos
        WHERE company_uuid = $1 AND dono_tipo = 'pedido' AND dono_uuid = ANY($2::uuid[]) AND confirmado AND deleted_at IS NULL ORDER BY created_at`,
      [companyUuid, pedidos],
    );
  }

  /** Pedidos abertos liberados para o prestador, do mais recente ao mais antigo. */
  async disponiveis(companyUuid: string, pessoaUuid: string) {
    const linhas = await this.hub.database!.query(
      `SELECT p.uuid, p.titulo, p.quando, p.bairro, p.cidade, p.created_at, c.nome AS categoria_nome, s.nome AS servico_nome,
              ${COLUNAS_TRAJETO}, ${PedidosRepository.JA_CONVERSANDO}
       ${PedidosRepository.DISPONIVEL}
       ORDER BY p.created_at DESC`,
      [companyUuid, pessoaUuid],
    );
    const arquivos = await this.arquivosDosPedidos(companyUuid, linhas.map((l: any) => l.uuid));
    return linhas.map((l: any) => {
      const meus = arquivos.filter((a: any) => a.dono_uuid === l.uuid);
      const qtd = (midia: MidiaTipo) => meus.filter((a: any) => a.midia === midia).length;
      return {
        uuid: l.uuid,
        titulo: l.titulo,
        categoria: l.categoria_nome,
        servico: l.servico_nome,
        bairro: l.bairro,
        cidade: l.cidade,
        quando: l.quando,
        criadoEm: l.created_at,
        midias: { fotos: qtd("foto"), videos: qtd("video"), audios: qtd("audio") },
        jaConversando: l.ja_conversando as boolean,
        trajeto: trajetoDaLinha(l, false),
      };
    });
  }

  /** Detalhe do pedido liberado para o prestador (endereço só até a cidade), ou null. */
  async detalheDisponivel(companyUuid: string, pessoaUuid: string, uuid: string) {
    const [p] = await this.hub.database!.query(
      `SELECT p.uuid, p.titulo, p.descricao, p.quando, p.bairro, p.cidade, p.uf, p.created_at, c.nome AS categoria_nome, s.nome AS servico_nome,
              ${COLUNAS_TRAJETO}, ${PedidosRepository.JA_CONVERSANDO}
       ${PedidosRepository.DISPONIVEL} AND p.uuid = $3`,
      [companyUuid, pessoaUuid, uuid],
    );
    if (!p) return null;
    const arquivos = await this.arquivosDosPedidos(companyUuid, [uuid]);
    return {
      uuid: p.uuid,
      titulo: p.titulo,
      descricao: p.descricao,
      categoria: p.categoria_nome,
      servico: p.servico_nome,
      quando: p.quando,
      bairro: p.bairro,
      cidade: p.cidade,
      uf: p.uf,
      criadoEm: p.created_at,
      arquivos: arquivos.map((a: any) => ({ uuid: a.uuid, midia: a.midia as MidiaTipo })),
      jaConversando: p.ja_conversando as boolean,
      // Antes de contratar: só a distância e a cidade de chegada, sem o ponto exato.
      trajeto: trajetoDaLinha(p, false),
    };
  }

  /** Pedidos em que o prestador é o contratado, com endereço completo e telefone do cliente. */
  async trabalhos(companyUuid: string, pessoaUuid: string) {
    const linhas = await this.hub.database!.query(
      `SELECT p.uuid, p.titulo, p.descricao, p.status, p.quando, p.cep, p.logradouro, p.numero, p.complemento, p.bairro, p.cidade, p.uf,
              p.latitude, p.longitude, ${COLUNAS_TRAJETO}, p.created_at, p.contratado_em, p.finalizado_em, c.nome AS categoria_nome, s.nome AS servico_nome, cl.nome AS cliente_nome, cl.telefone AS cliente_telefone, cl.email AS cliente_email
         FROM servico_pedidos p
         JOIN servico_prestadores pr ON pr.uuid = p.prestador_contratado_uuid AND pr.company_uuid = p.company_uuid AND pr.deleted_at IS NULL
         JOIN servico_categorias c ON c.uuid = p.categoria_uuid
         JOIN servico_servicos s ON s.uuid = p.servico_uuid
         JOIN servico_pessoas cl ON cl.uuid = p.cliente_uuid
        WHERE p.company_uuid = $1 AND pr.pessoa_uuid = $2 AND p.deleted_at IS NULL
          AND p.status IN ('contratado', 'finalizado', 'avaliado', 'nao_realizado')
        ORDER BY p.contratado_em DESC`,
      [companyUuid, pessoaUuid],
    );
    return linhas.map((l: any) => ({
      uuid: l.uuid,
      titulo: l.titulo,
      descricao: l.descricao,
      status: l.status as PedidoStatus,
      categoria: l.categoria_nome,
      servico: l.servico_nome,
      quando: l.quando,
      endereco: { cep: l.cep, logradouro: l.logradouro, numero: l.numero, complemento: l.complemento, bairro: l.bairro, cidade: l.cidade, uf: l.uf, ...coordenadas(l) },
      trajeto: trajetoDaLinha(l, true),
      cliente: { nome: l.cliente_nome, telefone: l.cliente_telefone, email: l.cliente_email },
      criadoEm: l.created_at,
      contratadoEm: l.contratado_em,
      finalizadoEm: l.finalizado_em,
    }));
  }

  /** Cancelamento pelo cliente dono (só `aberto`). */
  async cancelar(companyUuid: string, clienteUuid: string, uuid: string, agora: Date): Promise<PrestadorAfetado[]> {
    return this.hub.database!.transaction(async (m) =>
      this.encerrar(m, companyUuid, uuid, clienteUuid, "cancelar", "O cliente cancelou o pedido", agora),
    );
  }

  /**
   * Expira, um a um, os pedidos abertos vencidos de todas as empresas (ou só de `empresas`, nos testes).
   * Falha num pedido não interrompe os outros: 409 (alguém cancelou/contratou entre a consulta e o lock) é ignorado;
   * qualquer outro erro é logado. Devolve os afetados dos que expiraram.
   */
  async expirarVencidos(agora: Date, empresas?: string[]): Promise<PrestadorAfetado[]> {
    const vencidos = await this.hub.database!.query(
      `SELECT uuid, company_uuid FROM servico_pedidos
        WHERE status = 'aberto' AND expira_em < now() AND deleted_at IS NULL AND ($1::uuid[] IS NULL OR company_uuid = ANY($1::uuid[]))`,
      [empresas ?? null],
    );
    const afetados: PrestadorAfetado[] = [];
    for (const v of vencidos) {
      try {
        afetados.push(
          ...(await this.hub.database!.transaction(async (m) => this.encerrar(m, v.company_uuid, v.uuid, null, "expirar", "O pedido expirou", agora))),
        );
      } catch (e: any) {
        if (e?.statusCode === 409) continue;
        console.error(`[servicos] falha ao expirar o pedido ${v.uuid}`, e?.message ?? e);
      }
    }
    return afetados;
  }

  /**
   * Cliente dono escolhe, entre quem já conversou, o prestador (ainda `aprovado`). As outras conversas viram somente leitura.
   * Tudo com o pedido travado: duas contratações simultâneas → só uma passa.
   */
  async contratar(companyUuid: string, clienteUuid: string, uuid: string, prestadorUuid: string, agora: Date): Promise<Contratacao> {
    return this.hub.database!.transaction(async (m) => {
      const pedido = await travarPedido(m, companyUuid, uuid, { cliente: clienteUuid });
      const novoStatus = pedido.entidade.transicionar("contratar", agora);
      const conversas = await m.query(
        `SELECT cv.uuid, cv.prestador_uuid, pr.pessoa_uuid, pr.status AS prestador_status
           FROM servico_conversas cv JOIN servico_prestadores pr ON pr.uuid = cv.prestador_uuid AND pr.company_uuid = cv.company_uuid
          WHERE cv.pedido_uuid = $1 AND cv.company_uuid = $2 AND cv.deleted_at IS NULL`,
        [uuid, companyUuid],
      );
      const escolhida = conversas.find((c: any) => c.prestador_uuid === prestadorUuid);
      if (!escolhida) throw new ApiError("Converse com o prestador antes de contratar", 400);
      if (escolhida.prestador_status !== "aprovado") throw new ApiError("Prestador indisponível", 409);

      await m.query(
        `UPDATE servico_pedidos SET status = $3, prestador_contratado_uuid = $4, contratado_em = now(), updated_at = now()
          WHERE uuid = $1 AND company_uuid = $2`,
        [uuid, companyUuid, novoStatus, prestadorUuid],
      );
      await m.query(
        `UPDATE servico_conversas SET status = 'somente_leitura', ultima_mensagem_em = now(), updated_at = now()
          WHERE pedido_uuid = $1 AND company_uuid = $2 AND uuid <> $3 AND deleted_at IS NULL`,
        [uuid, companyUuid, escolhida.uuid],
      );
      for (const c of conversas) {
        const texto = c.uuid === escolhida.uuid ? MSG_CONTRATADO : MSG_OUTRO_PRESTADOR;
        await m.query(
          `INSERT INTO servico_mensagens (uuid, company_uuid, conversa_uuid, autor_pessoa_uuid, texto, sistema) VALUES ($1, $2, $3, $4, $5, true)`,
          [randomUUID(), companyUuid, c.uuid, clienteUuid, texto],
        );
      }
      await m.query(`UPDATE servico_conversas SET ultima_mensagem_em = now() WHERE uuid = $1 AND company_uuid = $2`, [escolhida.uuid, companyUuid]);
      return {
        titulo: pedido.titulo,
        status: novoStatus,
        contratadoPessoaUuid: escolhida.pessoa_uuid,
        prestadoresPessoaUuids: conversas.map((c: any) => c.pessoa_uuid),
      };
    });
  }

  /** Só o prestador contratado, só `contratado`. */
  async finalizar(companyUuid: string, pessoaUuid: string, uuid: string, agora: Date): Promise<Finalizacao> {
    return this.hub.database!.transaction(async (m) => {
      const pedido = await travarPedido(m, companyUuid, uuid, { prestadorPessoa: pessoaUuid });
      const novoStatus = pedido.entidade.transicionar("finalizar", agora);
      await m.query(`UPDATE servico_pedidos SET status = $3, finalizado_em = now(), updated_at = now() WHERE uuid = $1 AND company_uuid = $2`, [uuid, companyUuid, novoStatus]);
      const [pessoa] = await m.query(`SELECT nome FROM servico_pessoas WHERE uuid = $1 AND company_uuid = $2`, [pessoaUuid, companyUuid]);
      return { titulo: pedido.titulo, status: novoStatus, clienteUuid: pedido.clienteUuid, prestadorNome: pessoa.nome };
    });
  }

  /**
   * Telefone liberado depois da contratação: o cliente dono vê o prestador contratado; o prestador contratado vê o cliente
   * e o endereço completo. Qualquer outro caso (inclusive antes de contratar) → null.
   */
  async contato(companyUuid: string, pessoaUuid: string, uuid: string): Promise<ContatoPedido | null> {
    const [p] = await this.hub.database!.query(
      `SELECT p.cliente_uuid, p.cep, p.logradouro, p.numero, p.complemento, p.bairro, p.cidade, p.uf, p.latitude, p.longitude, ${COLUNAS_TRAJETO},
              pr.pessoa_uuid AS prestador_pessoa_uuid,
              cl.nome AS cliente_nome, cl.telefone AS cliente_telefone, cl.email AS cliente_email,
              pp.nome AS prestador_nome, pp.telefone AS prestador_telefone, pp.email AS prestador_email
         FROM servico_pedidos p
         JOIN servico_prestadores pr ON pr.uuid = p.prestador_contratado_uuid AND pr.company_uuid = p.company_uuid
         JOIN servico_pessoas cl ON cl.uuid = p.cliente_uuid
         JOIN servico_pessoas pp ON pp.uuid = pr.pessoa_uuid
        WHERE p.uuid = $1 AND p.company_uuid = $2 AND p.deleted_at IS NULL
          AND p.status IN ('contratado', 'finalizado', 'avaliado', 'nao_realizado')`,
      [uuid, companyUuid],
    );
    if (!p) return null;
    const whatsapp = (telefone: string | null) => (telefone ? `https://wa.me/55${telefone}` : null);
    if (p.cliente_uuid === pessoaUuid) {
      return { nome: p.prestador_nome, telefone: p.prestador_telefone, email: p.prestador_email, whatsappUrl: whatsapp(p.prestador_telefone) };
    }
    if (p.prestador_pessoa_uuid === pessoaUuid) {
      return {
        nome: p.cliente_nome,
        telefone: p.cliente_telefone,
        email: p.cliente_email,
        whatsappUrl: whatsapp(p.cliente_telefone),
        endereco: { cep: p.cep, logradouro: p.logradouro, numero: p.numero, complemento: p.complemento, bairro: p.bairro, cidade: p.cidade, uf: p.uf, ...coordenadas(p) },
        trajeto: trajetoDaLinha(p, true),
      };
    }
    return null;
  }

  /** Cancelar/expirar: pedido sai de `aberto`; conversas viram somente leitura com mensagem de sistema do cliente. */
  private async encerrar(m: any, companyUuid: string, uuid: string, clienteUuid: string | null, acao: "cancelar" | "expirar", mensagem: string, agora: Date) {
    const [p] = await m.query(
      `SELECT status, contratado_em, cliente_uuid, expira_em < now() AS vencido FROM servico_pedidos
        WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL AND ($3::uuid IS NULL OR cliente_uuid = $3) FOR UPDATE`,
      [uuid, companyUuid, clienteUuid],
    );
    if (!p) throw new ApiError("Pedido não encontrado", 404);
    const novoStatus = new PedidoEntity(p.status, p.contratado_em).transicionar(acao, agora);
    // expirar: o pedido só vence se ainda estiver vencido com o lock em mãos.
    if (acao === "expirar" && !p.vencido) throw new ApiError("Pedido ainda não expirou", 409);
    await m.query(
      `UPDATE servico_pedidos SET status = $3, cancelado_em = CASE WHEN $4 THEN now() ELSE cancelado_em END, updated_at = now()
        WHERE uuid = $1 AND company_uuid = $2`,
      [uuid, companyUuid, novoStatus, acao === "cancelar"],
    );
    const [conversas] = await m.query(
      `UPDATE servico_conversas SET status = 'somente_leitura', ultima_mensagem_em = now(), updated_at = now()
        WHERE pedido_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL
        RETURNING uuid, prestador_uuid`,
      [uuid, companyUuid],
    );
    for (const c of conversas) {
      await m.query(
        `INSERT INTO servico_mensagens (uuid, company_uuid, conversa_uuid, autor_pessoa_uuid, texto, sistema) VALUES ($1, $2, $3, $4, $5, true)`,
        [randomUUID(), companyUuid, c.uuid, p.cliente_uuid, mensagem],
      );
    }
    if (!conversas.length) return [];
    const pessoas = await m.query(
      `SELECT pessoa_uuid FROM servico_prestadores WHERE company_uuid = $1 AND uuid = ANY($2::uuid[])`,
      [companyUuid, conversas.map((c: any) => c.prestador_uuid)],
    );
    return pessoas.map((l: any): PrestadorAfetado => ({ companyUuid, pessoaUuid: l.pessoa_uuid, pedidoUuid: uuid, status: novoStatus }));
  }
}
