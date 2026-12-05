import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ImoveisQuery } from "../imoveis.query";

const companyUuid = "b0b60000-0000-4000-8000-000000000a01";
const companyUuidB = "b0b60000-0000-4000-8000-000000000b01";
const userUuid = "b0b60000-0000-4000-8000-0000000000f1";
const HOJE = "2026-11-30";

let query: ImoveisQuery;
let seq = 0;
const uuid = (n: number) => `b0b60000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function pessoa(company: string, nome: string): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_pessoas (uuid, company_uuid, tipo, documento, nome, eh_proprietario, eh_inquilino) VALUES ($1, $2, 'PF', $3, $4, true, true)`,
    [id, company, String(60000000000 + seq), nome],
  );
  return id;
}

type Cenario = { dono: string; inquilino: string; imovel: string; contrato: string };

async function cenario(company: string, nomes: { dono?: string; inquilino?: string; imovel?: string; numero?: string } = {}): Promise<Cenario> {
  const dono = await pessoa(company, nomes.dono ?? "Dono");
  const inquilino = await pessoa(company, nomes.inquilino ?? "Inquilino");
  const imovel = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_imoveis (uuid, company_uuid, proprietario_uuid, identificacao, tipo, finalidade, situacao)
     VALUES ($1, $2, $3, $4, 'casa', 'residencial', 'alugado')`,
    [imovel, company, dono, nomes.imovel ?? `Casa ${seq}`],
  );
  const contrato = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_contratos (uuid, company_uuid, imovel_uuid, inquilino_uuid, inicio, fim, valor_aluguel, dia_vencimento, indice_reajuste, garantia_tipo, status, numero)
     VALUES ($1, $2, $3, $4, '2020-01-01', '2030-01-01', 1500, 10, 'IGPM', 'nenhuma', 'vigente', $5)`,
    [contrato, company, imovel, inquilino, nomes.numero ?? null],
  );
  return { dono, inquilino, imovel, contrato };
}

type Lanc = {
  competencia: string;
  vencimento: string;
  valor?: number;
  desconto?: number | null;
  pagoEm?: string;
  valorPago?: number;
  apagado?: boolean;
};

