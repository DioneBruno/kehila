import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ImoveisQuery } from "../imoveis.query";

const companyUuid = "b0d70000-0000-4000-8000-000000000a01";
const companyUuidB = "b0d70000-0000-4000-8000-000000000b01";
const userUuid = "b0d70000-0000-4000-8000-000000000c01";
const HOJE = "2026-11-30";

let query: ImoveisQuery;
let seq = 0;
const uuid = (n: number) => `b0d70000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function pessoa(company: string, nome: string): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(`INSERT INTO imovel_pessoas (uuid, company_uuid, tipo, documento, nome) VALUES ($1, $2, 'PF', $3, $4)`, [
    id,
    company,
    String(30000000000 + seq),
    nome,
  ]);
  return id;
}

async function imovel(company: string, dono: string, identificacao: string): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_imoveis (uuid, company_uuid, proprietario_uuid, identificacao, tipo, finalidade, situacao)
     VALUES ($1, $2, $3, $4, 'casa', 'residencial', 'livre')`,
    [id, company, dono, identificacao],
  );
  return id;
}

async function contrato(company: string, imovelUuid: string, inquilino: string, numero: string | null = null): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_contratos (uuid, company_uuid, numero, imovel_uuid, inquilino_uuid, inicio, fim, valor_aluguel, dia_vencimento, indice_reajuste, garantia_tipo, status)
     VALUES ($1, $2, $3, $4, $5, '2020-01-01', '2030-01-01', 1500, 10, 'IGPM', 'nenhuma', 'encerrado')`,
    [id, company, numero, imovelUuid, inquilino],
  );
  return id;
}

type Versao = { validade: string | null; criadoEm?: string; excluida?: boolean; nomeArquivo?: string; enviadoPor?: string };

async function documento(
  company: string,
  o: { imovel?: string; pessoa?: string; contrato?: string; nome: string; observacoes?: string; excluido?: boolean },
  versoes: Versao[],
): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_documentos (uuid, company_uuid, imovel_uuid, pessoa_uuid, contrato_uuid, nome, observacoes, deleted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, company, o.imovel ?? null, o.pessoa ?? null, o.contrato ?? null, o.nome, o.observacoes ?? null, o.excluido ? new Date() : null],
  );
  let n = 0;
  for (const v of versoes) {
    await dataSource.query(
      `INSERT INTO imovel_documento_versoes (uuid, company_uuid, documento_uuid, validade, nome_arquivo, caminho, content_type, tamanho, enviado_por_uuid, created_at, deleted_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'application/pdf', 1234, $7, $8, $9)`,
      [
        uuid(++seq),
        company,
        id,
        v.validade,
        v.nomeArquivo ?? `arq${n}.pdf`,
        `caminho/${seq}`,
        v.enviadoPor ?? null,
        v.criadoEm ?? `2026-11-0${++n} 10:00:00`,
        v.excluida ? new Date() : null,
      ],
    );
  }
  return id;
}

const filtro = { pagina: 1, porPagina: 50 };

describe("Leituras de documentos", () => {
  const limpar = async () => {
    for (const tabela of ["imovel_documento_versoes", "imovel_documentos", "imovel_contratos", "imovel_imoveis", "imovel_pessoas"]) {
      await dataSource.query(`DELETE FROM ${tabela} WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    }
  };

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [companyUuid, "test-docq-a"],
      [companyUuidB, "test-docq-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste DocQuery', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Usuária Docs Query') ON CONFLICT DO NOTHING`, [userUuid]);
    query = new ImoveisQuery(new ConnectionHub({ database: dataSource }));
  });

  afterEach(limpar);

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = $1`, [userUuid]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    await dataSource.destroy();
  });

  test("situação na lista nas fronteiras 2026-11-29 / 30 / 12-29 / 12-30 / null", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    for (const [nome, validade] of [
      ["d1129", "2026-11-29"],
      ["d1130", "2026-11-30"],
      ["d1229", "2026-12-29"],
      ["d1230", "2026-12-30"],
      ["dnull", null],
    ] as const) {
      await documento(companyUuid, { pessoa: dono, nome }, [{ validade }]);
    }
    const r = await query.listarDocumentos(companyUuid, filtro, HOJE);
    const sit = Object.fromEntries(r.data.map((d) => [d.nome, d.situacao]));
    expect(sit).toEqual({ d1129: "vencido", d1130: "vence_em_breve", d1229: "vence_em_breve", d1230: "em_dia", dnull: "sem_validade" });
    expect(r.data.map((d) => d.nome)).toEqual(["d1129", "d1130", "d1229", "d1230", "dnull"]);
    expect(r.data[0].validade).toBe("2026-11-29");
    expect(r.vencidos).toBe(1);
    expect(r.vencendo).toBe(2);
    expect(r.total).toBe(5);
  });

  test("situação usa a versão mais recente (versão antiga vencida, nova em dia -> em_dia)", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    await documento(companyUuid, { pessoa: dono, nome: "Renovado" }, [
      { validade: "2020-01-01", criadoEm: "2026-01-01 10:00:00" },
      { validade: "2030-01-01", criadoEm: "2026-02-01 10:00:00", nomeArquivo: "novo.pdf" },
    ]);
    const r = await query.listarDocumentos(companyUuid, filtro, HOJE);
    expect(r.data).toHaveLength(1);
    expect(r.data[0]).toMatchObject({ situacao: "em_dia", validade: "2030-01-01", nomeArquivo: "novo.pdf", versoes: 2 });
    expect(r.vencidos).toBe(0);
  });

  test("filtro proprietário traz o documento da pessoa e o do imóvel dela, não o de outro proprietário", async () => {
    const donaA = await pessoa(companyUuid, "Dona A");
    const donoB = await pessoa(companyUuid, "Dono B");
    const casaA = await imovel(companyUuid, donaA, "Casa A");
    const casaB = await imovel(companyUuid, donoB, "Casa B");
    await documento(companyUuid, { pessoa: donaA, nome: "RG da A" }, [{ validade: null }]);
    await documento(companyUuid, { imovel: casaA, nome: "IPTU A" }, [{ validade: null }]);
    await documento(companyUuid, { imovel: casaB, nome: "IPTU B" }, [{ validade: null }]);
    await documento(companyUuid, { pessoa: donoB, nome: "RG do B" }, [{ validade: null }]);

    const r = await query.listarDocumentos(companyUuid, { ...filtro, proprietarioUuid: donaA }, HOJE);
    expect(r.data.map((d) => d.nome)).toEqual(["IPTU A", "RG da A"]);
    const porNome = Object.fromEntries(r.data.map((d) => [d.nome, d]));
    expect(porNome["IPTU A"]).toMatchObject({
      donoTipo: "imovel",
      imovelUuid: casaA,
      imovelIdentificacao: "Casa A",
      pessoaUuid: null,
      pessoaNome: null,
      proprietarioUuid: donaA,
      proprietarioNome: "Dona A",
    });
    expect(porNome["RG da A"]).toMatchObject({
      donoTipo: "pessoa",
      imovelUuid: null,
      imovelIdentificacao: null,
      pessoaUuid: donaA,
      pessoaNome: "Dona A",
      proprietarioUuid: donaA,
      proprietarioNome: "Dona A",
    });
  });

  test("documento de contrato: dados do contrato, filtro por contrato e por proprietário, busca e painel", async () => {
    const dona = await pessoa(companyUuid, "Dona A");
    const inquilino = await pessoa(companyUuid, "Inácio Inquilino");
    const casa = await imovel(companyUuid, dona, "Casa A");
    const c1 = await contrato(companyUuid, casa, inquilino, "CT-77");
    const c2 = await contrato(companyUuid, casa, inquilino);
    const id = await documento(companyUuid, { contrato: c1, nome: "Contrato assinado" }, [{ validade: "2026-10-01" }]);
    await documento(companyUuid, { contrato: c2, nome: "Vistoria" }, [{ validade: null }]);
    await documento(companyUuid, { imovel: casa, nome: "IPTU" }, [{ validade: null }]);
    const nomes = async (f: Record<string, string>) => (await query.listarDocumentos(companyUuid, { ...filtro, ...f }, HOJE)).data.map((d) => d.nome);

    expect(await nomes({ contratoUuid: c1 })).toEqual(["Contrato assinado"]);
    expect(await nomes({ imovelUuid: casa })).toEqual(["IPTU"]);
    expect(await nomes({ proprietarioUuid: dona })).toEqual(["Contrato assinado", "IPTU", "Vistoria"]);
    expect(await nomes({ busca: "ct-77" })).toEqual(["Contrato assinado"]);
    expect(await nomes({ busca: "inácio" })).toEqual(["Contrato assinado", "Vistoria"]);
    expect(await query.buscarDocumento(companyUuid, id, HOJE)).toMatchObject({
      donoTipo: "contrato",
      contratoUuid: c1,
      contratoNumero: "CT-77",
      inquilinoNome: "Inácio Inquilino",
      imovelUuid: null,
      imovelIdentificacao: "Casa A",
      pessoaUuid: null,
      proprietarioUuid: dona,
      situacao: "vencido",
    });
    expect((await query.painel(companyUuid, HOJE)).documentosVencidos).toBe(1);
  });

  test("filtros imóvel, pessoa, situação e busca; meta vencidos/vencendo do filtro inteiro", async () => {
    const dona = await pessoa(companyUuid, "Maria 100%_Silva");
    const outra = await pessoa(companyUuid, "Outra");
    const casa = await imovel(companyUuid, dona, "Casa da Praia");
    await documento(companyUuid, { imovel: casa, nome: "Seguro" }, [{ validade: "2026-10-01" }]);
    await documento(companyUuid, { imovel: casa, nome: "Habite-se" }, [{ validade: "2026-12-10" }]);
    await documento(companyUuid, { pessoa: dona, nome: "CNH" }, [{ validade: "2026-09-01" }]);
    await documento(companyUuid, { pessoa: outra, nome: "RG" }, [{ validade: "2030-01-01" }]);

    let r = await query.listarDocumentos(companyUuid, { ...filtro, imovelUuid: casa }, HOJE);
    expect(r.data.map((d) => d.nome)).toEqual(["Seguro", "Habite-se"]);
    expect([r.total, r.vencidos, r.vencendo]).toEqual([2, 1, 1]);

    r = await query.listarDocumentos(companyUuid, { ...filtro, pessoaUuid: dona }, HOJE);
    expect(r.data.map((d) => d.nome)).toEqual(["CNH"]);

    r = await query.listarDocumentos(companyUuid, { ...filtro, situacao: "vencido" }, HOJE);
    expect(r.data.map((d) => d.nome)).toEqual(["CNH", "Seguro"]);
    expect([r.total, r.vencidos, r.vencendo]).toEqual([2, 2, 0]);

    r = await query.listarDocumentos(companyUuid, { ...filtro, busca: "praia" }, HOJE);
    expect(r.data.map((d) => d.nome).sort()).toEqual(["Habite-se", "Seguro"]);
    r = await query.listarDocumentos(companyUuid, { ...filtro, busca: "100%_" }, HOJE);
    expect(r.data.map((d) => d.nome)).toEqual(["CNH"]);
    r = await query.listarDocumentos(companyUuid, { ...filtro, busca: "%" }, HOJE);
    expect(r.data.map((d) => d.nome)).toEqual(["CNH"]);
    r = await query.listarDocumentos(companyUuid, { ...filtro, busca: "segu" }, HOJE);
    expect(r.data.map((d) => d.nome)).toEqual(["Seguro"]);

    r = await query.listarDocumentos(companyUuid, { pagina: 2, porPagina: 1 }, HOJE);
    expect(r.data.map((d) => d.nome)).toEqual(["Seguro"]);
    expect([r.total, r.vencidos, r.vencendo]).toEqual([4, 2, 1]);
  });

  test("documentos excluídos e de outra empresa não aparecem", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    const donoB = await pessoa(companyUuidB, "Dono B");
    await documento(companyUuid, { pessoa: dono, nome: "Visível" }, [{ validade: null }]);
    await documento(companyUuid, { pessoa: dono, nome: "Apagado", excluido: true }, [{ validade: null }]);
    await documento(companyUuid, { pessoa: dono, nome: "Sem versões" }, [{ validade: null, excluida: true }]);
    await documento(companyUuidB, { pessoa: donoB, nome: "Da B" }, [{ validade: null }]);
    const r = await query.listarDocumentos(companyUuid, filtro, HOJE);
    expect(r.data.map((d) => d.nome)).toEqual(["Visível"]);
    expect(r.total).toBe(1);
  });

  test("buscarDocumento traz histórico mais recente primeiro, sem versões excluídas", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    const id = await documento(companyUuid, { pessoa: dono, nome: "Contrato social", observacoes: "obs" }, [
      { validade: "2025-01-01", criadoEm: "2026-01-01 10:00:00", enviadoPor: userUuid },
      { validade: "2026-06-01", criadoEm: "2026-02-01 10:00:00", excluida: true },
      { validade: "2027-01-01", criadoEm: "2026-03-01 10:00:00" },
    ]);
    const d = await query.buscarDocumento(companyUuid, id, HOJE);
    expect(d).toMatchObject({ uuid: id, nome: "Contrato social", observacoes: "obs", situacao: "em_dia", versoes: 2 });
    expect(d!.historico.map((h) => h.validade)).toEqual(["2027-01-01", "2025-01-01"]);
    expect(d!.historico[1]).toMatchObject({ enviadoPorNome: "Usuária Docs Query", contentType: "application/pdf", tamanho: 1234 });
    expect(d!.historico[0].enviadoPorNome).toBeNull();
    expect(d!.historico[0].uuid).toEqual(expect.any(String));
    expect(await query.buscarDocumento(companyUuidB, id, HOJE)).toBeNull();
    expect(await query.buscarDocumento(companyUuid, uuid(999999), HOJE)).toBeNull();
  });

  test("nomesDocumentos devolve distintos por frequência", async () => {
    const dono = await pessoa(companyUuid, "Dono");
    const donoB = await pessoa(companyUuidB, "Dono B");
    for (const nome of ["RG", "CNH", "RG", "Certidão", "RG", "CNH"]) await documento(companyUuid, { pessoa: dono, nome }, [{ validade: null }]);
    await documento(companyUuid, { pessoa: dono, nome: "Apagado", excluido: true }, [{ validade: null }]);
    await documento(companyUuidB, { pessoa: donoB, nome: "Outra" }, [{ validade: null }]);
    expect(await query.nomesDocumentos(companyUuid)).toEqual(["RG", "CNH", "Certidão"]);
  });
});
