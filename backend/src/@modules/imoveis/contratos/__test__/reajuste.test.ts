import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { GerarAlugueisRepository } from "../../alugueis/gerarAlugueis/gerarAlugueisRepository";
import { GerarAlugueisUsecase } from "../../alugueis/gerarAlugueis/gerarAlugueis.usecase";
import { MSG_REAJUSTE_FUTURO } from "../../alugueis/aluguel.entity";
import { MSG_CONTRATO_NAO_ENCONTRADO, MSG_CONTRATO_NAO_VIGENTE } from "../contrato.entity";
import { AplicarReajusteRepository } from "../aplicarReajuste/aplicarReajusteRepository";
import { AplicarReajusteUsecase } from "../aplicarReajuste/aplicarReajuste.usecase";
import { RegistrarEventoContratoRepository } from "../registrarEventoContrato/registrarEventoContratoRepository";
import { MSG_EVENTO_REAJUSTE_ROTA, RegistrarEventoContratoUsecase } from "../registrarEventoContrato/registrarEventoContrato.usecase";

const companyUuid = "b0c50000-0000-4000-8000-000000000a01";
const companyUuidB = "b0c50000-0000-4000-8000-000000000b01";
const userUuid = "b0c50000-0000-4000-8000-0000000000f1";
const HOJE = "2026-11-30";

