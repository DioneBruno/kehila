import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ImoveisQuery } from "../imoveis.query";

const companyUuid = "b0a70000-0000-4000-8000-000000000a01";
const companyUuidB = "b0a70000-0000-4000-8000-000000000b01";
const HOJE = "2026-11-24";

let query: ImoveisQuery;
let seq = 0;
const uuid = (n: number) => `b0a70000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function pessoa(company: string, nome: string): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(`INSERT INTO imovel_pessoas (uuid, company_uuid, tipo, documento, nome) VALUES ($1, $2, 'PF', $3, $4)`, [
    id,
    company,
    String(10000000000 + seq),
    nome,
  ]);
  return id;
}

async function imovel(company: string, dono: string, identificacao: string, situacao = "alugado"): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_imoveis (uuid, company_uuid, proprietario_uuid, identificacao, tipo, finalidade, situacao)
     VALUES ($1, $2, $3, $4, 'casa', 'residencial', $5)`,
    [id, company, dono, identificacao, situacao],
  );
  return id;
}

async function contrato(
  company: string,
  imovelUuid: string,
  inquilino: string,
  o: { inicio?: string; fim: string; status?: string; indice?: string; mes?: number | null; valor?: number },
): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_contratos (uuid, company_uuid, imovel_uuid, inquilino_uuid, inicio, fim, valor_aluguel, dia_vencimento, indice_reajuste, mes_reajuste, garantia_tipo, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 10, $8, $9, 'nenhuma', $10)`,
    [id, company, imovelUuid, inquilino, o.inicio ?? "2020-01-01", o.fim, o.valor ?? 1500, o.indice ?? "IGPM", o.mes ?? null, o.status ?? "vigente"],
  );
  return id;
}

describe("Painel do módulo imóveis", () => {
  const limpar = async () => {
    for (const tabela of ["imovel_documento_versoes", "imovel_documentos", "imovel_alugueis", "imovel_contrato_eventos", "imovel_contas", "imovel_contratos", "imovel_imoveis", "imovel_pessoas"]) {
      await dataSource.query(`DELETE FROM ${tabela} WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    }
  };

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [companyUuid, "test-painel-a"],
      [companyUuidB, "test-painel-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Painel', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    query = new ImoveisQuery(new ConnectionHub({ database: dataSource }));
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    await dataSource.destroy();
  });

  test("Classifica contratos vigentes nas faixas de vencimento, ordenados por fim; encerrados ficam de fora", async () => {
    const dono = await pessoa(companyUuid, "Dona Maria");
    const inq = await pessoa(companyUuid, "Inquilino Pedro");
    const fins: [string, string][] = [
      ["Casa 1", "2026-08-01"],
      ["Casa 2", "2026-11-24"],
      ["Casa 3", "2026-12-24"],
      ["Casa 4", "2026-12-25"],
      ["Casa 5", "2027-01-23"],
      ["Casa 6", "2027-01-24"],
      ["Casa 7", "2027-02-22"],
      ["Casa 8", "2027-02-23"],
    ];
    for (const [nome, fim] of fins) await contrato(companyUuid, await imovel(companyUuid, dono, nome), inq, { fim });
    const encerrado = await imovel(companyUuid, dono, "Casa Encerrada", "livre");
    await contrato(companyUuid, encerrado, inq, { fim: "2026-01-01", status: "encerrado" });

    const painel = await query.painel(companyUuid, HOJE);

    const ident = (l: { imovelIdentificacao: string }[]) => l.map((c) => c.imovelIdentificacao);
    expect(ident(painel.vencidos)).toEqual(["Casa 1"]);
    expect(ident(painel.vence0a30)).toEqual(["Casa 2", "Casa 3"]);
    expect(ident(painel.vence31a60)).toEqual(["Casa 4", "Casa 5"]);
    expect(ident(painel.vence61a90)).toEqual(["Casa 6", "Casa 7"]);
    expect(painel.vencidos[0]).toMatchObject({
      proprietarioNome: "Dona Maria",
      inquilinoNome: "Inquilino Pedro",
      valorAluguel: 1500,
      fim: "2026-08-01",
      indiceReajuste: "IGPM",
    });
    expect(painel.vencidos[0].uuid).toEqual(expect.any(String));
  });

  test("Reajustes do mês: só índice <> nenhum, mês de hoje e início anterior ao mês de hoje", async () => {
    const dono = await pessoa(companyUuid, "Dona Maria");
    const inq = await pessoa(companyUuid, "Inquilino Pedro");
    const fim = "2030-01-01";
    await contrato(companyUuid, await imovel(companyUuid, dono, "B entra"), inq, { fim, inicio: "2025-11-10", mes: 11 });
    await contrato(companyUuid, await imovel(companyUuid, dono, "A entra"), inq, { fim, inicio: "2024-11-30", mes: 11 });
    await contrato(companyUuid, await imovel(companyUuid, dono, "Inicio no mês"), inq, { fim, inicio: "2026-11-05", mes: 11 });
    await contrato(companyUuid, await imovel(companyUuid, dono, "Sem índice"), inq, { fim, inicio: "2025-11-10", mes: 11, indice: "nenhum" });
    await contrato(companyUuid, await imovel(companyUuid, dono, "Outro mês"), inq, { fim, inicio: "2025-10-10", mes: 10 });
    await contrato(companyUuid, await imovel(companyUuid, dono, "Encerrado"), inq, { fim, inicio: "2025-11-10", mes: 11, status: "encerrado" });

    const painel = await query.painel(companyUuid, HOJE);
    expect(painel.reajustesMes.map((c) => c.imovelIdentificacao)).toEqual(["A entra", "B entra"]);
    expect(painel.reajustesMes[0].mesReajuste).toBe(11);
  });

  test("Imóveis livres: só situação livre, com proprietário, ordenados; excluídos e outra empresa ficam de fora", async () => {
    const dono = await pessoa(companyUuid, "Dona Maria");
    const donoB = await pessoa(companyUuidB, "Dono B");
    await imovel(companyUuid, dono, "Zeta", "livre");
    await imovel(companyUuid, dono, "Alfa", "livre");
    await imovel(companyUuid, dono, "Alugado", "alugado");
    await imovel(companyUuid, dono, "Reforma", "reforma");
    const apagado = await imovel(companyUuid, dono, "Apagado", "livre");
    await dataSource.query(`UPDATE imovel_imoveis SET deleted_at = now() WHERE uuid = $1`, [apagado]);
    await imovel(companyUuidB, donoB, "Livre B", "livre");

    const painel = await query.painel(companyUuid, HOJE);
    expect(painel.imoveisLivres.map((i) => i.identificacao)).toEqual(["Alfa", "Zeta"]);
    expect(painel.imoveisLivres[0]).toMatchObject({ proprietarioNome: "Dona Maria" });
    expect(painel.imoveisLivres[0].uuid).toEqual(expect.any(String));
  });

  test("Outra empresa e contratos excluídos não aparecem", async () => {
    const donoB = await pessoa(companyUuidB, "Dono B");
    const inqB = await pessoa(companyUuidB, "Inquilino B");
    await contrato(companyUuidB, await imovel(companyUuidB, donoB, "Casa B"), inqB, { fim: "2026-01-01", inicio: "2025-11-10", mes: 11 });
    const dono = await pessoa(companyUuid, "Dona Maria");
    const inq = await pessoa(companyUuid, "Inquilino Pedro");
    const c = await contrato(companyUuid, await imovel(companyUuid, dono, "Casa Apagada"), inq, { fim: "2026-01-01" });
    await dataSource.query(`UPDATE imovel_contratos SET deleted_at = now() WHERE uuid = $1`, [c]);

    const painel = await query.painel(companyUuid, HOJE);
    expect(painel).toEqual({
      vencidos: [],
      vence0a30: [],
      vence31a60: [],
      vence61a90: [],
      reajustesMes: [],
      imoveisLivres: [],
      contasVencidas: 0,
      alugueisAtrasados: { quantidade: 0, total: 0 },
      lancamentosPendentes: { mesVencimento: "2026-11-01", quantidade: 0 },
      documentosVencidos: 0,
      documentosVencendo: 0,
    });
  });

  test("Painel conta documentos vencidos e vencendo pela versão atual", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    const donoB = await pessoa(companyUuidB, "Dono B");
    const doc = async (company: string, pessoaUuid: string, validades: (string | null)[], apagado = false) => {
      const id = uuid(++seq);
      await dataSource.query(`INSERT INTO imovel_documentos (uuid, company_uuid, pessoa_uuid, nome, deleted_at) VALUES ($1, $2, $3, 'Doc', $4)`, [
        id,
        company,
        pessoaUuid,
        apagado ? new Date() : null,
      ]);
      let n = 0;
      for (const v of validades)
        await dataSource.query(
          `INSERT INTO imovel_documento_versoes (uuid, company_uuid, documento_uuid, validade, nome_arquivo, caminho, content_type, tamanho, created_at)
           VALUES ($1, $2, $3, $4, 'a.pdf', 'c', 'application/pdf', 1, $5)`,
          [uuid(++seq), company, id, v, `2026-01-0${++n} 10:00:00`],
        );
    };
    await doc(companyUuid, dono, ["2026-11-23"]); // vencido
    await doc(companyUuid, dono, ["2020-01-01", "2026-11-23"]); // versão nova vencida
    await doc(companyUuid, dono, ["2026-11-24"]); // vencendo (hoje)
    await doc(companyUuid, dono, ["2026-12-23"]); // vencendo (hoje+29)
    await doc(companyUuid, dono, ["2026-12-24"]); // em dia
    await doc(companyUuid, dono, [null]); // sem validade
    await doc(companyUuid, dono, ["2020-01-01", "2030-01-01"]); // antiga vencida, nova em dia
    await doc(companyUuid, dono, ["2020-01-01"], true); // excluído
    await doc(companyUuidB, donoB, ["2020-01-01"]); // outra empresa

    const painel = await query.painel(companyUuid, HOJE);
    expect(painel.documentosVencidos).toBe(2);
    expect(painel.documentosVencendo).toBe(2);
  });

  test("Painel conta contas vencidas da empresa", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    const donoB = await pessoa(companyUuidB, "Dono B");
    const ins = (company: string, proprietario: string, vencimento: string, pago: boolean, apagada = false) =>
      dataSource.query(
        `INSERT INTO imovel_contas (uuid, company_uuid, tipo, categoria, proprietario_uuid, vencimento, valor, pago_em, valor_pago, deleted_at)
         VALUES ($1, $2, 'encargo', 'iptu', $3, $4, 100, $5, $6, $7)`,
        [uuid(++seq), company, proprietario, vencimento, pago ? "2026-11-01" : null, pago ? 100 : null, apagada ? new Date() : null],
      );
    await ins(companyUuid, dono, "2026-11-23", false);
    await ins(companyUuid, dono, "2026-01-01", false);
    await ins(companyUuid, dono, "2026-11-24", false);
    await ins(companyUuid, dono, "2026-11-01", true);
    await ins(companyUuid, dono, "2026-11-01", false, true);
    await ins(companyUuidB, donoB, "2026-11-01", false);
    const painel = await query.painel(companyUuid, HOJE);
    expect(painel.contasVencidas).toBe(2);
  });

  async function contratoModo(company: string, inq: string, im: string, modo: string, inicio = "2020-01-01"): Promise<string> {
    const id = uuid(++seq);
    await dataSource.query(
      `INSERT INTO imovel_contratos (uuid, company_uuid, imovel_uuid, inquilino_uuid, inicio, fim, valor_aluguel, dia_vencimento, indice_reajuste, garantia_tipo, status, vencimento_competencia)
       VALUES ($1, $2, $3, $4, $5, '2030-01-01', 1500, 10, 'IGPM', 'nenhuma', 'vigente', $6)`,
      [id, company, im, inq, inicio, modo],
    );
    return id;
  }

  const lancamento = (contratoUuid: string, company: string, competencia: string, vencimento: string, pago = false, apagado = false) =>
    dataSource.query(
      `INSERT INTO imovel_alugueis (uuid, company_uuid, contrato_uuid, competencia, vencimento, valor, multa_atraso_pct, juros_mes_pct, pago_em, valor_pago, deleted_at)
       VALUES ($1, $2, $3, $4, $5, 1000, 2, 1, $6, $7, $8)`,
      [uuid(++seq), company, contratoUuid, competencia, vencimento, pago ? "2026-11-01" : null, pago ? 1000 : null, apagado ? new Date() : null],
    );

  test("alugueisAtrasados conta só não pagos vencidos, soma valor e ignora excluídos e outra empresa", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    const inq = await pessoa(companyUuid, "Inq");
    const c = await contratoModo(companyUuid, inq, await imovel(companyUuid, dono, "Casa"), "mesmo_mes");
    await lancamento(c, companyUuid, "2026-08-01", "2026-08-10");
    await lancamento(c, companyUuid, "2026-09-01", "2026-09-10");
    await lancamento(c, companyUuid, "2026-10-01", "2026-10-10", true);
    await lancamento(c, companyUuid, "2026-12-01", "2026-12-10");
    await lancamento(c, companyUuid, "2026-07-01", "2026-07-10", false, true);
    await lancamento(c, companyUuid, "2026-11-01", "2026-11-24");
    const donoB = await pessoa(companyUuidB, "Dono B");
    const inqB = await pessoa(companyUuidB, "Inq B");
    const cb = await contratoModo(companyUuidB, inqB, await imovel(companyUuidB, donoB, "Casa B"), "mesmo_mes");
    await lancamento(cb, companyUuidB, "2026-08-01", "2026-08-10");

    const painel = await query.painel(companyUuid, HOJE);
    expect(painel.alugueisAtrasados).toEqual({ quantidade: 2, total: 2000 });
  });

  test("lancamentosPendentes conta contrato mesmo_mes sem 2026-11 e mes_seguinte sem 2026-10, ignorando quem já tem", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    const inq = await pessoa(companyUuid, "Inq");
    const novo = (nome: string) => imovel(companyUuid, dono, nome);
    await contratoModo(companyUuid, inq, await novo("Mesmo sem"), "mesmo_mes");
    const mesmoCom = await contratoModo(companyUuid, inq, await novo("Mesmo com"), "mesmo_mes");
    await lancamento(mesmoCom, companyUuid, "2026-11-01", "2026-11-10");
    await contratoModo(companyUuid, inq, await novo("Seguinte sem"), "mes_seguinte");
    const seguinteCom = await contratoModo(companyUuid, inq, await novo("Seguinte com"), "mes_seguinte");
    await lancamento(seguinteCom, companyUuid, "2026-10-01", "2026-11-10");
    const seguinteApagado = await contratoModo(companyUuid, inq, await novo("Seguinte apagado"), "mes_seguinte");
    await lancamento(seguinteApagado, companyUuid, "2026-10-01", "2026-11-10", false, true);
    await contratoModo(companyUuid, inq, await novo("Começa depois"), "mesmo_mes", "2026-12-01");
    await contratoModo(companyUuid, inq, await novo("Seguinte começa em nov"), "mes_seguinte", "2026-11-01");

    const painel = await query.painel(companyUuid, HOJE);
    expect(painel.lancamentosPendentes).toEqual({ mesVencimento: "2026-11-01", quantidade: 3 });
  });

  test("reajustesMes esconde contrato reajustado em 2026-11 e mostra o não reajustado", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    const inq = await pessoa(companyUuid, "Inq");
    const fim = "2030-01-01";
    const reajustado = await contrato(companyUuid, await imovel(companyUuid, dono, "Reajustado"), inq, { fim, inicio: "2024-11-10", mes: 11 });
    await contrato(companyUuid, await imovel(companyUuid, dono, "Pendente"), inq, { fim, inicio: "2024-11-10", mes: 11 });
    const antigo = await contrato(companyUuid, await imovel(companyUuid, dono, "Reajuste antigo"), inq, { fim, inicio: "2024-11-10", mes: 11 });
    const evento = (contratoUuid: string, data: string, apagado = false) =>
      dataSource.query(
        `INSERT INTO imovel_contrato_eventos (uuid, company_uuid, contrato_uuid, tipo, data, descricao, deleted_at) VALUES ($1, $2, $3, 'reajuste', $4, 'Reajuste', $5)`,
        [uuid(++seq), companyUuid, contratoUuid, data, apagado ? new Date() : null],
      );
    await evento(reajustado, "2026-11-05");
    await evento(antigo, "2025-11-30");
    const limite = await contrato(companyUuid, await imovel(companyUuid, dono, "Limite"), inq, { fim, inicio: "2024-11-10", mes: 11 });
    await evento(limite, "2025-12-01");
    const apagadoC = await contrato(companyUuid, await imovel(companyUuid, dono, "Evento apagado"), inq, { fim, inicio: "2024-11-10", mes: 11 });
    await evento(apagadoC, "2026-11-05", true);

    const painel = await query.painel(companyUuid, HOJE);
    expect(painel.reajustesMes.map((c) => c.imovelIdentificacao)).toEqual(["Evento apagado", "Pendente", "Reajuste antigo"]);
  });
});
