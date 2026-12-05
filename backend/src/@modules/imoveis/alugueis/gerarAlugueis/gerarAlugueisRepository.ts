import { randomUUID } from "crypto";
import { EntityManager } from "typeorm";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { SQL_FINANCEIRO_ATIVO } from "../financeiroAluguel/financeiroAluguelRepository";
import { DescontoPontualidadeTipo, VencimentoCompetencia } from "../../shared/imoveis.tipos";

export type ContratoParaGerar = {
  uuid: string;
  inicio: string;
  fim: string;
  status: string;
  encerradoEm: string | null;
  valorAluguel: number;
  diaVencimento: number;
  vencimentoCompetencia: VencimentoCompetencia;
  multaAtrasoPct: number;
  jurosMesPct: number;
  descontoPontualidadeTipo: DescontoPontualidadeTipo;
  descontoPontualidadePct: number | null;
  descontoPontualidadeValor: number | null;
};

export type AluguelNovo = { contratoUuid: string; competencia: string; vencimento: string; valor: number };

const COLUNAS_CONTRATO = `
  uuid, inicio::text AS inicio, fim::text AS fim, status, encerrado_em::text AS encerrado_em, valor_aluguel::float8 AS valor_aluguel,
  dia_vencimento, vencimento_competencia, multa_atraso_pct::float8 AS multa_atraso_pct,
  juros_mes_pct::float8 AS juros_mes_pct, desconto_pontualidade_pct::float8 AS desconto_pontualidade_pct,
  desconto_pontualidade_tipo, desconto_pontualidade_valor::float8 AS desconto_pontualidade_valor`;

const paraContrato = (r: any): ContratoParaGerar => ({
  uuid: r.uuid,
  inicio: r.inicio,
  fim: r.fim,
  status: r.status,
  encerradoEm: r.encerrado_em,
  valorAluguel: r.valor_aluguel,
  diaVencimento: r.dia_vencimento,
  vencimentoCompetencia: r.vencimento_competencia,
  multaAtrasoPct: r.multa_atraso_pct,
  jurosMesPct: r.juros_mes_pct,
  descontoPontualidadeTipo: r.desconto_pontualidade_tipo,
  descontoPontualidadePct: r.desconto_pontualidade_pct,
  descontoPontualidadeValor: r.desconto_pontualidade_valor,
});

export class GerarAlugueisRepository {
  constructor(readonly connections: ConnectionHub) {}

  async transacao<T>(fn: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.connections.database.transaction(fn);
  }

  /** Contratos vigentes da empresa, em ordem fixa (evita deadlock entre lotes simultâneos), travados com FOR SHARE para um reajuste concorrente não passar entre a leitura e a inserção. */
  async contratosVigentes(manager: EntityManager, companyUuid: string): Promise<ContratoParaGerar[]> {
    const rows = await manager.query(
      `SELECT ${COLUNAS_CONTRATO} FROM imovel_contratos WHERE company_uuid = $1 AND status = 'vigente' AND deleted_at IS NULL ORDER BY uuid FOR SHARE`,
      [companyUuid],
    );
    return rows.map(paraContrato);
  }

  /** Trava o contrato (qualquer status) para a geração por competência. */
  async travarContrato(manager: EntityManager, companyUuid: string, contratoUuid: string): Promise<ContratoParaGerar | null> {
    const rows = await manager.query(
      `SELECT ${COLUNAS_CONTRATO} FROM imovel_contratos WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL FOR UPDATE`,
      [contratoUuid, companyUuid],
    );
    return rows[0] ? paraContrato(rows[0]) : null;
  }

