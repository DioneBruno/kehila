import { Test } from "@nestjs/testing";
import request from "supertest";
import { GlobalErrorFilter } from "../../shared/globalErrorFilter";
import { ArquivoGrandeInterceptor } from "../contas.controller";
import { DocumentosController } from "../documentos.controller";
import { IncluirDocumentoUsecase, NovaVersaoDocumentoUsecase } from "src/@modules/imoveis/documentos/documentos.usecases";

const EMPRESA = "11111111-1111-4111-8111-111111111111";
const OUTRA = "22222222-2222-4222-8222-222222222222";
const DOC = "33333333-3333-4333-8333-333333333333";
const USER = "44444444-4444-4444-8444-444444444444";

function montar() {
  const q = {
    listarDocumentos: jest.fn().mockResolvedValue({ data: [], total: 0, vencidos: 1, vencendo: 2 }),
    buscarDocumento: jest.fn().mockResolvedValue(null),
    nomesDocumentos: jest.fn().mockResolvedValue(["AVCB", "Matrícula"]),
  };
  const incluir = { execute: jest.fn().mockResolvedValue({ uuid: "x" }) };
  const versao = { execute: jest.fn().mockResolvedValue({ uuid: "v" }) };
  const alterar = { execute: jest.fn().mockResolvedValue(undefined) };
  const removerVersao = { execute: jest.fn().mockResolvedValue(undefined) };
  const deletar = { execute: jest.fn().mockResolvedValue(undefined) };
  const url = { execute: jest.fn().mockResolvedValue({ url: "u", nomeArquivo: "a" }) };
  const ctrl = new DocumentosController(q as any, incluir as any, versao as any, alterar as any, removerVersao as any, deletar as any, url as any);
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  return { ctrl, q, incluir, versao, alterar, removerVersao, deletar, url, res };
}

const req = { companyUuid: EMPRESA, userUuid: USER };

