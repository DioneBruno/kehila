import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import {
  MSG_ALUGUEL_JA_PAGO,
  MSG_ALUGUEL_NAO_ENCONTRADO,
  MSG_ALUGUEL_NAO_PAGO,
  MSG_ALUGUEL_PAGO_SEM_ALTERAR,
  MSG_COMPETENCIA_FORA_CONTRATO,
  MSG_FORMA_PAGAMENTO_INVALIDA,
  MSG_LOCAL_PAGAMENTO_LONGO,
  MSG_PAGO_EM_FUTURO,
  MSG_VENCIMENTO_MUITO_A_FRENTE,
} from "../aluguel.entity";
import { AlterarAluguelRepository } from "../alterarAluguel/alterarAluguelRepository";
import { AlterarAluguelUsecase } from "../alterarAluguel/alterarAluguel.usecase";
import { DeletarAluguelRepository } from "../deletarAluguel/deletarAluguelRepository";
import { DeletarAluguelUsecase } from "../deletarAluguel/deletarAluguel.usecase";
import { PagamentoAluguelRepository } from "../pagamentoAluguel/pagamentoAluguelRepository";
import { PagamentoAluguelUsecase } from "../pagamentoAluguel/pagamentoAluguel.usecase";
import { GerarAlugueisRepository } from "../gerarAlugueis/gerarAlugueisRepository";
import { GerarAlugueisUsecase } from "../gerarAlugueis/gerarAlugueis.usecase";

const companyUuid = "b0b30000-0000-4000-8000-000000000a01";
const companyUuidB = "b0b30000-0000-4000-8000-000000000b01";
const userUuid = "b0b30000-0000-4000-8000-0000000000f1";
const HOJE = "2026-11-30";

let gerar: GerarAlugueisUsecase;
let pagamento: PagamentoAluguelUsecase;
let alterar: AlterarAluguelUsecase;
let deletar: DeletarAluguelUsecase;
let seq = 0;
const uuid = (n: number) => `b0b30000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function pessoa(company: string, nome: string): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_pessoas (uuid, company_uuid, tipo, documento, nome, eh_proprietario) VALUES ($1, $2, 'PF', $3, $4, true)`,
    [id, company, String(30000000000 + seq), nome],
  );
  return id;
}

async function imovel(company: string, dono: string): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_imoveis (uuid, company_uuid, proprietario_uuid, identificacao, tipo, finalidade, situacao)
     VALUES ($1, $2, $3, $4, 'casa', 'residencial', 'alugado')`,
    [id, company, dono, `Casa ${seq}`],
  );
  return id;
}

type OpcoesContrato = { status?: string; inicio?: string; fim?: string; encerradoEm?: string | null; dia?: number; modo?: string; valor?: number };

async function contrato(company: string, o: OpcoesContrato = {}): Promise<string> {
  const dono = await pessoa(company, "Dono");
  const inquilino = await pessoa(company, "Inquilino");
  const im = await imovel(company, dono);
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_contratos (uuid, company_uuid, imovel_uuid, inquilino_uuid, inicio, fim, valor_aluguel, dia_vencimento, indice_reajuste, garantia_tipo,
       status, encerrado_em, vencimento_competencia, multa_atraso_pct, juros_mes_pct, desconto_pontualidade_pct)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'IGPM', 'nenhuma', $9, $10, $11, 3.5, 1.25, 5)`,
    [
      id,
      company,
      im,
      inquilino,
      o.inicio ?? "2020-01-01",
      o.fim ?? "2030-01-01",
      o.valor ?? 1500,
      o.dia ?? 10,
      o.status ?? "vigente",
      o.encerradoEm ?? null,
      o.modo ?? "mesmo_mes",
    ],
  );
  return id;
}

const alugueis = (company = companyUuid) =>
  dataSource.query(
    `SELECT *, competencia::text AS competencia_txt, vencimento::text AS vencimento_txt, valor::float8 AS valor_num,
       multa_atraso_pct::float8 AS multa, juros_mes_pct::float8 AS juros, desconto_pontualidade_pct::float8 AS desconto
     FROM imovel_alugueis WHERE company_uuid = $1 ORDER BY contrato_uuid, competencia`,
    [company],
  );

