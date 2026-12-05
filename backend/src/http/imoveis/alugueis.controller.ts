import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ApiError } from "src/@modules/shared/apiError";
import { ApiDate } from "src/@modules/shared/apiDate";
import { ImoveisQuery } from "src/@modules/imoveis/imoveis.query";
import { ALUGUEL_SITUACOES, AluguelSituacao } from "src/@modules/imoveis/shared/imoveis.tipos";
import { garantirUuid } from "src/@modules/imoveis/shared/garantirUuid";
import {
  MSG_CONTRATO_NAO_ENCONTRADO,
  MSG_IMOVEL_NAO_ENCONTRADO,
  MSG_INQUILINO_NAO_ENCONTRADO,
  validarData,
} from "src/@modules/imoveis/contratos/contrato.entity";
import { MSG_PROPRIETARIO_NAO_ENCONTRADO } from "src/@modules/imoveis/contas/conta.entity";
import { MSG_ALUGUEL_NAO_ENCONTRADO, MSG_COMPETENCIA_INVALIDA, normalizarMes } from "src/@modules/imoveis/alugueis/aluguel.entity";
import { GerarAlugueisUsecase } from "src/@modules/imoveis/alugueis/gerarAlugueis/gerarAlugueis.usecase";
import { PagamentoAluguelUsecase } from "src/@modules/imoveis/alugueis/pagamentoAluguel/pagamentoAluguel.usecase";
import { AlterarAluguelUsecase } from "src/@modules/imoveis/alugueis/alterarAluguel/alterarAluguel.usecase";
import { DeletarAluguelUsecase } from "src/@modules/imoveis/alugueis/deletarAluguel/deletarAluguel.usecase";
import { FinanceiroAluguelUsecase } from "src/@modules/imoveis/alugueis/financeiroAluguel/financeiroAluguel.usecase";
import { exigirAdmin } from "../middleware/perfil.middleware";

const MSG_SITUACAO_INVALIDA = "Situação inválida";
const MSG_ORDEM_INVALIDA = "Ordem inválida";
const MSG_VENCIMENTO_DE_INVALIDO = "Data inicial do vencimento inválida";
const MSG_VENCIMENTO_ATE_INVALIDO = "Data final do vencimento inválida";

/** Query string repetida (?a=1&a=2) vira array: não é um valor aceitável para filtro. */
const textoOpcional = (valor: unknown, mensagem: string): string | undefined => {
  if (valor === undefined || valor === "") return undefined;
  if (typeof valor !== "string") throw new ApiError(mensagem);
  return valor;
};

const uuidOpcional = (valor: unknown, mensagem: string) => {
  if (valor === undefined || valor === "") return undefined;
  if (typeof valor !== "string") throw new ApiError(mensagem, 404);
  return garantirUuid(valor, mensagem);
};

const dataOpcional = (valor: unknown, mensagem: string) => {
  const texto = textoOpcional(valor, mensagem);
  return texto === undefined ? undefined : validarData(texto, mensagem);
};

const numeroPositivo = (valor: unknown, padrao: number) => {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : padrao;
};

const hojeAtual = () => ApiDate.now("YYYY-MM-DD");

@Controller("imoveis/alugueis")
export class AlugueisController {
  constructor(
    readonly imoveisQuery: ImoveisQuery,
    readonly gerarAlugueisUsecase: GerarAlugueisUsecase,
    readonly pagamentoAluguelUsecase: PagamentoAluguelUsecase,
    readonly alterarAluguelUsecase: AlterarAluguelUsecase,
    readonly deletarAluguelUsecase: DeletarAluguelUsecase,
    readonly financeiroAluguelUsecase: FinanceiroAluguelUsecase,
  ) {}

