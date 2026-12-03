import { ApiDate } from "../shared/apiDate";
import { ApiError } from "../shared/apiError";
import { ApiString } from "../shared/apiString";
import { ConnectionHub } from "../shared/connections/connectionHub";

export type ListarPedidosDoEventoFiltro = {
  companyUuid: string;
  eventoUuid: string;
  status?: string;
  usuarioNome?: string;
  usuarioCpf?: string;
  pessoaNome?: string;
  pessoaEmail?: string;
  pessoaDocumento?: string;
  pagina: number;
  porPagina: number;
};

export class PortalEventosQuery {
  constructor(readonly connectionHub: ConnectionHub) {}

  async buscarEvento(companyUuid: string, eventoUuid: string) {
    const [eventoModel] = await this.connectionHub.database!.query(
      `SELECT 
      eventos.company_uuid "companyUuid",
      eventos.uuid,
      eventos.banner_url "bannerUrl",
      eventos.titulo,
      eventos.descricao,
      eventos.data_fim "dataFim",
      eventos.data_inicio "dataInicio",
      eventos.local_endereco "localEndereco",
      eventos.local_lat "localLat",
      eventos.local_lng "localLng",
      eventos.local_nome "localNome",
      eventos.online,
      eventos.suporte_telefone "suporteTelefone",
      eventos.suporte_email "suporteEmail",
      eventos.data_limite_pagamento "dataLimitePagamento"
    FROM eventos
    WHERE deleted_at IS NULL
      AND uuid = $1`,
      [eventoUuid],
    );
    if (!eventoModel) throw new ApiError("Evento não encontrado");

    const lotesModel = await this.connectionHub.database!.query(
      `SELECT
        uuid,
        ativo,
        data_fim "dataFim",
        data_inicio "dataInicio",
        nome
      FROM evento_lotes
      WHERE deleted_at IS NULL
        AND evento_uuid = $1
      ORDER BY ordem ASC`,
      [eventoUuid],
    );

    const tiposIngressoModel = await this.connectionHub.database!.query(
      `SELECT
        tipos_ingresso.uuid,
        tipos_ingresso.nome,
        tipos_ingresso.descricao,
        tipos_ingresso.evento_uuid "eventoUuid",
        tipos_ingresso.lote_uuid "loteUuid",
        tipos_ingresso.gerar_quantidade_ingressos "gerarQuantidadeIngressos",
        tipos_ingresso.visivel,
        tipos_ingresso.preco,
        tipos_ingresso.quantidade,
        CASE
          WHEN tipos_ingresso.quantidade = 0 THEN NULL
          ELSE GREATEST(
            tipos_ingresso.quantidade - (
              SELECT COUNT(*)::int
              FROM evento_ingressos ingressos
              WHERE ingressos.deleted_at IS NULL
                AND ingressos.tipo_ingresso_uuid = tipos_ingresso.uuid
            ),
            0
          )
        END "disponivel"
      FROM evento_lote_tipos_ingresso tipos_ingresso
      WHERE tipos_ingresso.visivel = true
        AND tipos_ingresso.deleted_at IS NULL
        AND tipos_ingresso.evento_uuid = $1
      ORDER BY tipos_ingresso.ordem ASC`,
      [eventoUuid],
    );

    eventoModel.lotes = lotesModel;

    for (const lote of lotesModel) {
      lote.tiposIngresso = tiposIngressoModel.filter((tipoIngresso) => tipoIngresso.loteUuid === lote.uuid);
    }

    // eventoModel.tiposIngresso = tiposIngressoModel;

    return {
      ...eventoModel,
      dataLimitePagamento: ApiDate.format(eventoModel.dataLimitePagamento, "YYYY-MM-DD"),
      dataFim: ApiDate.format(eventoModel.dataFim, "YYYY-MM-DD HH:mm"),
      dataInicio: ApiDate.format(eventoModel.dataInicio, "YYYY-MM-DD HH:mm"),
    };
  }