async function erro(p: Promise<unknown>) {
  try {
    await p;
  } catch (e: any) {
    return e;
  }
  throw new Error("não lançou");
}

describe("Gerar lançamentos de aluguel", () => {
  const limpar = async () => {
    for (const tabela of ["imovel_alugueis", "imovel_contratos", "imovel_imoveis", "imovel_pessoas"]) {
      await dataSource.query(`DELETE FROM ${tabela} WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    }
  };

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [companyUuid, "test-alugueis-a"],
      [companyUuidB, "test-alugueis-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Alugueis', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Usuário Teste Aluguéis') ON CONFLICT DO NOTHING`, [userUuid]);
    const hub = new ConnectionHub({ database: dataSource });
    gerar = new GerarAlugueisUsecase(new GerarAlugueisRepository(hub));
    pagamento = new PagamentoAluguelUsecase(new PagamentoAluguelRepository(hub));
    alterar = new AlterarAluguelUsecase(new AlterarAluguelRepository(hub));
    deletar = new DeletarAluguelUsecase(new DeletarAluguelRepository(hub));
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = $1`, [userUuid]);
    await dataSource.destroy();
  });

  test("lote de 2026-11 cria um lançamento por contrato vigente com valor, vencimento e % copiados", async () => {
    const a = await contrato(companyUuid, { valor: 1500, dia: 10 });
    const b = await contrato(companyUuid, { valor: 2800.5, dia: 31 });
    const r = await gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-11" });
    expect(r).toEqual({ criados: 2, existentes: 0 });
    const rows = await alugueis();
    expect(rows).toHaveLength(2);
    const ra = rows.find((x: any) => x.contrato_uuid === a);
    const rb = rows.find((x: any) => x.contrato_uuid === b);
    expect(ra).toMatchObject({
      competencia_txt: "2026-11-01",
      vencimento_txt: "2026-11-10",
      valor_num: 1500,
      multa: 3.5,
      juros: 1.25,
      desconto: 5,
      pago_em: null,
    });
    expect(rb).toMatchObject({ vencimento_txt: "2026-11-30", valor_num: 2800.5 });
  });

  test("lote trata dia 31 em fevereiro (último dia do mês)", async () => {
    await contrato(companyUuid, { dia: 31 });
    await gerar.emLote({ companyUuid, hoje: "2027-01-15", mesVencimento: "2027-02" });
    const [row] = await alugueis();
    expect(row.vencimento_txt).toBe("2027-02-28");
  });

  test("lote grava o usuário que gerou", async () => {
    await contrato(companyUuid);
    await gerar.emLote({ companyUuid, userUuid, hoje: HOJE, mesVencimento: "2026-11" });
    const [row] = await alugueis();
    expect(row.criado_por_uuid).toBe(userUuid);
  });

  test("lote ignora contrato encerrado e de outra empresa; inclui vigente com fim vencido", async () => {
    const vigente = await contrato(companyUuid);
    const vencido = await contrato(companyUuid, { fim: "2026-01-01" });
    await contrato(companyUuid, { status: "encerrado", encerradoEm: "2026-10-01" });
    await contrato(companyUuidB);
    const r = await gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-11" });
    expect(r).toEqual({ criados: 2, existentes: 0 });
    const rows = await alugueis();
    expect(rows.map((x: any) => x.contrato_uuid).sort()).toEqual([vigente, vencido].sort());
    expect(await alugueis(companyUuidB)).toHaveLength(0);
  });

  test("lote misto: mesmo_mes gera competência 2026-11, mes_seguinte gera 2026-10 (vencimento em 2026-11)", async () => {
    const a = await contrato(companyUuid, { modo: "mesmo_mes", dia: 5 });
    const b = await contrato(companyUuid, { modo: "mes_seguinte", dia: 5 });
    await gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-11" });
    const rows = await alugueis();
    expect(rows.find((x: any) => x.contrato_uuid === a)).toMatchObject({ competencia_txt: "2026-11-01", vencimento_txt: "2026-11-05" });
    expect(rows.find((x: any) => x.contrato_uuid === b)).toMatchObject({ competencia_txt: "2026-10-01", vencimento_txt: "2026-11-05" });
  });

  test("lote de 2027-01 cria a competência 2026-12 do contrato mes_seguinte", async () => {
    await contrato(companyUuid, { modo: "mes_seguinte", dia: 5 });
    const r = await gerar.emLote({ companyUuid, hoje: "2026-12-10", mesVencimento: "2027-01" });
    expect(r.criados).toBe(1);
    const [row] = await alugueis();
    expect(row).toMatchObject({ competencia_txt: "2026-12-01", vencimento_txt: "2027-01-05" });
  });

  test("contrato mes_seguinte com início em 2026-11-10 não entra no lote de 2026-11", async () => {
    await contrato(companyUuid, { modo: "mes_seguinte", inicio: "2026-11-10" });
    const r = await gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-11" });
    expect(r).toEqual({ criados: 0, existentes: 0 });
    expect(await alugueis()).toHaveLength(0);
  });

  test("gerar de novo devolve criados 0 e existentes N", async () => {
    await contrato(companyUuid);
    await contrato(companyUuid, { modo: "mes_seguinte" });
    await gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-11" });
    const r = await gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-11" });
    expect(r).toEqual({ criados: 0, existentes: 2 });
    expect(await alugueis()).toHaveLength(2);
  });

  test("dois lotes em paralelo (Promise.all) deixam um só lançamento por contrato", async () => {
    for (let i = 0; i < 5; i++) await contrato(companyUuid);
    const [r1, r2] = await Promise.all([
      gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-11" }),
      gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-11" }),
    ]);
    expect(r1.criados + r2.criados).toBe(5);
    expect(await alugueis()).toHaveLength(5);
  });

  test("lote de 2027-01 com hoje 2026-11-30 -> 400 MSG_VENCIMENTO_MUITO_A_FRENTE", async () => {
    await contrato(companyUuid);
    const e = await erro(gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2027-01" }));
    expect(e.message).toBe(MSG_VENCIMENTO_MUITO_A_FRENTE);
    expect(e.statusCode ?? e.status).toBe(400);
  });

  test("lote de 2026-12 (mês seguinte a hoje) é permitido; mês inválido -> 400", async () => {
    await contrato(companyUuid);
    const r = await gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-12" });
    expect(r.criados).toBe(1);
    const e = await erro(gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-13" }));
    expect(e.message).toBe("Mês de vencimento inválido");
  });

  test("por contrato encerrado em 2026-09-15: competência 2026-09 ok, 2026-10 -> 400 MSG_COMPETENCIA_FORA_CONTRATO", async () => {
    const c = await contrato(companyUuid, { status: "encerrado", encerradoEm: "2026-09-15" });
    const ok = await gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-09" });
    expect(ok.criado).toBe(true);
    const e = await erro(gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-10" }));
    expect(e.message).toBe(MSG_COMPETENCIA_FORA_CONTRATO);
    expect(e.statusCode ?? e.status).toBe(400);
  });

  test("por contrato antes do início -> 400 MSG_COMPETENCIA_FORA_CONTRATO", async () => {
    const c = await contrato(companyUuid, { inicio: "2026-05-20" });
    const e = await erro(gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-04" }));
    expect(e.message).toBe(MSG_COMPETENCIA_FORA_CONTRATO);
    const ok = await gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-05-17" });
    expect(ok.criado).toBe(true);
    expect((await alugueis())[0].competencia_txt).toBe("2026-05-01");
  });

  test("por contrato devolve o existente com criado false; vencimento além do mês seguinte -> 400; outra empresa -> 404", async () => {
    const c = await contrato(companyUuid, { modo: "mes_seguinte", dia: 5 });
    const a = await gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-11" });
    const b = await gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-11" });
    expect(a.criado).toBe(true);
    expect(b).toEqual({ uuid: a.uuid, criado: false });
    // competência 2026-12 mes_seguinte vence em 2027-01 (mês seguinte a hoje é 2026-12): fora
    const e = await erro(gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-12" }));
    expect(e.message).toBe(MSG_VENCIMENTO_MUITO_A_FRENTE);
    const e2 = await erro(gerar.porContrato({ companyUuid: companyUuidB, hoje: HOJE, contratoUuid: c, competencia: "2026-11" }));
    expect(e2.statusCode ?? e2.status).toBe(404);
    const e3 = await erro(gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: "lixo", competencia: "2026-11" }));
    expect(e3.statusCode ?? e3.status).toBe(404);
  });

  test("excluído (deleted_at) libera a competência para gerar de novo", async () => {
    const c = await contrato(companyUuid);
    const a = await gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-11" });
    await dataSource.query(`UPDATE imovel_alugueis SET deleted_at = now() WHERE uuid = $1`, [a.uuid]);
    const r = await gerar.emLote({ companyUuid, hoje: HOJE, mesVencimento: "2026-11" });
    expect(r).toEqual({ criados: 1, existentes: 0 });
    const vivos = (await alugueis()).filter((x: any) => !x.deleted_at);
    expect(vivos).toHaveLength(1);
    expect(vivos[0].uuid).not.toBe(a.uuid);
  });

  describe("gerar até o fim do contrato", () => {
    test("gera todas as competências do início ao fim com o vencimento de cada uma, sem limite de mês seguinte", async () => {
      const c = await contrato(companyUuid, { inicio: "2026-03-15", fim: "2027-03-14", dia: 31, modo: "mes_seguinte", valor: 2000 });
      const r = await gerar.ateFimDoContrato({ companyUuid, userUuid, contratoUuid: c });
      expect(r).toEqual({ criados: 12, existentes: 0 });
      const lista = await alugueis();
      expect(lista.map((a: any) => a.competencia_txt)).toEqual([
        "2026-03-01",
        "2026-04-01",
        "2026-05-01",
        "2026-06-01",
        "2026-07-01",
        "2026-08-01",
        "2026-09-01",
        "2026-10-01",
        "2026-11-01",
        "2026-12-01",
        "2027-01-01",
        "2027-02-01",
      ]);
      // dia 31, mês seguinte: competência 2026-03 vence 30/04; 2027-01 vence 28/02
      expect(lista[0].vencimento_txt).toBe("2026-04-30");
      expect(lista[10].vencimento_txt).toBe("2027-02-28");
      expect(lista.every((a: any) => a.valor_num === 2000 && a.multa === 3.5 && a.juros === 1.25 && a.desconto === 5)).toBe(true);
      expect(lista[0].criado_por_uuid).toBe(userUuid);
    });

    test("mantém os já gerados (inclusive pagos) e gerar de novo só conta", async () => {
      const c = await contrato(companyUuid, { inicio: "2026-03-15", fim: "2027-03-14" });
      const a = await gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-11" });
      await dataSource.query(`UPDATE imovel_alugueis SET valor = 1234, pago_em = '2026-11-10', valor_pago = 1234 WHERE uuid = $1`, [a.uuid]);
      expect(await gerar.ateFimDoContrato({ companyUuid, contratoUuid: c })).toEqual({ criados: 11, existentes: 1 });
      expect(await gerar.ateFimDoContrato({ companyUuid, contratoUuid: c })).toEqual({ criados: 0, existentes: 12 });
      const lista = await alugueis();
      expect(lista).toHaveLength(12);
      expect(lista.find((x: any) => x.uuid === a.uuid).valor_num).toBe(1234);
    });

    test("só contrato vigente (409); outra empresa ou uuid inválido -> 404", async () => {
      const encerrado = await contrato(companyUuid, { status: "encerrado", encerradoEm: "2026-09-15" });
      const e = await erro(gerar.ateFimDoContrato({ companyUuid, contratoUuid: encerrado }));
      expect(e.message).toBe("Contrato não está vigente");
      expect(e.statusCode ?? e.status).toBe(409);
      const c = await contrato(companyUuid);
      expect((await erro(gerar.ateFimDoContrato({ companyUuid: companyUuidB, contratoUuid: c }))).statusCode).toBe(404);
      expect((await erro(gerar.ateFimDoContrato({ companyUuid, contratoUuid: "lixo" }))).statusCode).toBe(404);
      expect(await alugueis()).toHaveLength(0);
    });
  });

  describe("recalcular a vencer", () => {
    test("aplica dia de vencimento, multa, juros e desconto atuais só aos não pagos que ainda não venceram; valor não muda", async () => {
      const c = await contrato(companyUuid, { inicio: "2026-09-01", fim: "2027-02-28", dia: 10 });
      await gerar.ateFimDoContrato({ companyUuid, contratoUuid: c });
      // set/2026 pago, out/2026 atrasado (HOJE 2026-11-30), dez valor ajustado à mão
      await dataSource.query(
        `UPDATE imovel_alugueis SET pago_em = '2026-09-10', valor_pago = valor WHERE contrato_uuid = $1 AND competencia = '2026-09-01'`,
        [c],
      );
      await dataSource.query(`UPDATE imovel_alugueis SET valor = 999 WHERE contrato_uuid = $1 AND competencia = '2026-12-01'`, [c]);
      await dataSource.query(
        `UPDATE imovel_contratos SET dia_vencimento = 31, multa_atraso_pct = 10, juros_mes_pct = 2, desconto_pontualidade_pct = NULL WHERE uuid = $1`,
        [c],
      );

      const r = await gerar.recalcularAVencer({ companyUuid, hoje: "2026-11-10", contratoUuid: c });
      expect(r).toEqual({ atualizados: 4, aVencer: 4, comFinanceiro: 0 });
      const porMes = Object.fromEntries((await alugueis()).map((a: any) => [a.competencia_txt.slice(0, 7), a]));
      expect(porMes["2026-09"]).toMatchObject({ vencimento_txt: "2026-09-10", multa: 3.5, desconto: 5 });
      expect(porMes["2026-10"]).toMatchObject({ vencimento_txt: "2026-10-10", multa: 3.5, desconto: 5 });
      expect(porMes["2026-11"]).toMatchObject({ vencimento_txt: "2026-11-30", multa: 10, juros: 2, desconto: null, valor_num: 1500 });
      expect(porMes["2026-12"]).toMatchObject({ vencimento_txt: "2026-12-31", multa: 10, valor_num: 999 });
      expect(porMes["2027-02"]).toMatchObject({ vencimento_txt: "2027-02-28", desconto: null });

      // de novo: nada muda
      expect(await gerar.recalcularAVencer({ companyUuid, hoje: "2026-11-10", contratoUuid: c })).toEqual({ atualizados: 0, aVencer: 4, comFinanceiro: 0 });
    });

    test("desconto de pontualidade em valor fixo vai para os lançamentos a vencer e entra na baixa em dia", async () => {
      const c = await contrato(companyUuid, { inicio: "2026-09-01", fim: "2027-02-28", dia: 10 });
      await gerar.ateFimDoContrato({ companyUuid, contratoUuid: c });
      await dataSource.query(
        `UPDATE imovel_contratos SET desconto_pontualidade_tipo = 'valor', desconto_pontualidade_pct = NULL, desconto_pontualidade_valor = 120 WHERE uuid = $1`,
        [c],
      );
      await gerar.recalcularAVencer({ companyUuid, hoje: "2026-11-10", contratoUuid: c });
      const [dez] = await dataSource.query(
        `SELECT uuid, desconto_pontualidade_tipo AS tipo, desconto_pontualidade_pct::float8 AS pct, desconto_pontualidade_valor::float8 AS valor
         FROM imovel_alugueis WHERE contrato_uuid = $1 AND competencia = '2026-12-01'`,
        [c],
      );
      expect(dez).toMatchObject({ tipo: "valor", pct: null, valor: 120 });
      const [out] = await dataSource.query(
        `SELECT desconto_pontualidade_tipo AS tipo FROM imovel_alugueis WHERE contrato_uuid = $1 AND competencia = '2026-10-01'`,
        [c],
      );
      expect(out.tipo).toBe("percentual"); // já vencido: mantém a regra antiga

      const r = await pagamento.registrar({ companyUuid, uuid: dez.uuid, hoje: HOJE, pagoEm: "2026-11-30" });
      expect(r).toMatchObject({ diasAtraso: 0, descontoValor: 120, valorPago: 1380 });

      // gerado depois da mudança já nasce com o valor fixo
      const c2 = await contrato(companyUuid, { valor: 1500, dia: 5 });
      await dataSource.query(
        `UPDATE imovel_contratos SET desconto_pontualidade_tipo = 'valor', desconto_pontualidade_pct = NULL, desconto_pontualidade_valor = 50 WHERE uuid = $1`,
        [c2],
      );
      const { uuid: id } = await gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c2, competencia: "2026-12" });
      const [novo] = await dataSource.query(
        `SELECT desconto_pontualidade_tipo AS tipo, desconto_pontualidade_valor::float8 AS valor FROM imovel_alugueis WHERE uuid = $1`,
        [id],
      );
      expect(novo).toEqual({ tipo: "valor", valor: 50 });
    });

    test("só contrato vigente (409); outra empresa -> 404", async () => {
      const encerrado = await contrato(companyUuid, { status: "encerrado", encerradoEm: "2026-09-15" });
      expect((await erro(gerar.recalcularAVencer({ companyUuid, hoje: HOJE, contratoUuid: encerrado }))).statusCode).toBe(409);
      const c = await contrato(companyUuid);
      expect((await erro(gerar.recalcularAVencer({ companyUuid: companyUuidB, hoje: HOJE, contratoUuid: c }))).statusCode).toBe(404);
    });
  });

  describe("baixa, edição e exclusão", () => {
    const status = (e: any) => e.statusCode ?? e.status;

    /** Lançamento 2026-11 (vence 2026-11-05, valor 1500) com multa 2% e juros 1% ao mês, sem desconto. */
    async function lancamento(company = companyUuid): Promise<string> {
      const c = await contrato(company, { valor: 1500, dia: 5 });
      const { uuid: id } = await gerar.porContrato({ companyUuid: company, hoje: HOJE, contratoUuid: c, competencia: "2026-11" });
      await dataSource.query(`UPDATE imovel_alugueis SET multa_atraso_pct = 2, juros_mes_pct = 1, desconto_pontualidade_pct = NULL WHERE uuid = $1`, [
        id,
      ]);
      return id;
    }
    const linha = async (id: string) =>
      (
        await dataSource.query(
          `SELECT pago_em::text AS pago_em, valor_pago::float8 AS valor_pago, multa_valor::float8 AS multa_valor, juros_valor::float8 AS juros_valor,
             desconto_valor::float8 AS desconto_valor, valor::float8 AS valor, vencimento::text AS vencimento, observacoes, deleted_at FROM imovel_alugueis WHERE uuid = $1`,
          [id],
        )
      )[0];

    const formaLocal = async (id: string) =>
      (await dataSource.query(`SELECT forma_pagamento AS forma, local_pagamento AS local FROM imovel_alugueis WHERE uuid = $1`, [id]))[0];

    test("baixa grava forma e local do pagamento; desfazer limpa; sem informar fica nulo", async () => {
      const id = await lancamento();
      await pagamento.registrar({
        companyUuid,
        uuid: id,
        hoje: HOJE,
        pagoEm: "2026-11-30",
        formaPagamento: "pix",
        localPagamento: "  Banco   do Brasil ",
      });
      expect(await formaLocal(id)).toEqual({ forma: "pix", local: "Banco do Brasil" });
      await pagamento.desfazer({ companyUuid, uuid: id });
      expect(await formaLocal(id)).toEqual({ forma: null, local: null });
      await pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30" });
      expect(await formaLocal(id)).toEqual({ forma: null, local: null });
      await pagamento.desfazer({ companyUuid, uuid: id });
      await pagamento.registrar({
        companyUuid,
        uuid: id,
        hoje: HOJE,
        pagoEm: "2026-11-30",
        formaPagamento: "dinheiro",
        localPagamento: "Em espécie",
      });
      expect(await formaLocal(id)).toEqual({ forma: "dinheiro", local: "Em espécie" });
    });

    test("forma de pagamento desconhecida ou local longo -> 400 sem baixar", async () => {
      const id = await lancamento();
      const e = await erro(pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30", formaPagamento: "cheque" }));
      expect(e.message).toBe(MSG_FORMA_PAGAMENTO_INVALIDA);
      expect(status(e)).toBe(400);
      const e2 = await erro(pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30", localPagamento: "x".repeat(101) }));
      expect(e2.message).toBe(MSG_LOCAL_PAGAMENTO_LONGO);
      expect((await linha(id)).pago_em).toBeNull();
    });

    test("locais: 'Em espécie' primeiro e depois os já usados na empresa, mais usados antes, sem repetir", async () => {
      expect(await pagamento.locais(companyUuid)).toEqual(["Em espécie"]);
      const ids = [await lancamento(), await lancamento(), await lancamento(), await lancamento()];
      const locais = ["Itaú", "Caixa", "Caixa", "em espécie"];
      for (const [i, id] of ids.entries()) {
        await pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30", formaPagamento: "deposito", localPagamento: locais[i] });
      }
      const outra = await lancamento(companyUuidB);
      await pagamento.registrar({
        companyUuid: companyUuidB,
        uuid: outra,
        hoje: HOJE,
        pagoEm: "2026-11-30",
        localPagamento: "Banco de outra empresa",
      });
      expect(await pagamento.locais(companyUuid)).toEqual(["Em espécie", "Caixa", "Itaú"]);
    });

    test("baixa sem componentes grava os sugeridos (25 dias: 30 + 12.5, valor_pago 1542.5)", async () => {
      const id = await lancamento();
      const r = await pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30", observacoes: "  pix  " });
      expect(r).toEqual({ diasAtraso: 25, multaValor: 30, jurosValor: 12.5, descontoValor: 0, valorPago: 1542.5 });
      expect(await linha(id)).toMatchObject({
        pago_em: "2026-11-30",
        valor_pago: 1542.5,
        multa_valor: 30,
        juros_valor: 12.5,
        desconto_valor: 0,
        observacoes: "pix",
      });
    });

    test("baixa com multaValor 0 grava valor_pago 1512.5", async () => {
      const id = await lancamento();
      const r = await pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30", multaValor: 0 });
      expect(r.valorPago).toBe(1512.5);
      expect(await linha(id)).toMatchObject({ valor_pago: 1512.5, multa_valor: 0, juros_valor: 12.5 });
    });

    test("baixa sem observacoes mantém as existentes", async () => {
      const id = await lancamento();
      await dataSource.query(`UPDATE imovel_alugueis SET observacoes = 'antes' WHERE uuid = $1`, [id]);
      await pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30" });
      expect((await linha(id)).observacoes).toBe("antes");
    });

    test("baixa com pagoEm amanhã -> 400 MSG_PAGO_EM_FUTURO", async () => {
      const id = await lancamento();
      const e = await erro(pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-12-01" }));
      expect(e.message).toBe(MSG_PAGO_EM_FUTURO);
      expect(status(e)).toBe(400);
      expect((await linha(id)).pago_em).toBeNull();
    });

    test("baixa em lançamento pago -> 409; desfazer em aberto -> 409", async () => {
      const id = await lancamento();
      const e0 = await erro(pagamento.desfazer({ companyUuid, uuid: id }));
      expect(e0.message).toBe(MSG_ALUGUEL_NAO_PAGO);
      expect(status(e0)).toBe(409);
      await pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30" });
      const e = await erro(pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30" }));
      expect(e.message).toBe(MSG_ALUGUEL_JA_PAGO);
      expect(status(e)).toBe(409);
    });

    test("desfazer limpa pago_em, valor_pago e componentes", async () => {
      const id = await lancamento();
      await pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30" });
      await pagamento.desfazer({ companyUuid, uuid: id });
      expect(await linha(id)).toMatchObject({ pago_em: null, valor_pago: null, multa_valor: null, juros_valor: null, desconto_valor: null });
    });

    test("calcular devolve o sugerido com o valor e não grava nada", async () => {
      const id = await lancamento();
      const r = await pagamento.calcular({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30" });
      expect(r).toEqual({ diasAtraso: 25, multaValor: 30, jurosValor: 12.5, descontoValor: 0, valorPago: 1542.5, valor: 1500 });
      expect(await linha(id)).toMatchObject({ pago_em: null, valor_pago: null, multa_valor: null });
    });

    test("alterar valor de lançamento pago -> 409 (mesmo com observacoes); observacoes de pago -> ok", async () => {
      const id = await lancamento();
      await pagamento.registrar({ companyUuid, uuid: id, hoje: HOJE, pagoEm: "2026-11-30" });
      const e = await erro(alterar.execute({ companyUuid, uuid: id, valor: 1600, observacoes: "x" }));
      expect(e.message).toBe(MSG_ALUGUEL_PAGO_SEM_ALTERAR);
      expect(status(e)).toBe(409);
      const e2 = await erro(alterar.execute({ companyUuid, uuid: id, vencimento: "2026-12-01" }));
      expect(status(e2)).toBe(409);
      expect(await linha(id)).toMatchObject({ valor: 1500, vencimento: "2026-11-05", observacoes: null });
      await alterar.execute({ companyUuid, uuid: id, observacoes: "recibo 12" });
      expect((await linha(id)).observacoes).toBe("recibo 12");
    });

    test("alterar lançamento aberto muda valor, vencimento e observacoes; ignora o resto", async () => {
      const id = await lancamento();
      await alterar.execute({
        companyUuid,
        uuid: id,
        valor: "1600.50",
        vencimento: "2026-11-20",
        observacoes: "ajuste",
        competencia: "2030-01-01",
        pagoEm: "2026-11-01",
      });
      expect(await linha(id)).toMatchObject({ valor: 1600.5, vencimento: "2026-11-20", observacoes: "ajuste", pago_em: null });
      const [{ competencia }] = await dataSource.query(`SELECT competencia::text AS competencia FROM imovel_alugueis WHERE uuid = $1`, [id]);
      expect(competencia).toBe("2026-11-01");
      await alterar.execute({ companyUuid, uuid: id, observacoes: null });
      expect(await linha(id)).toMatchObject({ valor: 1600.5, observacoes: null });
      const e = await erro(alterar.execute({ companyUuid, uuid: id, valor: 0 }));
      expect(status(e)).toBe(400);
      const e2 = await erro(alterar.execute({ companyUuid, uuid: id, vencimento: "2026-02-30" }));
      expect(status(e2)).toBe(400);
    });

    test("excluir pago -> 409; excluir aberto some da lista e libera a competência", async () => {
      const pago = await lancamento();
      await pagamento.registrar({ companyUuid, uuid: pago, hoje: HOJE, pagoEm: "2026-11-30" });
      const e = await erro(deletar.execute({ companyUuid, uuid: pago }));
      expect(e.message).toBe(MSG_ALUGUEL_PAGO_SEM_ALTERAR);
      expect(status(e)).toBe(409);
      expect((await linha(pago)).deleted_at).toBeNull();

      const aberto = await lancamento();
      await deletar.execute({ companyUuid, uuid: aberto });
      expect((await linha(aberto)).deleted_at).not.toBeNull();
      expect((await alugueis()).filter((x: any) => !x.deleted_at).map((x: any) => x.uuid)).toEqual([pago]);
    });

    test("lançamento de outra empresa ou inexistente -> 404 em todas as operações", async () => {
      const id = await lancamento();
      const chamadas = [
        pagamento.calcular({ companyUuid: companyUuidB, uuid: id, hoje: HOJE, pagoEm: "2026-11-30" }),
        pagamento.registrar({ companyUuid: companyUuidB, uuid: id, hoje: HOJE, pagoEm: "2026-11-30" }),
        pagamento.desfazer({ companyUuid: companyUuidB, uuid: id }),
        alterar.execute({ companyUuid: companyUuidB, uuid: id, observacoes: "x" }),
        deletar.execute({ companyUuid: companyUuidB, uuid: id }),
        deletar.execute({ companyUuid, uuid: "lixo" }),
      ];
      for (const c of chamadas) {
        const e = await erro(c);
        expect(e.message).toBe(MSG_ALUGUEL_NAO_ENCONTRADO);
        expect(status(e)).toBe(404);
      }
      expect(await linha(id)).toMatchObject({ pago_em: null, observacoes: null, deleted_at: null });
    });
  });
});