describe("DocumentosController: tenant e usuário vêm de req, nunca do corpo", () => {
  test("incluir ignora companyUuid, userUuid, buffer e nomeArquivo do corpo", async () => {
    const { ctrl, incluir, res } = montar();
    const arquivo = { buffer: Buffer.from("pdf"), originalname: "certidão.pdf" };
    await ctrl.incluir(req, { nome: "AVCB", companyUuid: OUTRA, userUuid: OUTRA, buffer: "x", nomeArquivo: "falso" }, arquivo, res);
    const input = incluir.execute.mock.calls[0][0];
    expect(input).toMatchObject({ nome: "AVCB", companyUuid: EMPRESA, userUuid: USER, nomeArquivo: "certidão.pdf" });
    expect(input.buffer).toBe(arquivo.buffer);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test("nova versão repassa arquivo e usa uuid da rota", async () => {
    const { ctrl, versao, res } = montar();
    const arquivo = { buffer: Buffer.from("pdf"), originalname: "v2.pdf" };
    await ctrl.novaVersao(req, DOC, { validade: "2027-01-01", companyUuid: OUTRA, documentoUuid: OUTRA }, arquivo, res);
    expect(versao.execute.mock.calls[0][0]).toMatchObject({
      companyUuid: EMPRESA,
      userUuid: USER,
      documentoUuid: DOC,
      validade: "2027-01-01",
      nomeArquivo: "v2.pdf",
    });
    expect(versao.execute.mock.calls[0][0].buffer).toBe(arquivo.buffer);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test("alterar ignora companyUuid e documentoUuid do corpo", async () => {
    const { ctrl, alterar, res } = montar();
    await ctrl.alterar(req, DOC, { nome: "y", validade: null, companyUuid: OUTRA, documentoUuid: OUTRA }, res);
    const input = alterar.execute.mock.calls[0][0];
    expect(input).toMatchObject({ nome: "y", companyUuid: EMPRESA, documentoUuid: DOC });
    expect("validade" in input).toBe(true);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test("listar usa a empresa do req e hoje do servidor", async () => {
    const { ctrl, q, res } = montar();
    await ctrl.listar(req, "", "", "", "", "", undefined as any, "500", res);
    const [empresa, filtro, hoje] = q.listarDocumentos.mock.calls[0];
    expect(empresa).toBe(EMPRESA);
    expect(filtro).toMatchObject({ pagina: 1, porPagina: 100 });
    expect(hoje).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.json).toHaveBeenCalledWith({ success: true, data: [], meta: { total: 0, vencidos: 1, vencendo: 2 } });
  });
});

describe("DocumentosController: filtros", () => {
  const listar = (ctrl: DocumentosController, res: any, f: Record<string, any>) =>
    ctrl.listar(req, f.imovelUuid, f.pessoaUuid, f.proprietarioUuid, f.situacao, f.busca, f.pagina, f.porPagina, res, f.contratoUuid);

  test.each([[{ situacao: "xyz" }], [{ situacao: ["vencido", "em_dia"] }]])("%j -> 400 Situação inválida", async (filtro) => {
    const { ctrl, q, res } = montar();
    await expect(listar(ctrl, res, filtro)).rejects.toMatchObject({ statusCode: 400, message: "Situação inválida" });
    expect(q.listarDocumentos).not.toHaveBeenCalled();
  });

  test.each([
    [{ imovelUuid: "abc" }, "Imóvel não encontrado"],
    [{ contratoUuid: "abc" }, "Contrato não encontrado"],
    [{ pessoaUuid: "abc" }, "Pessoa não encontrada"],
    [{ proprietarioUuid: "abc" }, "Pessoa não encontrada"],
    [{ proprietarioUuid: ["a", "b"] }, "Pessoa não encontrada"],
  ])("%j -> 404", async (filtro, mensagem) => {
    const { ctrl, q, res } = montar();
    await expect(listar(ctrl, res, filtro)).rejects.toMatchObject({ statusCode: 404, message: mensagem });
    expect(q.listarDocumentos).not.toHaveBeenCalled();
  });

  test("filtros válidos passam", async () => {
    const { ctrl, q, res } = montar();
    await listar(ctrl, res, { imovelUuid: DOC, situacao: "vence_em_breve", busca: "avcb" });
    expect(q.listarDocumentos.mock.calls[0][1]).toMatchObject({ imovelUuid: DOC, situacao: "vence_em_breve", busca: "avcb" });
  });
});

describe("DocumentosController: detalhe, nomes, perfil e versões", () => {
  test("detalhe inexistente -> 404; uuid inválido -> 404", async () => {
    const { ctrl, res } = montar();
    await expect(ctrl.detalhar(req, DOC, res)).rejects.toMatchObject({ statusCode: 404, message: "Documento não encontrado" });
    await expect(ctrl.detalhar(req, "xx", res)).rejects.toMatchObject({ statusCode: 404, message: "Documento não encontrado" });
  });

  test("nomes responde a lista", async () => {
    const { ctrl, q, res } = montar();
    await ctrl.nomes(req, res);
    expect(q.nomesDocumentos).toHaveBeenCalledWith(EMPRESA);
    expect(res.json).toHaveBeenCalledWith({ success: true, data: ["AVCB", "Matrícula"] });
  });

  test("DELETE sem ser admin -> 403 e não chama o use case", async () => {
    const { ctrl, deletar, res } = montar();
    await expect(ctrl.excluir({ companyUuid: EMPRESA, userPosition: "gerente" }, DOC, res)).rejects.toMatchObject({ statusCode: 403 });
    expect(deletar.execute).not.toHaveBeenCalled();
    await ctrl.excluir({ companyUuid: EMPRESA, userPosition: "admin" }, DOC, res);
    expect(deletar.execute).toHaveBeenCalledWith({ companyUuid: EMPRESA, documentoUuid: DOC });
  });

  test("url e remover versão passam documento e versão dos params", async () => {
    const { ctrl, url, removerVersao, res } = montar();
    await ctrl.urlVersao(req, DOC, OUTRA, res);
    await ctrl.removerVersao(req, DOC, OUTRA, res);
    expect(url.execute).toHaveBeenCalledWith({ companyUuid: EMPRESA, documentoUuid: DOC, versaoUuid: OUTRA });
    expect(removerVersao.execute).toHaveBeenCalledWith({ companyUuid: EMPRESA, documentoUuid: DOC, versaoUuid: OUTRA });
  });
});

describe("DocumentosController: HTTP", () => {
  async function app(incluir: any, versao: any = { execute: jest.fn() }) {
    const modulo = await Test.createTestingModule({
      controllers: [DocumentosController],
      providers: [{ provide: ArquivoGrandeInterceptor, useValue: new ArquivoGrandeInterceptor() }],
    })
      .useMocker((token) => {
        if (token === IncluirDocumentoUsecase) return incluir;
        if (token === NovaVersaoDocumentoUsecase) return versao;
        return {};
      })
      .compile();
    const a = modulo.createNestApplication();
    a.useGlobalFilters(new GlobalErrorFilter());
    a.use((r: any, _s: any, next: any) => {
      r.companyUuid = EMPRESA;
      r.userUuid = USER;
      next();
    });
    await a.init();
    return a;
  }

  test("upload repassa buffer, nome acentuado e campos; 201", async () => {
    const incluir = { execute: jest.fn().mockResolvedValue({ uuid: DOC }) };
    const a = await app(incluir);
    const resp = await request(a.getHttpServer())
      .post("/imoveis/documentos")
      .field("nome", "Certidão")
      .field("imovelUuid", OUTRA)
      .attach("arquivo", Buffer.from("conteudo"), "certidão çãé.pdf");
    await a.close();
    expect(resp.status).toBe(201);
    expect(resp.body).toEqual({ success: true, data: { uuid: DOC } });
    const input = incluir.execute.mock.calls[0][0];
    expect(input).toMatchObject({ nome: "Certidão", imovelUuid: OUTRA, companyUuid: EMPRESA, userUuid: USER, nomeArquivo: "certidão çãé.pdf" });
    expect(Buffer.isBuffer(input.buffer) && input.buffer.toString()).toBe("conteudo");
  });

  test("11 MB -> 400 com MSG_ARQUIVO_GRANDE", async () => {
    const incluir = { execute: jest.fn() };
    const a = await app(incluir);
    const resp = await request(a.getHttpServer())
      .post("/imoveis/documentos")
      .field("nome", "x")
      .attach("arquivo", Buffer.alloc(11 * 1024 * 1024, 1), "grande.pdf");
    await a.close();
    expect(resp.status).toBe(400);
    expect(resp.body.message).toBe("O arquivo deve ter no máximo 10 MB");
    expect(incluir.execute).not.toHaveBeenCalled();
  });

  test("nova versão por HTTP -> 201", async () => {
    const versao = { execute: jest.fn().mockResolvedValue({ uuid: "v" }) };
    const a = await app({ execute: jest.fn() }, versao);
    const resp = await request(a.getHttpServer())
      .post(`/imoveis/documentos/${DOC}/versoes`)
      .field("validade", "2027-01-01")
      .attach("arquivo", Buffer.from("x"), "v2.pdf");
    await a.close();
    expect(resp.status).toBe(201);
    expect(versao.execute.mock.calls[0][0]).toMatchObject({ documentoUuid: DOC, validade: "2027-01-01", nomeArquivo: "v2.pdf" });
  });

  test("GET /nomes não cai em /:uuid", async () => {
    const q = { nomesDocumentos: jest.fn().mockResolvedValue(["AVCB"]), buscarDocumento: jest.fn() };
    const modulo = await Test.createTestingModule({ controllers: [DocumentosController] })
      .useMocker((token) => (token === require("src/@modules/imoveis/imoveis.query").ImoveisQuery ? q : {}))
      .compile();
    const a = modulo.createNestApplication();
    a.use((r: any, _s: any, next: any) => {
      r.companyUuid = EMPRESA;
      next();
    });
    await a.init();
    const resp = await request(a.getHttpServer()).get("/imoveis/documentos/nomes");
    await a.close();
    expect(resp.status).toBe(200);
    expect(resp.body.data).toEqual(["AVCB"]);
    expect(q.buscarDocumento).not.toHaveBeenCalled();
  });
});