  async listarPedidosDoUsuario(input: { companyUuid: string; eventoUuid: string; userUuid: string }): Promise<any[]> {
    const pedidosModel = await this.connectionHub.database!.query(
      `SELECT
        pedidos.created_at as "createdAt",
        pedidos.uuid,
        pedidos.status,
        pedidos.valor_liquido "valorLiquido",
        pedidos.pago_em "pagoEm",
        (
          SELECT COUNT(*)::int
          FROM evento_ingressos ingressos
          WHERE ingressos.deleted_at IS NULL
            AND ingressos.pedido_uuid = pedidos.uuid
        ) AS "quantidadeIngressos"
      FROM evento_pedidos pedidos
      WHERE pedidos.deleted_at IS NULL
        AND pedidos.status NOT IN ('cancelado')
        AND pedidos.evento_uuid = $1
        AND pedidos.user_uuid = $2
      ORDER BY pedidos.created_at DESC
      `,
      [input.eventoUuid, input.userUuid],
    );

    return pedidosModel.map((pedido) => ({
      ...pedido,
      createdAt: ApiDate.format(pedido.createdAt, "YYYY-MM-DD HH:mm"),
      pagoEm: ApiDate.format(pedido.pagoEm, "YYYY-MM-DD HH:mm"),
    }));
  }

