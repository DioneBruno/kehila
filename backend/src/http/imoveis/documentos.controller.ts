import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Request, Response } from "express";
import { ApiError } from "src/@modules/shared/apiError";
import { ApiDate } from "src/@modules/shared/apiDate";
import { ImoveisQuery } from "src/@modules/imoveis/imoveis.query";
import { DOCUMENTO_SITUACOES, DocumentoSituacao } from "src/@modules/imoveis/shared/imoveis.tipos";
import { garantirUuid } from "src/@modules/imoveis/shared/garantirUuid";
import { MSG_CONTRATO_NAO_ENCONTRADO, MSG_IMOVEL_NAO_ENCONTRADO } from "src/@modules/imoveis/contratos/contrato.entity";
import {
  MSG_DOCUMENTO_NAO_ENCONTRADO,
  MSG_PESSOA_NAO_ENCONTRADA,
  MSG_SITUACAO_DOCUMENTO_INVALIDA,
} from "src/@modules/imoveis/documentos/documento.entity";
import {
  AlterarDocumentoUsecase,
  DeletarDocumentoUsecase,
  IncluirDocumentoUsecase,
  NovaVersaoDocumentoUsecase,
  RemoverVersaoDocumentoUsecase,
  UrlVersaoDocumentoUsecase,
} from "src/@modules/imoveis/documentos/documentos.usecases";
import { ANEXO_TAMANHO_MAXIMO } from "src/@modules/imoveis/contas/anexos/anexosConta";
import { exigirAdmin } from "../middleware/perfil.middleware";
import { ArquivoGrandeInterceptor } from "./contas.controller";

const uuidOpcional = (valor: unknown, mensagem: string) => {
  if (valor === undefined || valor === "") return undefined;
  if (typeof valor !== "string") throw new ApiError(mensagem, 404);
  return garantirUuid(valor, mensagem);
};

/** Query string repetida (?a=1&a=2) vira array: não é um valor aceitável para filtro. */
const situacaoOpcional = (valor: unknown): DocumentoSituacao | undefined => {
  if (valor === undefined || valor === "") return undefined;
  if (typeof valor !== "string" || !DOCUMENTO_SITUACOES.includes(valor as DocumentoSituacao)) throw new ApiError(MSG_SITUACAO_DOCUMENTO_INVALIDA);
  return valor as DocumentoSituacao;
};

const numeroPositivo = (valor: unknown, padrao: number) => {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : padrao;
};

const hojeAtual = () => ApiDate.now("YYYY-MM-DD");

const UPLOAD = FileInterceptor("arquivo", { limits: { fileSize: ANEXO_TAMANHO_MAXIMO + 1 }, defParamCharset: "utf8" });

@Controller("imoveis/documentos")
export class DocumentosController {
  constructor(
    readonly imoveisQuery: ImoveisQuery,
    readonly incluirDocumentoUsecase: IncluirDocumentoUsecase,
    readonly novaVersaoDocumentoUsecase: NovaVersaoDocumentoUsecase,
    readonly alterarDocumentoUsecase: AlterarDocumentoUsecase,
    readonly removerVersaoDocumentoUsecase: RemoverVersaoDocumentoUsecase,
    readonly deletarDocumentoUsecase: DeletarDocumentoUsecase,
    readonly urlVersaoDocumentoUsecase: UrlVersaoDocumentoUsecase,
  ) {}

