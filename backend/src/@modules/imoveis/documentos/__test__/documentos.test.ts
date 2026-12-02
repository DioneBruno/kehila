import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MSG_FORMATO_ANEXO } from "../../contas/conta.entity";
import { MSG_CONTRATO_NAO_ENCONTRADO, MSG_IMOVEL_NAO_ENCONTRADO } from "../../contratos/contrato.entity";
import { DeletarImovelRepository } from "../../imoveis/deletarImovel/deletarImovelRepository";
import { DeletarImovelUsecase } from "../../imoveis/deletarImovel/deletarImovel.usecase";
import {
  MSG_DOCUMENTO_NAO_ENCONTRADO,
  MSG_IMOVEL_COM_DOCUMENTOS,
  MSG_PESSOA_NAO_ENCONTRADA,
  MSG_UNICA_VERSAO,
  MSG_VERSAO_NAO_ENCONTRADA,
} from "../documento.entity";
import { DocumentosRepository } from "../documentos.repository";
import {
  AlterarDocumentoUsecase,
  DeletarDocumentoUsecase,
  IncluirDocumentoUsecase,
  NovaVersaoDocumentoUsecase,
  RemoverVersaoDocumentoUsecase,
  UrlVersaoDocumentoUsecase,
} from "../documentos.usecases";

const companyUuid = "b0a40000-0000-4000-8000-000000000a01";
const companyUuidB = "b0a40000-0000-4000-8000-000000000b01";
const PDF = Buffer.from("%PDF-1.4 conteudo");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const uuid = (n: number) => `b0a40000-0000-4000-8000-${String(n).padStart(12, "0")}`;

let seq = 100;
let incluir: IncluirDocumentoUsecase;
let novaVersao: NovaVersaoDocumentoUsecase;
let alterar: AlterarDocumentoUsecase;
let removerVersao: RemoverVersaoDocumentoUsecase;
let deletar: DeletarDocumentoUsecase;
let url: UrlVersaoDocumentoUsecase;
let deletarImovel: DeletarImovelUsecase;
let enviados: Map<string, Buffer>;
let dono: string;
let imovelA: string;
let imovelB: string;

const storage = {
  upload: jest.fn(async (path: string, file: Buffer) => {
    enviados.set(path, file);
    return { path };
  }),
  generatePresignerUrl: jest.fn(async (path: string, expira: number) => `url-fake:${path}:${expira}`),
  download: jest.fn(),
};