  /** Insere o lançamento copiando as regras do contrato; devolve o uuid criado ou null se a competência já existia. */
  async inserir(
    manager: EntityManager,
    companyUuid: string,
    userUuid: string | null,
    contrato: ContratoParaGerar,
    novo: AluguelNovo,
  ): Promise<string | null> {
    const rows = await manager.query(
      `INSERT INTO imovel_alugueis (uuid, company_uuid, contrato_uuid, competencia, vencimento, valor, multa_atraso_pct, juros_mes_pct, desconto_pontualidade_pct, criado_por_uuid,
                                    desconto_pontualidade_tipo, desconto_pontualidade_valor)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (contrato_uuid, competencia) WHERE deleted_at IS NULL DO NOTHING
       RETURNING uuid`,
      [
        randomUUID(),
        companyUuid,
        novo.contratoUuid,
        novo.competencia,
        novo.vencimento,
        novo.valor,
        contrato.multaAtrasoPct,
        contrato.jurosMesPct,
        contrato.descontoPontualidadePct,
        userUuid,
        contrato.descontoPontualidadeTipo,
        contrato.descontoPontualidadeValor,
      ],
    );
    return rows[0]?.uuid ?? null;
  }

  /** Lançamentos não pagos que vencem em `hoje` ou depois, travados para o recálculo. */
  async aVencer(manager: EntityManager, companyUuid: string, contratoUuid: string, hoje: string): Promise<{ uuid: string; competencia: string }[]> {
    return manager.query(
      `SELECT a.uuid, a.competencia::text AS competencia FROM imovel_alugueis a
       WHERE a.company_uuid = $1 AND a.contrato_uuid = $2 AND a.deleted_at IS NULL AND a.pago_em IS NULL AND a.vencimento >= $3::date
         AND NOT ${SQL_FINANCEIRO_ATIVO}
       ORDER BY a.competencia FOR UPDATE OF a`,
      [companyUuid, contratoUuid, hoje],
    );
  }

  /** Não pagos a vencer com boleto ativo: ficam fora do recálculo (o boleto já foi emitido com as regras antigas). */
  async aVencerComFinanceiro(manager: EntityManager, companyUuid: string, contratoUuid: string, hoje: string): Promise<number> {
    const [r] = await manager.query(
      `SELECT count(*)::int AS total FROM imovel_alugueis a
       WHERE a.company_uuid = $1 AND a.contrato_uuid = $2 AND a.deleted_at IS NULL AND a.pago_em IS NULL AND a.vencimento >= $3::date
         AND ${SQL_FINANCEIRO_ATIVO}`,
      [companyUuid, contratoUuid, hoje],
    );
    return r.total;
  }

  /** Aplica as regras atuais do contrato ao lançamento; devolve true se algo mudou. Valor não muda. */
  async aplicarRegras(manager: EntityManager, companyUuid: string, uuid: string, contrato: ContratoParaGerar, vencimento: string): Promise<boolean> {
    const [, alterados] = await manager.query(
      `UPDATE imovel_alugueis SET vencimento = $3, multa_atraso_pct = $4, juros_mes_pct = $5, desconto_pontualidade_pct = $6,
              desconto_pontualidade_tipo = $7, desconto_pontualidade_valor = $8, updated_at = now()
       WHERE company_uuid = $1 AND uuid = $2
         AND (vencimento, multa_atraso_pct, juros_mes_pct, desconto_pontualidade_pct, desconto_pontualidade_tipo, desconto_pontualidade_valor)
             IS DISTINCT FROM ($3::date, $4::numeric, $5::numeric, $6::numeric, $7::varchar, $8::numeric)`,
      [
        companyUuid,
        uuid,
        vencimento,
        contrato.multaAtrasoPct,
        contrato.jurosMesPct,
        contrato.descontoPontualidadePct,
        contrato.descontoPontualidadeTipo,
        contrato.descontoPontualidadeValor,
      ],
    );
    return alterados > 0;
  }

  async existente(manager: EntityManager, companyUuid: string, contratoUuid: string, competencia: string): Promise<string | null> {
    const rows = await manager.query(
      `SELECT uuid FROM imovel_alugueis WHERE company_uuid = $1 AND contrato_uuid = $2 AND competencia = $3 AND deleted_at IS NULL`,
      [companyUuid, contratoUuid, competencia],
    );
    return rows[0]?.uuid ?? null;
  }
}