  /**
   * Painel do organizador: todos os pedidos do evento (inclusive cancelados) com suas inscrições.
   * Os filtros de ingresso escolhem o pedido; as inscrições dele vêm sempre completas.
   */
  async listarPedidosDoEvento(filtro: ListarPedidosDoEventoFiltro): Promise<{ dados: any[]; total: number }> {
    const valores: unknown[] = [filtro.companyUuid, filtro.eventoUuid];
    const contem = (coluna: string, texto?: string) => {
      const busca = texto?.trim();
      if (!busca) return "";
      valores.push(`%${busca.replace(/[\\%_]/g, "\\$&")}%`);
      return ` AND ${coluna} ILIKE $${valores.length}`;
    };
    // Documento é comparado sem pontuação, dos dois lados.
    const contemDocumento = (coluna: string, texto?: string) =>
      contem(`regexp_replace(${coluna}, '[^[:alnum:]]', '', 'g')`, texto?.replace(/[^a-z0-9]/gi, ""));

    let where = `pedidos.deleted_at IS NULL AND pedidos.company_uuid = $1 AND pedidos.evento_uuid = $2`;
    if (filtro.status) {
      valores.push(filtro.status);
      where += ` AND pedidos.status = $${valores.length}`;
    }
    where += contem("usuarios.name", filtro.usuarioNome);
    where += contemDocumento("usuarios.cpf", filtro.usuarioCpf);

    const whereIngresso =
      contem("ingressos.pessoa_nome", filtro.pessoaNome) +
      contem("ingressos.pessoa_email", filtro.pessoaEmail) +
      contemDocumento("ingressos.pessoa_documento", filtro.pessoaDocumento);
    if (whereIngresso) {
      where += ` AND EXISTS (
        SELECT 1
        FROM evento_ingressos ingressos
        WHERE ingressos.deleted_at IS NULL
          AND ingressos.pedido_uuid = pedidos.uuid
          ${whereIngresso}
      )`;
    }

    const from = `FROM evento_pedidos pedidos LEFT JOIN auth_users usuarios ON usuarios.uuid = pedidos.user_uuid`;
    const [{ total }] = await this.connectionHub.database!.query(`SELECT COUNT(*)::int "total" ${from} WHERE ${where}`, valores);

    const porPagina = Math.min(100, Math.max(1, filtro.porPagina));
    const offset = (Math.max(1, filtro.pagina) - 1) * porPagina;
    const pedidosModel = await this.connectionHub.database!.query(
      `SELECT
        pedidos.uuid,
        pedidos.created_at "createdAt",
        pedidos.status,
        pedidos.valor_bruto "valorBruto",
        pedidos.valor_desconto "valorDesconto",
        pedidos.valor_liquido "valorLiquido",
        pedidos.pago_em "pagoEm",
        usuarios.name "usuarioNome",
        usuarios.cpf "usuarioCpf",
        usuarios.email "usuarioEmail",
        usuarios.phone "usuarioTelefone",
        (
          SELECT COALESCE(SUM(pagamentos.valor_pago), 0)::float8
          FROM financeiro_cobrancas cobrancas
            INNER JOIN financeiro_pagamentos pagamentos
              ON pagamentos.cobanca_uuid = cobrancas.uuid
          WHERE cobrancas.deleted_at IS NULL
            AND pagamentos.deleted_at IS NULL
            AND pagamentos.status IN ('pago', 'CONFIRMED')
            AND (
              (cobrancas.origem_tipo = 'eventoPedido' AND cobrancas.origem_uuid = pedidos.uuid)
              OR (
                cobrancas.origem_tipo = 'eventoIngresso'
                AND cobrancas.origem_uuid IN (
                  SELECT ingressos.uuid
                  FROM evento_ingressos ingressos
                  WHERE ingressos.deleted_at IS NULL
                    AND ingressos.pedido_uuid = pedidos.uuid
                )
              )
            )
        ) "valorPago"
      ${from}
      WHERE ${where}
      ORDER BY pedidos.created_at DESC, pedidos.uuid ASC
      LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, porPagina, offset],
    );

    const ingressosModel = await this.connectionHub.database!.query(
      `SELECT
        ingressos.uuid,
        ingressos.pedido_uuid "pedidoUuid",
        ingressos.codigo,
        ingressos.pessoa_nome "pessoaNome",
        ingressos.pessoa_email "pessoaEmail",
        ingressos.pessoa_telefone "pessoaTelefone",
        ingressos.pessoa_documento "pessoaDocumento",
        ingressos.pessoa_uf "pessoaUf",
        ingressos.pessoa_cidade "pessoaCidade",
        tipos_ingresso.nome "tipoIngressoNome"
      FROM evento_ingressos ingressos
        LEFT JOIN evento_lote_tipos_ingresso tipos_ingresso
          ON tipos_ingresso.uuid = ingressos.tipo_ingresso_uuid
      WHERE ingressos.deleted_at IS NULL
        AND ingressos.pedido_uuid = ANY($1)
      ORDER BY ingressos.index`,
      [pedidosModel.map((pedido) => pedido.uuid)],
    );

    return {
      dados: pedidosModel.map((pedido) => ({
        ...pedido,
        createdAt: ApiDate.format(pedido.createdAt, "YYYY-MM-DD HH:mm"),
        pagoEm: ApiDate.format(pedido.pagoEm, "YYYY-MM-DD HH:mm"),
        ingressos: ingressosModel.filter((ingresso) => ingresso.pedidoUuid === pedido.uuid),
      })),
      total,
    };
  }

  /** Painel do organizador: detalhe do pedido com o usuário e os dados completos do pagador (sem máscara). */
  async buscarPedidoDoEvento(input: { companyUuid: string; eventoUuid: string; pedidoUuid: string }) {
    const [cabecalho] = await this.connectionHub.database!.query(
      `SELECT
        eventos.titulo "eventoTitulo",
        usuarios.name "usuarioNome",
        usuarios.cpf "usuarioCpf",
        usuarios.email "usuarioEmail",
        usuarios.phone "usuarioTelefone"
      FROM evento_pedidos pedidos
        INNER JOIN eventos
          ON eventos.uuid = pedidos.evento_uuid
        LEFT JOIN auth_users usuarios
          ON usuarios.uuid = pedidos.user_uuid
      WHERE pedidos.deleted_at IS NULL
        AND pedidos.uuid = $1
        AND pedidos.evento_uuid = $2
        AND pedidos.company_uuid = $3`,
      [input.pedidoUuid, input.eventoUuid, input.companyUuid],
    );
    if (!cabecalho) throw new ApiError("Pedido não encontrado", 404);

    const pedido = await this.buscarPedido(input.pedidoUuid, { companyUuid: input.companyUuid, userUuid: null as any, admin: true });
    const cobrancasUuid = pedido.cobrancas.map((cobranca) => cobranca.uuid);
    const pagadores = await this.connectionHub.database!.query(
      `SELECT
        uuid,
        pagador_documento "pagadorDocumento",
        pagador_email "pagadorEmail",
        pagador_telefone "pagadorTelefone"
      FROM financeiro_cobrancas
      WHERE company_uuid = $1
        AND uuid = ANY($2)`,
      [input.companyUuid, cobrancasUuid],
    );
    const descricoes = await this.connectionHub.database!.query(
      `SELECT uuid, pago_manual_descricao "pagoManualDescricao"
      FROM financeiro_pagamentos
      WHERE company_uuid = $1
        AND cobanca_uuid = ANY($2)`,
      [input.companyUuid, cobrancasUuid],
    );

    return {
      ...pedido,
      ...cabecalho,
      cobrancas: pedido.cobrancas.map((cobranca) => ({
        ...cobranca,
        ...pagadores.find((pagador) => pagador.uuid === cobranca.uuid),
        pagamentos: cobranca.pagamentos.map((pagamento) => ({
          ...pagamento,
          ...descricoes.find((descricao) => descricao.uuid === pagamento.uuid),
        })),
      })),
    };
  }

  /** Retorna o pedido somente se for da empresa e do usuário (ou se o usuário for administrador). */
  async buscarPedido(pedidoUuid: string, acesso: { companyUuid: string; userUuid: string; admin: boolean }) {
    const [pedidoModel] = await this.connectionHub.database!.query(
      `SELECT 
        pedidos.created_at as "createdAt",
        pedidos.uuid,
        pedidos.status,
        pedidos.valor_liquido "valorLiquido",
        pedidos.pago_em "pagoEm",
        eventos.data_limite_pagamento "dataLimitePagamento"
      FROM evento_pedidos pedidos
        INNER JOIN eventos
          ON pedidos.evento_uuid = eventos.uuid
      WHERE pedidos.deleted_at IS NULL
        AND pedidos.uuid = $1
        AND pedidos.company_uuid = $2
        AND ($3::boolean OR pedidos.user_uuid = $4)
      `,
      [pedidoUuid, acesso.companyUuid, acesso.admin, acesso.userUuid],
    );
    if (!pedidoModel) return null;

    pedidoModel.createdAt = ApiDate.format(pedidoModel.createdAt, "YYYY-MM-DD HH:mm");
    pedidoModel.pagoEm = ApiDate.format(pedidoModel.pagoEm, "YYYY-MM-DD HH:mm");
    pedidoModel.dataLimitePagamento = ApiDate.format(pedidoModel.dataLimitePagamento, "YYYY-MM-DD");

    const ingressosModel = await this.connectionHub.database!.query(
      `
      SELECT 
        ingressos.uuid,
        ingressos.codigo,
        ingressos.pessoa_nome "pessoaNome",
        ingressos.pessoa_email "pessoaEmail",
        ingressos.pessoa_telefone "pessoaTelefone",
        ingressos.pessoa_documento "pessoaDocumento",
        ingressos.pessoa_pais "pessoaPais",
        ingressos.pessoa_uf "pessoaUf",
        ingressos.pessoa_cidade "pessoaCidade",
        ingressos.form_data "formData",
        ingressos.form_data_valido "formDataValido",
        tipos_ingresso.nome "tipoIngressoNome",
        tipos_ingresso.preco
      FROM evento_ingressos ingressos
        INNER JOIN evento_lote_tipos_ingresso tipos_ingresso
          ON tipos_ingresso.uuid = ingressos.tipo_ingresso_uuid
      WHERE ingressos.deleted_at IS NULL
        AND ingressos.pedido_uuid = $1
      ORDER BY tipos_ingresso.uuid, ingressos.index
      `,
      [pedidoUuid],
    );

    let cobrancasModel = await this.connectionHub.database?.query(
      `
      SELECT
        cobrancas.created_at "createdAt",
        cobrancas.uuid,
        cobrancas.pagador_nome "pagadorNome",
        cobrancas.pagador_documento "pagadorDocumento",
        cobrancas.valor "valor",
        COALESCE(
          (
            SELECT SUM(p.valor_pago)
            FROM financeiro_pagamentos p
            WHERE p.deleted_at IS NULL
              AND p.cobanca_uuid = cobrancas.uuid
              AND p.status IN ('pago', 'CONFIRMED')
          ),
          0
        ) "valorPago",
        cobrancas.status,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'uuid',                   p.uuid,
                'formaPagamento',         p.forma_pagamento,
                'vencimento',             p.vencimento,
                'valor',                  p.valor,
                'valorPago',              p.valor_pago,
                'pagoEm',                 p.pago_em,
                'status',                 p.status,
                'bancoRef',               p.banco_ref,
                'codigoBarras',           p.codigo_barras,
                'linhaDigitavel',         p.linha_digitavel,
                'linkBoleto',             p.link_boleto,
                'pix',                    p.pix,
                'createdAt',              p.created_at
              )
              ORDER BY p.vencimento ASC
            )
            FROM financeiro_pagamentos p
            WHERE p.deleted_at IS NULL
              AND p.cobanca_uuid = cobrancas.uuid
          ),
          '[]'::json
        ) "pagamentos"
      FROM financeiro_cobrancas cobrancas
      WHERE deleted_at IS NULL
        AND cobrancas.origem_tipo IN ('eventoPedido', 'eventoIngresso')
        AND cobrancas.origem_uuid = ANY($1)
      ORDER BY created_at DESC
      `,
      [[pedidoUuid, ...ingressosModel.map((ingresso) => ingresso.uuid)]],
    );

    cobrancasModel = cobrancasModel.map((cobranca) => ({
      ...cobranca,
      pagadorDocumento: ApiString.ocultarCpfCnpj(cobranca.pagadorDocumento),
      createdAt: ApiDate.format(cobranca.createdAt, "YYYY-MM-DD HH:mm"),
      pagoEm: ApiDate.format(cobranca.pagoEm, "YYYY-MM-DD HH:mm"),
      pagamentos: cobranca.pagamentos.map((p) => ({
        ...p,
        createdAt: ApiDate.format(p.createdAt, "YYYY-MM-DD HH:mm"),
        pagoEm: ApiDate.format(p.pagoEm, "YYYY-MM-DD HH:mm"),
      })),
    }));

    return { ...pedidoModel, ingressos: ingressosModel, cobrancas: cobrancasModel };
  }

  async listaPublicaInscritos(eventoUuid: string, filtro?: string, pagina = 1) {
    const porPagina = 10;
    const paginaAtual = Math.max(1, pagina);
    const offset = (paginaAtual - 1) * porPagina;

    const bindings: unknown[] = [eventoUuid];
    let filterWhere = "";

    if (filtro) {
      filterWhere = `
        AND (
          ingressos.pessoa_nome ILIKE $2
          OR ingressos.pessoa_email ILIKE $2
          OR ingressos.pessoa_documento ILIKE $2
        )
      `;
      bindings.push(`%${filtro}%`);
    }

    const [countRow] = await this.connectionHub.database!.query(
      `
      SELECT COUNT(*) "total"
      FROM evento_ingressos ingressos
        INNER JOIN evento_lote_tipos_ingresso tipos_ingresso
          ON tipos_ingresso.uuid = ingressos.tipo_ingresso_uuid
        INNER JOIN evento_lotes lotes
          ON lotes.uuid = tipos_ingresso.lote_uuid
        INNER JOIN evento_pedidos pedidos
          ON pedidos.uuid = ingressos.pedido_uuid
      WHERE pedidos.deleted_at IS NULL
        AND pedidos.status IN ('pago', 'pagamento_gerado')
        AND ingressos.deleted_at IS NULL
        AND ingressos.pessoa_nome IS NOT NULL
        AND ingressos.pessoa_nome != ''
        AND ingressos.pessoa_documento IS NOT NULL
        AND ingressos.pessoa_documento != ''
        AND ingressos.evento_uuid = $1
        ${filterWhere}
      `,
      bindings,
    );

    const ingressosModel = await this.connectionHub.database!.query(
      `
      SELECT
        ingressos.pessoa_nome "pessoaNome",
        ingressos.pessoa_email "pessoaEmail",
        ingressos.pessoa_telefone "pessoaTelefone",
        ingressos.pessoa_documento "pessoaDocumento",
        ingressos.pessoa_pais "pessoaPais",
        ingressos.pessoa_uf "pessoaUf",
        ingressos.pessoa_cidade "pessoaCidade",
        ingressos.form_data->>'distrito' "distrito",
        ingressos.status
      FROM evento_ingressos ingressos
        INNER JOIN evento_lote_tipos_ingresso tipos_ingresso
          ON tipos_ingresso.uuid = ingressos.tipo_ingresso_uuid
        INNER JOIN evento_lotes lotes
          ON lotes.uuid = tipos_ingresso.lote_uuid
        INNER JOIN evento_pedidos pedidos
          ON pedidos.uuid = ingressos.pedido_uuid
      WHERE pedidos.deleted_at IS NULL
        AND pedidos.status IN ('pago', 'pagamento_gerado')
        AND ingressos.deleted_at IS NULL
        AND ingressos.pessoa_nome IS NOT NULL
        AND ingressos.pessoa_nome != ''
        AND ingressos.pessoa_documento IS NOT NULL
        AND ingressos.pessoa_documento != ''
        AND ingressos.evento_uuid = $1
        ${filterWhere}
      ORDER BY ingressos.index
      LIMIT $${bindings.length + 1} OFFSET $${bindings.length + 2}
      `,
      [...bindings, porPagina, offset],
    );

    return {
      dados: ingressosModel.map((ingresso) => {
        return {
          ...ingresso,
          pessoaNome: ApiString.ocultarNomePessoa(ingresso.pessoaNome),
          pessoaDocumento: ApiString.ocultarCpfCnpj(ingresso.pessoaDocumento),
          pessoaEmail: ApiString.ocultarEmail(ingresso.pessoaEmail),
          pessoaTelefone: ApiString.ocultarTelefone(ingresso.pessoaTelefone),
        };
      }),
      total: parseInt(countRow.total, 10),
      pagina: paginaAtual,
      porPagina,
    };
  }

  async listaPublicaCidade(eventoUuid: string): Promise<{ cidade: string; total: number }[]> {
    return this.connectionHub.database!.query(
      `
      SELECT
        ingressos.pessoa_cidade "cidade",
        COUNT(*)::int "total"
      FROM evento_ingressos ingressos
        INNER JOIN evento_lote_tipos_ingresso tipos_ingresso
          ON tipos_ingresso.uuid = ingressos.tipo_ingresso_uuid
        INNER JOIN evento_lotes lotes
          ON lotes.uuid = tipos_ingresso.lote_uuid
        INNER JOIN evento_pedidos pedidos
          ON pedidos.uuid = ingressos.pedido_uuid
      WHERE pedidos.deleted_at IS NULL
        AND pedidos.status IN ('pago', 'pagamento_gerado')
        AND ingressos.deleted_at IS NULL
        AND ingressos.pessoa_nome IS NOT NULL
        AND ingressos.pessoa_nome != ''
        AND ingressos.pessoa_documento IS NOT NULL
        AND ingressos.pessoa_documento != ''
        AND ingressos.pessoa_cidade IS NOT NULL
        AND ingressos.pessoa_cidade != ''
        AND ingressos.evento_uuid = $1
      GROUP BY ingressos.pessoa_cidade
      ORDER BY "total" DESC
      `,
      [eventoUuid],
    );
  }

  async listaPublicaUf(eventoUuid: string): Promise<{ uf: string; total: number }[]> {
    return this.connectionHub.database!.query(
      `
      SELECT
        ingressos.pessoa_uf "uf",
        COUNT(*)::int "total"
      FROM evento_ingressos ingressos
        INNER JOIN evento_lote_tipos_ingresso tipos_ingresso
          ON tipos_ingresso.uuid = ingressos.tipo_ingresso_uuid
        INNER JOIN evento_lotes lotes
          ON lotes.uuid = tipos_ingresso.lote_uuid
        INNER JOIN evento_pedidos pedidos
          ON pedidos.uuid = ingressos.pedido_uuid
      WHERE pedidos.deleted_at IS NULL
        AND pedidos.status IN ('pago', 'pagamento_gerado')
        AND ingressos.deleted_at IS NULL
        AND ingressos.pessoa_nome IS NOT NULL
        AND ingressos.pessoa_nome != ''
        AND ingressos.pessoa_documento IS NOT NULL
        AND ingressos.pessoa_documento != ''
        AND ingressos.pessoa_uf IS NOT NULL
        AND ingressos.pessoa_uf != ''
        AND ingressos.evento_uuid = $1
      GROUP BY ingressos.pessoa_uf
      ORDER BY "total" DESC
      `,
      [eventoUuid],
    );
  }

  async listaPublicaDistrito(eventoUuid: string): Promise<{ distrito: string; total: number }[]> {
    return this.connectionHub.database!.query(
      `
      SELECT
        ingressos.form_data->>'distrito' "distrito",
        COUNT(*)::int "total"
      FROM evento_ingressos ingressos
        INNER JOIN evento_lote_tipos_ingresso tipos_ingresso
          ON tipos_ingresso.uuid = ingressos.tipo_ingresso_uuid
        INNER JOIN evento_lotes lotes
          ON lotes.uuid = tipos_ingresso.lote_uuid
        INNER JOIN evento_pedidos pedidos
          ON pedidos.uuid = ingressos.pedido_uuid
      WHERE pedidos.deleted_at IS NULL
        AND pedidos.status IN ('pago', 'pagamento_gerado')
        AND ingressos.deleted_at IS NULL
        AND ingressos.pessoa_nome IS NOT NULL
        AND ingressos.pessoa_nome != ''
        AND ingressos.pessoa_documento IS NOT NULL
        AND ingressos.pessoa_documento != ''
        AND ingressos.form_data->>'distrito' IS NOT NULL
        AND ingressos.form_data->>'distrito' != ''
        AND ingressos.evento_uuid = $1
      GROUP BY ingressos.form_data->>'distrito'
      ORDER BY "total" DESC
      `,
      [eventoUuid],
    );
  }
}