async function pessoa(company: string, nome: string): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_pessoas (uuid, company_uuid, tipo, documento, nome, eh_proprietario) VALUES ($1, $2, 'PF', $3, $4, true)`,
    [id, company, String(30000000000 + seq), nome],
  );
  return id;
}

async function imovel(company: string, donoUuid: string, identificacao: string): Promise<string> {
  const id = uuid(++seq);
  await dataSource.query(
    `INSERT INTO imovel_imoveis (uuid, company_uuid, proprietario_uuid, identificacao, tipo, finalidade, situacao)
     VALUES ($1, $2, $3, $4, 'casa', 'residencial', 'livre')`,
    [id, company, donoUuid, identificacao],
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

const documentos = () =>
  dataSource.query(`SELECT * FROM imovel_documentos WHERE company_uuid IN ($1, $2) ORDER BY created_at`, [companyUuid, companyUuidB]);
const versoes = (doc: string, soAtivas = false) =>
  dataSource.query(
    `SELECT *, validade::text AS validade_txt FROM imovel_documento_versoes WHERE documento_uuid = $1 ${soAtivas ? "AND deleted_at IS NULL" : ""} ORDER BY created_at, uuid`,
    [doc],
  );

async function erro(p: Promise<unknown>) {
  try {
    await p;
  } catch (e: any) {
    return e;
  }
  return null;
}

const limpar = async () => {
  await dataSource.query(`DELETE FROM imovel_documento_versoes WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
  await dataSource.query(`DELETE FROM imovel_documentos WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
  await dataSource.query(`DELETE FROM imovel_contratos WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
  await dataSource.query(`DELETE FROM imovel_imoveis WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
  await dataSource.query(`DELETE FROM imovel_pessoas WHERE company_uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
};

describe("Documentos do imóvel e da pessoa (escrita)", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [companyUuid, "test-documentos-a"],
      [companyUuidB, "test-documentos-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Documentos', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
    const hub = new ConnectionHub({ database: dataSource });
    const repo = new DocumentosRepository(hub);
    incluir = new IncluirDocumentoUsecase(repo, storage as any);
    novaVersao = new NovaVersaoDocumentoUsecase(repo, storage as any);
    alterar = new AlterarDocumentoUsecase(repo);
    removerVersao = new RemoverVersaoDocumentoUsecase(repo);
    deletar = new DeletarDocumentoUsecase(repo);
    url = new UrlVersaoDocumentoUsecase(repo, storage as any);
    deletarImovel = new DeletarImovelUsecase(new DeletarImovelRepository(hub));
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [companyUuid, companyUuidB]);
    await dataSource.destroy();
  });

  beforeEach(async () => {
    enviados = new Map();
    storage.upload.mockClear();
    dono = await pessoa(companyUuid, "Maria Dona");
    imovelA = await imovel(companyUuid, dono, "Ap 302");
    imovelB = await imovel(companyUuid, dono, "Ap 303");
  });

  afterEach(limpar);

  const incluirImovelDoc = (over: Record<string, unknown> = {}) =>
    incluir.execute({ companyUuid, imovelUuid: imovelA, nome: "AVCB", buffer: PDF, nomeArquivo: "avcb.pdf", ...over });

  test("inclui documento de imóvel: grava documento, uma versão e envia ao caminho esperado", async () => {
    const { uuid: doc } = await incluirImovelDoc({ nome: "  AVCB  ", observacoes: " obs " });
    const [d] = await documentos();
    expect(d).toMatchObject({ uuid: doc, imovel_uuid: imovelA, pessoa_uuid: null, nome: "AVCB", observacoes: "obs" });
    const vs = await versoes(doc);
    expect(vs).toHaveLength(1);
    expect(vs[0]).toMatchObject({
      nome_arquivo: "avcb.pdf",
      content_type: "application/pdf",
      tamanho: PDF.length,
      validade: null,
      enviado_por_uuid: null,
    });
    expect([...enviados.keys()]).toEqual([`empresas/${companyUuid}/imoveis/documentos/${doc}/${vs[0].uuid}.pdf`]);
    expect(vs[0].caminho).toBe([...enviados.keys()][0]);
  });

  test("nomeArquivo ausente vira documento.<ext>; longo é cortado em 255", async () => {
    const a = await incluirImovelDoc({ buffer: PNG, nomeArquivo: undefined });
    const b = await incluirImovelDoc({ nomeArquivo: "x".repeat(300) });
    expect((await versoes(a.uuid))[0].nome_arquivo).toBe("documento.png");
    expect((await versoes(b.uuid))[0].nome_arquivo).toHaveLength(255);
  });

  test("inclui documento de pessoa com validade", async () => {
    const { uuid: doc } = await incluir.execute({ companyUuid, pessoaUuid: dono, nome: "CND", validade: "2026-12-31", buffer: PDF });
    const [d] = await documentos();
    expect(d).toMatchObject({ imovel_uuid: null, pessoa_uuid: dono });
    expect((await versoes(doc))[0].validade_txt).toBe("2026-12-31");
  });

  test("inclui documento de contrato, mesmo encerrado", async () => {
    const contratoA = await contrato(companyUuid, imovelA, dono);
    await incluir.execute({ companyUuid, contratoUuid: contratoA, nome: "Contrato assinado", buffer: PDF });
    const [d] = await documentos();
    expect(d).toMatchObject({ imovel_uuid: null, pessoa_uuid: null, contrato_uuid: contratoA, nome: "Contrato assinado" });
  });

  test("contrato de outra empresa -> 404 e nada enviado ao storage", async () => {
    const donoB = await pessoa(companyUuidB, "Estranho");
    const contratoB = await contrato(companyUuidB, await imovel(companyUuidB, donoB, "Casa B"), donoB);
    expect(await erro(incluir.execute({ companyUuid, contratoUuid: contratoB, nome: "x", buffer: PDF }))).toMatchObject({
      message: MSG_CONTRATO_NAO_ENCONTRADO,
      statusCode: 404,
    });
    expect(storage.upload).not.toHaveBeenCalled();
    expect(await documentos()).toHaveLength(0);
  });

  test("o banco recusa documento com dois donos", async () => {
    const contratoA = await contrato(companyUuid, imovelA, dono);
    const e = await erro(
      dataSource.query(`INSERT INTO imovel_documentos (uuid, company_uuid, imovel_uuid, contrato_uuid, nome) VALUES ($1, $2, $3, $4, 'x')`, [
        uuid(++seq),
        companyUuid,
        imovelA,
        contratoA,
      ]),
    );
    expect(e?.message).toContain("CK_imovel_documentos_dono");
  });

  test("dono de outra empresa -> 404 e nada enviado ao storage", async () => {
    const donoB = await pessoa(companyUuidB, "Estranho");
    const imovelDeB = await imovel(companyUuidB, donoB, "Casa B");
    expect(await erro(incluirImovelDoc({ imovelUuid: imovelDeB }))).toMatchObject({ message: MSG_IMOVEL_NAO_ENCONTRADO, statusCode: 404 });
    expect(await erro(incluir.execute({ companyUuid, pessoaUuid: donoB, nome: "x", buffer: PDF }))).toMatchObject({
      message: MSG_PESSOA_NAO_ENCONTRADA,
      statusCode: 404,
    });
    expect(storage.upload).not.toHaveBeenCalled();
    expect(await documentos()).toHaveLength(0);
  });

  test("arquivo de texto -> MSG_FORMATO_ANEXO e nenhum documento gravado", async () => {
    expect(await erro(incluirImovelDoc({ buffer: Buffer.from("texto") }))).toMatchObject({ message: MSG_FORMATO_ANEXO, statusCode: 400 });
    expect(storage.upload).not.toHaveBeenCalled();
    expect(await documentos()).toHaveLength(0);
  });

  test("falha no envio ao bucket não deixa documento nem versão", async () => {
    storage.upload.mockRejectedValueOnce(new Error("bucket fora"));
    expect(await erro(incluirImovelDoc())).toMatchObject({ message: "bucket fora" });
    expect(await documentos()).toHaveLength(0);
    expect(await dataSource.query(`SELECT 1 FROM imovel_documento_versoes WHERE company_uuid = $1`, [companyUuid])).toHaveLength(0);
  });

  test("nova versão grava segunda versão com a validade nova (não herda)", async () => {
    const { uuid: doc } = await incluirImovelDoc({ validade: "2026-12-31" });
    const nova = await novaVersao.execute({ companyUuid, documentoUuid: doc, buffer: PNG, nomeArquivo: "nova.png" });
    const vs = await versoes(doc);
    expect(vs).toHaveLength(2);
    const v2 = vs.find((v: any) => v.uuid === nova.uuid);
    expect(v2).toMatchObject({ validade: null, nome_arquivo: "nova.png", content_type: "image/png" });
    expect(v2.caminho).toBe(`empresas/${companyUuid}/imoveis/documentos/${doc}/${nova.uuid}.png`);
    expect(await erro(novaVersao.execute({ companyUuid, documentoUuid: doc, buffer: PDF, validade: "31/12" }))).toMatchObject({ statusCode: 400 });
    expect(await erro(novaVersao.execute({ companyUuid: companyUuidB, documentoUuid: doc, buffer: PDF }))).toMatchObject({
      message: MSG_DOCUMENTO_NAO_ENCONTRADO,
      statusCode: 404,
    });
  });

  test("alterar validade muda só a versão atual; nome e observações no documento", async () => {
    const { uuid: doc } = await incluirImovelDoc({ validade: "2026-01-01" });
    await dataSource.query(`UPDATE imovel_documento_versoes SET created_at = now() - interval '1 day' WHERE documento_uuid = $1`, [doc]);
    const nova = await novaVersao.execute({ companyUuid, documentoUuid: doc, buffer: PDF, validade: "2027-01-01" });
    await alterar.execute({ companyUuid, documentoUuid: doc, nome: " Novo nome ", observacoes: "ok", validade: "2028-02-02", dono: "ignorado" });
    const vs = await versoes(doc);
    expect(vs.find((v: any) => v.uuid === nova.uuid).validade_txt).toBe("2028-02-02");
    expect(vs.find((v: any) => v.uuid !== nova.uuid).validade_txt).toBe("2026-01-01");
    expect((await documentos())[0]).toMatchObject({ nome: "Novo nome", observacoes: "ok", imovel_uuid: imovelA });

    await alterar.execute({ companyUuid, documentoUuid: doc, validade: null });
    expect((await versoes(doc)).find((v: any) => v.uuid === nova.uuid).validade).toBeNull();
    await alterar.execute({ companyUuid, documentoUuid: doc, observacoes: "só obs" });
    expect((await documentos())[0]).toMatchObject({ nome: "Novo nome", observacoes: "só obs" });
    expect(await erro(alterar.execute({ companyUuid, documentoUuid: doc, nome: "  " }))).toMatchObject({ statusCode: 400 });
  });

  test("remover a única versão -> 409; remover a atual com duas -> sobra a anterior", async () => {
    const { uuid: doc } = await incluirImovelDoc();
    const [primeira] = await versoes(doc);
    expect(await erro(removerVersao.execute({ companyUuid, documentoUuid: doc, versaoUuid: primeira.uuid }))).toMatchObject({
      message: MSG_UNICA_VERSAO,
      statusCode: 409,
    });
    await dataSource.query(`UPDATE imovel_documento_versoes SET created_at = now() - interval '1 day' WHERE documento_uuid = $1`, [doc]);
    const nova = await novaVersao.execute({ companyUuid, documentoUuid: doc, buffer: PDF });
    await removerVersao.execute({ companyUuid, documentoUuid: doc, versaoUuid: nova.uuid });
    const ativas = await versoes(doc, true);
    expect(ativas.map((v: any) => v.uuid)).toEqual([primeira.uuid]);
  });

  test("versão de outro documento -> 404", async () => {
    const a = await incluirImovelDoc();
    const b = await incluirImovelDoc({ imovelUuid: imovelB, nome: "Outro" });
    const [vb] = await versoes(b.uuid);
    await novaVersao.execute({ companyUuid, documentoUuid: a.uuid, buffer: PDF });
    const ref = { companyUuid, documentoUuid: a.uuid, versaoUuid: vb.uuid };
    expect(await erro(removerVersao.execute(ref))).toMatchObject({ message: MSG_VERSAO_NAO_ENCONTRADA, statusCode: 404 });
    expect(await erro(url.execute(ref))).toMatchObject({ message: MSG_VERSAO_NAO_ENCONTRADA, statusCode: 404 });
    expect(await erro(removerVersao.execute({ ...ref, versaoUuid: "lixo" }))).toMatchObject({ statusCode: 404 });
  });

  test("URL assinada de 300 s com o nome do arquivo", async () => {
    const { uuid: doc } = await incluirImovelDoc();
    const [v] = await versoes(doc);
    expect(await url.execute({ companyUuid, documentoUuid: doc, versaoUuid: v.uuid })).toEqual({
      url: `url-fake:${v.caminho}:300`,
      nomeArquivo: "avcb.pdf",
    });
    expect(await erro(url.execute({ companyUuid: companyUuidB, documentoUuid: doc, versaoUuid: v.uuid }))).toMatchObject({
      message: MSG_DOCUMENTO_NAO_ENCONTRADO,
      statusCode: 404,
    });
  });

  test("excluir documento marca documento e versões como excluídos", async () => {
    const { uuid: doc } = await incluirImovelDoc();
    await novaVersao.execute({ companyUuid, documentoUuid: doc, buffer: PDF });
    await deletar.execute({ companyUuid, documentoUuid: doc });
    expect((await documentos())[0].deleted_at).not.toBeNull();
    expect((await versoes(doc)).every((v: any) => v.deleted_at !== null)).toBe(true);
    expect(await erro(deletar.execute({ companyUuid, documentoUuid: doc }))).toMatchObject({
      message: MSG_DOCUMENTO_NAO_ENCONTRADO,
      statusCode: 404,
    });
    expect(await erro(alterar.execute({ companyUuid, documentoUuid: doc, nome: "x" }))).toMatchObject({ statusCode: 404 });
  });

  test("corrida: incluir documento e excluir imóvel em paralelo -> exatamente um sucesso", async () => {
    for (let i = 0; i < 5; i++) {
      const alvo = await imovel(companyUuid, dono, `Corrida ${i}`);
      const [r1, r2] = await Promise.allSettled([incluirImovelDoc({ imovelUuid: alvo }), deletarImovel.execute({ companyUuid, uuid: alvo })]);
      expect([r1.status, r2.status].filter((s) => s === "fulfilled")).toHaveLength(1);
      const falha = (r1.status === "rejected" ? r1 : r2) as PromiseRejectedResult;
      expect([404, 409]).toContain(falha.reason.statusCode);
      if (r1.status === "fulfilled") expect(falha.reason.message).toBe(MSG_IMOVEL_COM_DOCUMENTOS);
      else expect(falha.reason.message).toBe(MSG_IMOVEL_NAO_ENCONTRADO);
    }
  });
});
