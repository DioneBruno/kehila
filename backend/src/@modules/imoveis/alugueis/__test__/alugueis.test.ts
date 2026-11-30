import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MSG_COMPETENCIA_FORA_CONTRATO, MSG_VENCIMENTO_MUITO_A_FRENTE } from "../aluguel.entity";
import { GerarAlugueisRepository } from "../gerarAlugueis/gerarAlugueisRepository";
import { GerarAlugueisUsecase } from "../gerarAlugueis/gerarAlugueis.usecase";

const companyUuid = "b0b30000-0000-4000-8000-000000000a01";
const companyUuidB = "b0b30000-0000-4000-8000-000000000b01";
const userUuid = "b0b30000-0000-4000-8000-0000000000f1";
const HOJE = "2026-11-30";

let gerar: GerarAlugueisUsecase;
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
    gerar = new GerarAlugueisUsecase(new GerarAlugueisRepository(new ConnectionHub({ database: dataSource })));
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
    expect(ra).toMatchObject({ competencia_txt: "2026-11-01", vencimento_txt: "2026-11-10", valor_num: 1500, multa: 3.5, juros: 1.25, desconto: 5, pago_em: null });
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
});