let reajustar: AplicarReajusteUsecase;
let registrar: RegistrarEventoContratoUsecase;
let gerar: GerarAlugueisUsecase;
let seq = 0;
const uuid = (n: number) => `b0c50000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function contrato(company: string, o: { status?: string; inicio?: string; valor?: number } = {}): Promise<string> {
  const dono = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_pessoas (uuid, company_uuid, tipo, documento, nome, eh_proprietario) VALUES ($1, $2, 'PF', $3, 'Dono', true)`,
    [dono, company, String(40000000000 + seq)],
  );
  const inquilino = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_pessoas (uuid, company_uuid, tipo, documento, nome, eh_inquilino) VALUES ($1, $2, 'PF', $3, 'Inquilino', true)`,
    [inquilino, company, String(40000000000 + seq)],
  );
  const imovel = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_imoveis (uuid, company_uuid, proprietario_uuid, identificacao, tipo, finalidade, situacao)
     VALUES ($1, $2, $3, $4, 'casa', 'residencial', 'alugado')`,
    [imovel, company, dono, `Casa ${seq}`],
  );
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_contratos (uuid, company_uuid, imovel_uuid, inquilino_uuid, inicio, fim, valor_aluguel, dia_vencimento, indice_reajuste, garantia_tipo,
       status, vencimento_competencia, multa_atraso_pct, juros_mes_pct)
     VALUES ($1, $2, $3, $4, $5, '2030-01-01', $6, 10, 'IGPM', 'nenhuma', $7, 'mesmo_mes', 2, 1)`,
    [id, company, imovel, inquilino, o.inicio ?? "2025-11-10", o.valor ?? 1500, o.status ?? "vigente"],
  );
  return id;
}

async function lancamento(company: string, contratoUuid: string, competencia: string, valor: number, pago = false) {
  await dataSource.query(
    `INSERT INTO imovel_alugueis (uuid, company_uuid, contrato_uuid, competencia, vencimento, valor, multa_atraso_pct, juros_mes_pct, pago_em, valor_pago)
     VALUES ($1, $2, $3, $4, $4, $5, 2, 1, $6, $7)`,
    [uuid(++seq), company, contratoUuid, competencia, valor, pago ? competencia : null, pago ? valor : null],
  );
}

const linhaContrato = async (id: string) =>
  (await dataSource.query(`SELECT valor_aluguel::float8 AS valor, mes_reajuste FROM imovel_contratos WHERE uuid = $1`, [id]))[0];
const valores = async (id: string) =>
  (
    await dataSource.query(
      `SELECT competencia::text AS c, valor::float8 AS valor FROM imovel_alugueis WHERE contrato_uuid = $1 ORDER BY competencia`,
      [id],
    )
  ).map((r: any) => [r.c, r.valor]);
const eventos = (id: string) =>
  dataSource.query(
    `SELECT tipo, data::text AS data, descricao, valor_anterior::float8 AS anterior, valor_novo::float8 AS novo, percentual::float8 AS percentual, criado_por_uuid
     FROM imovel_contrato_eventos WHERE contrato_uuid = $1 ORDER BY created_at`,
    [id],
  );

async function erro(p: Promise<unknown>) {
  try {
    await p;
  } catch (e: any) {
    return e;
  }
  throw new Error("não lançou");
}

describe("Reajuste do contrato", () => {
  const limpar = async () => {
    for (const tabela of ["imovel_alugueis", "imovel_contrato_eventos", "imovel_contratos", "imovel_imoveis", "imovel_pessoas"]) {
      await dataSource.query(`DELETE FROM ${tabela} WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    }
  };

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [companyUuid, "test-reajuste-a"],
      [companyUuidB, "test-reajuste-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Reajuste', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Usuário Teste Reajuste') ON CONFLICT DO NOTHING`, [userUuid]);
    const hub = new ConnectionHub({ database: dataSource });
    reajustar = new AplicarReajusteUsecase(new AplicarReajusteRepository(hub));
    registrar = new RegistrarEventoContratoUsecase(new RegistrarEventoContratoRepository(hub));
    gerar = new GerarAlugueisUsecase(new GerarAlugueisRepository(hub));
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = $1`, [userUuid]);
    await dataSource.destroy();
  });

  const aplicar = (contratoUuid: string, percentual: unknown, data: unknown, extra: object = {}) =>
    reajustar.execute({ companyUuid, userUuid, hoje: HOJE, contratoUuid, percentual, data, ...extra });

  test("reajuste 4.32% em 2026-11-10: contrato 1564.8, mes_reajuste 11, evento com percentual e descrição 'Reajuste anual IGPM 4,32%'", async () => {
    const c = await contrato(companyUuid);
    const r = await aplicar(c, 4.32, "2026-11-10");
    expect(r).toMatchObject({ valorAnterior: 1500, valorNovo: 1564.8, lancamentosAtualizados: 0 });
    expect(await linhaContrato(c)).toEqual({ valor: 1564.8, mes_reajuste: 11 });
    expect(await eventos(c)).toEqual([
      {
        tipo: "reajuste",
        data: "2026-11-10",
        descricao: "Reajuste anual IGPM 4,32%",
        anterior: 1500,
        novo: 1564.8,
        percentual: 4.32,
        criado_por_uuid: userUuid,
      },
    ]);
  });

  test("descrição informada é respeitada; índice nenhum e percentual inteiro: 'Reajuste 5%'", async () => {
    const c = await contrato(companyUuid);
    await aplicar(c, 5, "2026-11-10", { descricao: "  Acordo  " });
    expect((await eventos(c))[0].descricao).toBe("Acordo");
    const c2 = await contrato(companyUuid);
    await dataSource.query(`UPDATE imovel_contratos SET indice_reajuste = 'nenhum' WHERE uuid = $1`, [c2]);
    await aplicar(c2, "5", "2026-11-10");
    expect((await eventos(c2))[0].descricao).toBe("Reajuste 5%");
  });

  test("aplica o percentual só aos abertos a partir do mês de efeito", async () => {
    const c = await contrato(companyUuid);
    await lancamento(companyUuid, c, "2026-10-01", 1500);
    await lancamento(companyUuid, c, "2026-11-01", 1500, true);
    await lancamento(companyUuid, c, "2026-12-01", 750);
    const r = await aplicar(c, 4.32, "2026-11-10");
    expect(r.lancamentosAtualizados).toBe(1);
    expect(await valores(c)).toEqual([
      ["2026-10-01", 1500],
      ["2026-11-01", 1500],
      ["2026-12-01", 782.4],
    ]);
  });

  test("não altera lançamentos de outro contrato nem excluídos", async () => {
    const c = await contrato(companyUuid);
    const outro = await contrato(companyUuid);
    await lancamento(companyUuid, c, "2026-12-01", 1000);
    await lancamento(companyUuid, outro, "2026-12-01", 1000);
    await dataSource.query(`UPDATE imovel_alugueis SET deleted_at = now() WHERE contrato_uuid = $1`, [c]);
    await lancamento(companyUuid, c, "2027-01-01", 1000);
    const r = await aplicar(c, 10, "2026-11-10");
    expect(r.lancamentosAtualizados).toBe(1);
    expect(await valores(outro)).toEqual([["2026-12-01", 1000]]);
  });

  test("arredondamento exato: contrato e lançamento aberto de 1007.00 a 3.5% terminam em 1042.25", async () => {
    const c = await contrato(companyUuid, { valor: 1007 });
    await lancamento(companyUuid, c, "2026-12-01", 1007);
    const r = await aplicar(c, 3.5, "2026-11-10");
    expect(r.valorNovo).toBe(1042.25);
    expect((await linhaContrato(c)).valor).toBe(1042.25);
    expect(await valores(c)).toEqual([["2026-12-01", 1042.25]]);
  });

  test("percentual negativo -1.5 -> 1477.5", async () => {
    const c = await contrato(companyUuid);
    const r = await aplicar(c, -1.5, "2026-11-10");
    expect(r.valorNovo).toBe(1477.5);
    expect((await linhaContrato(c)).valor).toBe(1477.5);
    expect((await eventos(c))[0].descricao).toBe("Reajuste anual IGPM -1,5%");
  });

  test("percentual fora de -20..100 -> 400 e nada muda", async () => {
    const c = await contrato(companyUuid);
    expect((await erro(aplicar(c, 100.01, "2026-11-10"))).statusCode).toBe(400);
    expect((await erro(aplicar(c, "abc", "2026-11-10"))).statusCode).toBe(400);
    expect((await linhaContrato(c)).valor).toBe(1500);
  });

  test("data inválida -> 400", async () => {
    const c = await contrato(companyUuid);
    expect((await erro(aplicar(c, 5, "2026-02-30"))).statusCode).toBe(400);
    expect((await erro(aplicar(c, 5, undefined))).statusCode).toBe(400);
  });

  test("data 2026-12-01 -> 400 MSG_REAJUSTE_FUTURO; 2026-11-30 é aceita", async () => {
    const c = await contrato(companyUuid);
    const e = await erro(aplicar(c, 5, "2026-12-01"));
    expect(e.statusCode).toBe(400);
    expect(e.message).toBe(MSG_REAJUSTE_FUTURO);
    await expect(aplicar(c, 5, "2026-11-30")).resolves.toBeDefined();
  });

  test("antes de completar um ano do início -> 409", async () => {
    const c = await contrato(companyUuid, { inicio: "2026-03-10" });
    const e = await erro(aplicar(c, 5, "2026-11-10"));
    expect(e.statusCode).toBe(409);
    expect(e.message).toBe("Reajuste só é permitido a partir de 03/2027");
  });

  test("segundo reajuste em 2027-10 -> 409 'Reajuste só é permitido a partir de 11/2027'", async () => {
    const c = await contrato(companyUuid);
    await aplicar(c, 4, "2026-11-10");
    const e = await erro(reajustar.execute({ companyUuid, hoje: "2027-10-15", contratoUuid: c, percentual: 4, data: "2027-10-10" }));
    expect(e.statusCode).toBe(409);
    expect(e.message).toBe("Reajuste só é permitido a partir de 11/2027");
    await expect(reajustar.execute({ companyUuid, hoje: "2027-11-15", contratoUuid: c, percentual: 4, data: "2027-11-01" })).resolves.toBeDefined();
  });

  test("reajuste excluído não conta para a trava", async () => {
    const c = await contrato(companyUuid);
    await aplicar(c, 4, "2026-11-10");
    await dataSource.query(`UPDATE imovel_contrato_eventos SET deleted_at = now() WHERE contrato_uuid = $1`, [c]);
    await expect(reajustar.execute({ companyUuid, hoje: "2027-01-15", contratoUuid: c, percentual: 4, data: "2027-01-10" })).resolves.toBeDefined();
  });

  test("aditivo com valor novo não conta para a trava", async () => {
    const c = await contrato(companyUuid);
    await registrar.execute({ companyUuid, contratoUuid: c, tipo: "aditivo", data: "2026-05-10", descricao: "Aditivo", valorNovo: 1600 });
    const r = await aplicar(c, 10, "2026-11-10");
    expect(r).toMatchObject({ valorAnterior: 1600, valorNovo: 1760 });
  });

  test("contrato encerrado -> 409 MSG_CONTRATO_NAO_VIGENTE", async () => {
    const c = await contrato(companyUuid, { status: "encerrado" });
    const e = await erro(aplicar(c, 5, "2026-11-10"));
    expect(e.statusCode).toBe(409);
    expect(e.message).toBe(MSG_CONTRATO_NAO_VIGENTE);
  });

  test("contrato de outra empresa -> 404", async () => {
    const c = await contrato(companyUuidB);
    const e = await erro(aplicar(c, 5, "2026-11-10"));
    expect(e.statusCode).toBe(404);
    expect(e.message).toBe(MSG_CONTRATO_NAO_ENCONTRADO);
    expect((await linhaContrato(c)).valor).toBe(1500);
  });

  test("não reajusta lançamentos de outra empresa mesmo com contrato_uuid igual", async () => {
    const c = await contrato(companyUuid);
    await lancamento(companyUuid, c, "2026-12-01", 1000);
    await aplicar(c, 10, "2026-11-10");
    expect(await valores(c)).toEqual([["2026-12-01", 1100]]);
  });

  test("lançamentos gerados pelo usecase de geração também são reajustados", async () => {
    const c = await contrato(companyUuid);
    await gerar.porContrato({ companyUuid, hoje: HOJE, contratoUuid: c, competencia: "2026-12" });
    const r = await aplicar(c, 10, "2026-11-10");
    expect(r.lancamentosAtualizados).toBe(1);
    expect(await valores(c)).toEqual([["2026-12-01", 1650]]);
  });

  test("POST de evento genérico com tipo reajuste -> 400 MSG_EVENTO_REAJUSTE_ROTA", async () => {
    const c = await contrato(companyUuid);
    const e = await erro(registrar.execute({ companyUuid, contratoUuid: c, tipo: "reajuste", data: "2026-11-10", descricao: "x", valorNovo: 2000 }));
    expect(e.statusCode).toBe(400);
    expect(e.message).toBe(MSG_EVENTO_REAJUSTE_ROTA);
    expect((await linhaContrato(c)).valor).toBe(1500);
  });
});