async function lancamento(company: string, contrato: string, l: Lanc): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_alugueis (uuid, company_uuid, contrato_uuid, competencia, vencimento, valor, multa_atraso_pct, juros_mes_pct, desconto_pontualidade_pct, pago_em, valor_pago, criado_por_uuid, deleted_at)
     VALUES ($1, $2, $3, $4, $5, $6, 2, 1, $7, $8, $9, $10, $11)`,
    [
      id,
      company,
      contrato,
      l.competencia,
      l.vencimento,
      l.valor ?? 1500,
      l.desconto === undefined ? null : l.desconto,
      l.pagoEm ?? null,
      l.valorPago ?? null,
      userUuid,
      l.apagado ? new Date() : null,
    ],
  );
  return id;
}

const pag = { pagina: 1, porPagina: 50 };

async function financeiro(
  company: string,
  aluguel: string,
  o: { link?: string; apagada?: boolean } = {},
): Promise<{ cobranca: string; pagamento: string }> {
  const cobranca = uuid(++seq);
  const pagamento = uuid(++seq);
  await dataSource.query(
    `INSERT INTO financeiro_cobrancas (uuid, company_uuid, user_uuid, origem_tipo, origem_uuid, pagador_nome, pagador_documento, valor, deleted_at)
     VALUES ($1, $2, $3, 'imovelAluguel', $4, 'Inquilino', '88247744317', 1500, $5)`,
    [cobranca, company, userUuid, aluguel, o.apagada ? new Date() : null],
  );
  await dataSource.query(
    `INSERT INTO financeiro_pagamentos (uuid, company_uuid, user_uuid, cobanca_uuid, forma_pagamento, vencimento, valor, status, link_boleto)
     VALUES ($1, $2, $3, $4, 'boleto', '2026-12-10', 1500, 'pendente', $5)`,
    [pagamento, company, userUuid, cobranca, o.link ?? null],
  );
  return { cobranca, pagamento };
}

describe("Leituras de aluguéis", () => {
  const limpar = async () => {
    await dataSource.query(`DELETE FROM financeiro_pagamentos WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    await dataSource.query(`DELETE FROM financeiro_cobrancas WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    for (const tabela of ["imovel_alugueis", "imovel_contrato_eventos", "imovel_contratos", "imovel_imoveis", "imovel_pessoas"]) {
      await dataSource.query(`DELETE FROM ${tabela} WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    }
  };

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [companyUuid, "test-alq-query-a"],
      [companyUuidB, "test-alq-query-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Aluguel Query', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Usuário Teste Aluguel Query') ON CONFLICT DO NOTHING`, [userUuid]);
    query = new ImoveisQuery(new ConnectionHub({ database: dataSource }));
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = $1`, [userUuid]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    await dataSource.destroy();
  });

  test("situação: vencimento 2026-11-29 aberto = atrasado; 2026-11-30 = a_vencer; pago = pago", async () => {
    const c = await cenario(companyUuid);
    await lancamento(companyUuid, c.contrato, { competencia: "2026-09-01", vencimento: "2026-11-29" });
    await lancamento(companyUuid, c.contrato, { competencia: "2026-10-01", vencimento: "2026-11-30" });
    await lancamento(companyUuid, c.contrato, { competencia: "2026-08-01", vencimento: "2026-08-10", pagoEm: "2026-08-09", valorPago: 1500 });

    const { data } = await query.listarAlugueis(companyUuid, pag, HOJE);
    expect(data.map((a) => [a.vencimento, a.situacao])).toEqual([
      ["2026-08-10", "pago"],
      ["2026-11-29", "atrasado"],
      ["2026-11-30", "a_vencer"],
    ]);
    expect(data[1].diasAtraso).toBe(1);
    expect(data[0].diasAtraso).toBe(0);
  });

  test("ordem 'recentes' lista pela competência decrescente (padrão continua pelo vencimento crescente)", async () => {
    const c = await cenario(companyUuid);
    await lancamento(companyUuid, c.contrato, { competencia: "2026-09-01", vencimento: "2026-09-10" });
    await lancamento(companyUuid, c.contrato, { competencia: "2026-11-01", vencimento: "2026-11-10" });
    await lancamento(companyUuid, c.contrato, { competencia: "2026-10-01", vencimento: "2026-10-10" });
    const comp = async (f: object) => (await query.listarAlugueis(companyUuid, { ...pag, ...f }, HOJE)).data.map((a) => a.competencia);
    expect(await comp({ ordem: "recentes" })).toEqual(["2026-11-01", "2026-10-01", "2026-09-01"]);
    expect(await comp({})).toEqual(["2026-09-01", "2026-10-01", "2026-11-01"]);
    const p1 = await query.listarAlugueis(companyUuid, { pagina: 1, porPagina: 2, ordem: "recentes" }, HOJE);
    expect(p1.data.map((a) => a.competencia)).toEqual(["2026-11-01", "2026-10-01"]);
  });

  test("valorAtualizado de atrasado de 25 dias = 1542.5; de pago = valor_pago; de a_vencer com desconto = valor − desconto", async () => {
    const c = await cenario(companyUuid);
    const atrasado = await lancamento(companyUuid, c.contrato, { competencia: "2026-10-01", vencimento: "2026-11-05" });
    const pago = await lancamento(companyUuid, c.contrato, {
      competencia: "2026-09-01",
      vencimento: "2026-09-05",
      pagoEm: "2026-09-05",
      valorPago: 1480,
    });
    const aVencer = await lancamento(companyUuid, c.contrato, { competencia: "2026-11-01", vencimento: "2026-12-05", desconto: 10 });

    const a = await query.buscarAluguel(companyUuid, atrasado, HOJE);
    expect(a).toMatchObject({
      situacao: "atrasado",
      diasAtraso: 25,
      valorAtualizado: 1542.5,
      valor: 1500,
      contratoUuid: c.contrato,
      inquilinoUuid: c.inquilino,
    });
    expect((await query.buscarAluguel(companyUuid, pago, HOJE))?.valorAtualizado).toBe(1480);
    expect(await query.buscarAluguel(companyUuid, aVencer, HOJE)).toMatchObject({ valorAtualizado: 1350, diasAtraso: 0, situacao: "a_vencer" });
  });

  test("financeiro do aluguel: boleto emitido traz o link; cobrança excluída = null; baixa do financeiro = pagoPeloFinanceiro", async () => {
    const c = await cenario(companyUuid);
    const comBoleto = await lancamento(companyUuid, c.contrato, { competencia: "2026-11-01", vencimento: "2026-12-10" });
    const excluido = await lancamento(companyUuid, c.contrato, { competencia: "2026-10-01", vencimento: "2026-11-10" });
    const pago = await lancamento(companyUuid, c.contrato, {
      competencia: "2026-09-01",
      vencimento: "2026-09-10",
      pagoEm: "2026-09-10",
      valorPago: 1500,
    });
    const f = await financeiro(companyUuid, comBoleto, { link: "https://asaas/boleto/1" });
    await financeiro(companyUuid, excluido, { apagada: true });
    const fp = await financeiro(companyUuid, pago);
    await dataSource.query(`UPDATE financeiro_pagamentos SET status = 'pago' WHERE uuid = $1`, [fp.pagamento]);
    await dataSource.query(`UPDATE imovel_alugueis SET financeiro_pagamento_uuid = $1 WHERE uuid = $2`, [fp.pagamento, pago]);

    expect(await query.buscarAluguel(companyUuid, comBoleto, HOJE)).toMatchObject({
      financeiro: {
        cobrancaUuid: f.cobranca,
        pagamentoUuid: f.pagamento,
        status: "pendente",
        linkBoleto: "https://asaas/boleto/1",
        vencimento: "2026-12-10",
      },
      pagoPeloFinanceiro: false,
    });
    expect((await query.buscarAluguel(companyUuid, excluido, HOJE))?.financeiro).toBeNull();
    expect(await query.buscarAluguel(companyUuid, pago, HOJE)).toMatchObject({ pagoPeloFinanceiro: true, financeiro: { status: "pago" } });
    const { data } = await query.listarAlugueis(companyUuid, pag, HOJE);
    expect(data.find((a) => a.uuid === comBoleto)?.financeiro?.linkBoleto).toBe("https://asaas/boleto/1");
  });

  test("filtros situacao, competencia, inquilino, imóvel, proprietário, período e busca; meta com os quatro totais", async () => {
    const x = await cenario(companyUuid, { dono: "Dono X", inquilino: "Maria Souza", imovel: "Apto 100%", numero: "CT-77" });
    const y = await cenario(companyUuid, { dono: "Dono Y", inquilino: "João Lima", imovel: "Casa Verde" });
    await lancamento(companyUuid, x.contrato, { competencia: "2026-10-01", vencimento: "2026-11-05" });
    await lancamento(companyUuid, x.contrato, { competencia: "2026-09-01", vencimento: "2026-09-05", pagoEm: "2026-09-05", valorPago: 1480 });
    await lancamento(companyUuid, y.contrato, { competencia: "2026-11-01", vencimento: "2026-12-05", valor: 2000 });

    const ids = async (f: object) =>
      (await query.listarAlugueis(companyUuid, { ...pag, ...f }, HOJE)).data.map((a) => a.contratoUuid + a.competencia);
    const todos = await query.listarAlugueis(companyUuid, pag, HOJE);
    expect(todos.total).toBe(3);
    expect(todos.totalValor).toBe(5000);
    expect(todos.totalPago).toBe(1480);
    expect(todos.totalAtualizadoEmAberto).toBe(1542.5 + 2000);

    expect(await ids({ situacao: "atrasado" })).toEqual([x.contrato + "2026-10-01"]);
    expect(await ids({ situacao: "pago" })).toEqual([x.contrato + "2026-09-01"]);
    expect(await ids({ situacao: "a_vencer" })).toEqual([y.contrato + "2026-11-01"]);
    expect(await ids({ competencia: "2026-11" })).toEqual([y.contrato + "2026-11-01"]);
    expect(await ids({ inquilinoUuid: y.inquilino })).toEqual([y.contrato + "2026-11-01"]);
    expect(await ids({ imovelUuid: x.imovel })).toHaveLength(2);
    expect(await ids({ proprietarioUuid: y.dono })).toHaveLength(1);
    expect(await ids({ contratoUuid: x.contrato })).toHaveLength(2);
    expect(await ids({ vencimentoDe: "2026-10-01", vencimentoAte: "2026-11-30" })).toEqual([x.contrato + "2026-10-01"]);
    expect(await ids({ busca: "maria" })).toHaveLength(2);
    expect(await ids({ busca: "verde" })).toHaveLength(1);
    expect(await ids({ busca: "ct-77" })).toHaveLength(2);
    expect(await ids({ busca: "100%" })).toHaveLength(2);
    expect(await ids({ busca: "%" })).toHaveLength(2);

    const filtrado = await query.listarAlugueis(companyUuid, { ...pag, inquilinoUuid: x.inquilino }, HOJE);
    expect(filtrado).toMatchObject({ total: 2, totalValor: 3000, totalPago: 1480, totalAtualizadoEmAberto: 1542.5 });
    const pagina = await query.listarAlugueis(companyUuid, { pagina: 2, porPagina: 2 }, HOJE);
    expect(pagina.data).toHaveLength(1);
    expect(pagina.total).toBe(3);
    expect(pagina.totalAtualizadoEmAberto).toBe(1542.5 + 2000);
  });

  test("outra empresa e excluídos não aparecem", async () => {
    const c = await cenario(companyUuid);
    const b = await cenario(companyUuidB);
    await lancamento(companyUuid, c.contrato, { competencia: "2026-10-01", vencimento: "2026-11-05" });
    const apagado = await lancamento(companyUuid, c.contrato, { competencia: "2026-09-01", vencimento: "2026-09-05", apagado: true });
    const deB = await lancamento(companyUuidB, b.contrato, { competencia: "2026-10-01", vencimento: "2026-11-05" });

    const r = await query.listarAlugueis(companyUuid, pag, HOJE);
    expect(r.total).toBe(1);
    expect(r.totalValor).toBe(1500);
    expect(await query.buscarAluguel(companyUuid, apagado, HOJE)).toBeNull();
    expect(await query.buscarAluguel(companyUuid, deB, HOJE)).toBeNull();
    expect(await query.alugueisAtrasados(companyUuid, HOJE, {})).toHaveLength(1);
  });

  test("atrasados agrupa dois lançamentos do mesmo inquilino com somas e vencimento mais antigo", async () => {
    const a = await cenario(companyUuid, { inquilino: "Zé", imovel: "Casa A" });
    const outro = await cenario(companyUuid, { inquilino: "Ana", imovel: "Casa B" });
    await lancamento(companyUuid, a.contrato, { competencia: "2026-10-01", vencimento: "2026-11-05" });
    await lancamento(companyUuid, a.contrato, { competencia: "2026-09-01", vencimento: "2026-10-05", valor: 1000 });
    await lancamento(companyUuid, a.contrato, { competencia: "2026-11-01", vencimento: "2026-12-05" });
    await lancamento(companyUuid, outro.contrato, { competencia: "2026-10-01", vencimento: "2026-11-20", valor: 800 });
    await lancamento(companyUuid, outro.contrato, { competencia: "2026-09-01", vencimento: "2026-10-01", pagoEm: "2026-10-01", valorPago: 800 });

    const r = await query.alugueisAtrasados(companyUuid, HOJE, {});
    expect(r).toHaveLength(2);
    // Zé: 1000 vencido há 56 dias (+2% +56/30%) e 1500 vencido há 25 dias (1542.5)
    expect(r[0]).toMatchObject({ inquilinoNome: "Zé", imoveis: ["Casa A"], quantidade: 2, somaValor: 2500, vencimentoMaisAntigo: "2026-10-05" });
    expect(r[0].somaAtualizado).toBe(1000 + 20 + 18.67 + 1542.5);
    expect(r[1]).toMatchObject({ inquilinoNome: "Ana", quantidade: 1, somaValor: 800, vencimentoMaisAntigo: "2026-11-20" });
    expect(await query.alugueisAtrasados(companyUuid, HOJE, { imovelUuid: outro.imovel })).toHaveLength(1);
    expect(await query.alugueisAtrasados(companyUuid, HOJE, { proprietarioUuid: a.dono })).toHaveLength(1);
  });

  test("eventos do contrato trazem percentual no reajuste e null nos outros", async () => {
    const c = await cenario(companyUuid);
    await dataSource.query(
      `INSERT INTO imovel_contrato_eventos (uuid, company_uuid, contrato_uuid, tipo, data, descricao, valor_anterior, valor_novo, percentual)
       VALUES ($1, $2, $3, 'reajuste', '2026-11-01', 'Reajuste', 1500, 1590, 6), ($4, $2, $3, 'aditivo', '2026-10-01', 'Aditivo', NULL, NULL, NULL)`,
      [uuid(++seq), companyUuid, c.contrato, uuid(++seq)],
    );
    const eventos = await query.listarEventosContrato(companyUuid, c.contrato);
    expect(eventos?.map((e) => [e.tipo, e.percentual])).toEqual([
      ["reajuste", 6],
      ["aditivo", null],
    ]);
  });
});