  @Get()
  async listar(
    @Req() req: Request | any,
    @Query("situacao") situacao: string,
    @Query("competencia") competencia: string,
    @Query("contratoUuid") contratoUuid: string,
    @Query("inquilinoUuid") inquilinoUuid: string,
    @Query("imovelUuid") imovelUuid: string,
    @Query("proprietarioUuid") proprietarioUuid: string,
    @Query("vencimentoDe") vencimentoDe: string,
    @Query("vencimentoAte") vencimentoAte: string,
    @Query("busca") busca: string,
    @Query("pagina") pagina: string,
    @Query("porPagina") porPagina: string,
    @Query("ordem") ordem: string,
    @Res() res: Response,
  ) {
    const ordemTexto = textoOpcional(ordem, MSG_ORDEM_INVALIDA);
    if (ordemTexto !== undefined && ordemTexto !== "recentes") throw new ApiError(MSG_ORDEM_INVALIDA);
    const situacaoTexto = textoOpcional(situacao, MSG_SITUACAO_INVALIDA);
    if (situacaoTexto !== undefined && !ALUGUEL_SITUACOES.includes(situacaoTexto as AluguelSituacao)) throw new ApiError(MSG_SITUACAO_INVALIDA);
    const competenciaTexto = textoOpcional(competencia, MSG_COMPETENCIA_INVALIDA);
    const { data, ...meta } = await this.imoveisQuery.listarAlugueis(
      req.companyUuid,
      {
        situacao: situacaoTexto as AluguelSituacao | undefined,
        competencia: competenciaTexto === undefined ? undefined : normalizarMes(competenciaTexto, MSG_COMPETENCIA_INVALIDA),
        contratoUuid: uuidOpcional(contratoUuid, MSG_CONTRATO_NAO_ENCONTRADO),
        inquilinoUuid: uuidOpcional(inquilinoUuid, MSG_INQUILINO_NAO_ENCONTRADO),
        imovelUuid: uuidOpcional(imovelUuid, MSG_IMOVEL_NAO_ENCONTRADO),
        proprietarioUuid: uuidOpcional(proprietarioUuid, MSG_PROPRIETARIO_NAO_ENCONTRADO),
        vencimentoDe: dataOpcional(vencimentoDe, MSG_VENCIMENTO_DE_INVALIDO),
        vencimentoAte: dataOpcional(vencimentoAte, MSG_VENCIMENTO_ATE_INVALIDO),
        busca: typeof busca === "string" ? busca : undefined,
        ordem: ordemTexto as "recentes" | undefined,
        pagina: numeroPositivo(pagina, 1),
        porPagina: Math.min(numeroPositivo(porPagina, 20), 100),
      },
      hojeAtual(),
    );
    return res.status(200).json({ success: true, data, meta });
  }

  // "atrasados" e "gerar" precisam vir antes de ":uuid".
  @Get("atrasados")
  async atrasados(
    @Req() req: Request | any,
    @Query("proprietarioUuid") proprietarioUuid: string,
    @Query("imovelUuid") imovelUuid: string,
    @Res() res: Response,
  ) {
    const data = await this.imoveisQuery.alugueisAtrasados(req.companyUuid, hojeAtual(), {
      proprietarioUuid: uuidOpcional(proprietarioUuid, MSG_PROPRIETARIO_NAO_ENCONTRADO),
      imovelUuid: uuidOpcional(imovelUuid, MSG_IMOVEL_NAO_ENCONTRADO),
    });
    return res.status(200).json({ success: true, data });
  }

  @Post("gerar")
  async gerar(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    const data = await this.gerarAlugueisUsecase.emLote({
      companyUuid: req.companyUuid,
      userUuid: req.userUuid,
      hoje: hojeAtual(),
      mesVencimento: body?.mesVencimento,
    });
    return res.status(201).json({ success: true, data });
  }

  @Get("locais-pagamento")
  async locaisPagamento(@Req() req: Request | any, @Res() res: Response) {
    const data = await this.pagamentoAluguelUsecase.locais(req.companyUuid);
    return res.status(200).json({ success: true, data });
  }

  @Get(":uuid")
  async detalhar(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    const aluguel = await this.imoveisQuery.buscarAluguel(req.companyUuid, garantirUuid(uuid, MSG_ALUGUEL_NAO_ENCONTRADO), hojeAtual());
    if (!aluguel) throw new ApiError(MSG_ALUGUEL_NAO_ENCONTRADO, 404);
    return res.status(200).json({ success: true, data: aluguel });
  }

  @Patch(":uuid")
  async alterar(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.alterarAluguelUsecase.execute({ ...body, companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }

  @Delete(":uuid")
  async excluir(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    exigirAdmin(req);
    await this.deletarAluguelUsecase.execute({ companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }

  @Get(":uuid/calculo")
  async calcular(@Req() req: Request | any, @Param("uuid") uuid: string, @Query("pagoEm") pagoEm: string, @Res() res: Response) {
    const data = await this.pagamentoAluguelUsecase.calcular({ companyUuid: req.companyUuid, uuid, pagoEm, hoje: hojeAtual() });
    return res.status(200).json({ success: true, data });
  }

  @Post(":uuid/pagamento")
  async registrarPagamento(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    const data = await this.pagamentoAluguelUsecase.registrar({ ...body, companyUuid: req.companyUuid, uuid, hoje: hojeAtual() });
    return res.status(201).json({ success: true, data });
  }

  @Delete(":uuid/pagamento")
  async desfazerPagamento(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    await this.pagamentoAluguelUsecase.desfazer({ companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }

  @Post(":uuid/financeiro")
  async gerarFinanceiro(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    const data = await this.financeiroAluguelUsecase.gerar({ companyUuid: req.companyUuid, userUuid: req.userUuid, uuid, hoje: hojeAtual() });
    return res.status(201).json({ success: true, data });
  }

  @Delete(":uuid/financeiro")
  async cancelarFinanceiro(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    await this.financeiroAluguelUsecase.cancelar({ companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }
}