  @Get()
  async listar(
    @Req() req: Request | any,
    @Query("imovelUuid") imovelUuid: string,
    @Query("pessoaUuid") pessoaUuid: string,
    @Query("proprietarioUuid") proprietarioUuid: string,
    @Query("situacao") situacao: string,
    @Query("busca") busca: string,
    @Query("pagina") pagina: string,
    @Query("porPagina") porPagina: string,
    @Res() res: Response,
    @Query("contratoUuid") contratoUuid?: string,
  ) {
    const { data, total, vencidos, vencendo } = await this.imoveisQuery.listarDocumentos(
      req.companyUuid,
      {
        imovelUuid: uuidOpcional(imovelUuid, MSG_IMOVEL_NAO_ENCONTRADO),
        pessoaUuid: uuidOpcional(pessoaUuid, MSG_PESSOA_NAO_ENCONTRADA),
        contratoUuid: uuidOpcional(contratoUuid, MSG_CONTRATO_NAO_ENCONTRADO),
        proprietarioUuid: uuidOpcional(proprietarioUuid, MSG_PESSOA_NAO_ENCONTRADA),
        situacao: situacaoOpcional(situacao),
        busca: typeof busca === "string" ? busca : undefined,
        pagina: numeroPositivo(pagina, 1),
        porPagina: Math.min(numeroPositivo(porPagina, 20), 100),
      },
      hojeAtual(),
    );
    return res.status(200).json({ success: true, data, meta: { total, vencidos, vencendo } });
  }

  // "nomes" precisa vir antes de ":uuid".
  @Get("nomes")
  async nomes(@Req() req: Request | any, @Res() res: Response) {
    const data = await this.imoveisQuery.nomesDocumentos(req.companyUuid);
    return res.status(200).json({ success: true, data });
  }

  @Get(":uuid")
  async detalhar(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    const documento = await this.imoveisQuery.buscarDocumento(req.companyUuid, garantirUuid(uuid, MSG_DOCUMENTO_NAO_ENCONTRADO), hojeAtual());
    if (!documento) throw new ApiError(MSG_DOCUMENTO_NAO_ENCONTRADO, 404);
    return res.status(200).json({ success: true, data: documento });
  }

  @Post()
  @UseInterceptors(ArquivoGrandeInterceptor, UPLOAD)
  async incluir(@Req() req: Request | any, @Body() body: any, @UploadedFile() arquivo: any, @Res() res: Response) {
    const data = await this.incluirDocumentoUsecase.execute({
      ...body,
      buffer: arquivo?.buffer,
      nomeArquivo: arquivo?.originalname,
      companyUuid: req.companyUuid,
      userUuid: req.userUuid,
    });
    return res.status(201).json({ success: true, data });
  }

  @Patch(":uuid")
  async alterar(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.alterarDocumentoUsecase.execute({ ...body, companyUuid: req.companyUuid, documentoUuid: uuid });
    return res.status(200).json({ success: true });
  }

  @Delete(":uuid")
  async excluir(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    exigirAdmin(req);
    await this.deletarDocumentoUsecase.execute({ companyUuid: req.companyUuid, documentoUuid: uuid });
    return res.status(200).json({ success: true });
  }

  @Post(":uuid/versoes")
  @UseInterceptors(ArquivoGrandeInterceptor, UPLOAD)
  async novaVersao(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @UploadedFile() arquivo: any, @Res() res: Response) {
    const data = await this.novaVersaoDocumentoUsecase.execute({
      validade: body?.validade,
      buffer: arquivo?.buffer,
      nomeArquivo: arquivo?.originalname,
      companyUuid: req.companyUuid,
      userUuid: req.userUuid,
      documentoUuid: uuid,
    });
    return res.status(201).json({ success: true, data });
  }

  @Get(":uuid/versoes/:versaoUuid/url")
  async urlVersao(@Req() req: Request | any, @Param("uuid") uuid: string, @Param("versaoUuid") versaoUuid: string, @Res() res: Response) {
    const data = await this.urlVersaoDocumentoUsecase.execute({ companyUuid: req.companyUuid, documentoUuid: uuid, versaoUuid });
    return res.status(200).json({ success: true, data });
  }

  @Delete(":uuid/versoes/:versaoUuid")
  async removerVersao(@Req() req: Request | any, @Param("uuid") uuid: string, @Param("versaoUuid") versaoUuid: string, @Res() res: Response) {
    await this.removerVersaoDocumentoUsecase.execute({ companyUuid: req.companyUuid, documentoUuid: uuid, versaoUuid });
    return res.status(200).json({ success: true });
  }
}
