import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { DesfazerPagamentoManualUsecase } from "src/@modules/financeiro/desfazerPagamentoManual/desfazerPagamentoManual.usecase";
import { EditarPagamentoUsecase } from "src/@modules/financeiro/editarPagamento/editarPagamento.usecase";
import { FinanceiroQuery } from "src/@modules/financeiro/financeiro.query";
import { GerarBoletoPagamentoUsecase } from "src/@modules/financeiro/gerarBoletoPagamento/gerarBoletoPagamento.usecase";
import { InformarPagamentoManualUsecase } from "src/@modules/financeiro/informarPagamentoManual/informarPagamentoManual.usecase";
import { ListaPagamentoUsecase } from "src/@modules/financeiro/listaPagamento/listaPagamento.usecase";
import { NotificarVencimentoPagamentoUsecase } from "src/@modules/financeiro/notificarVencimentoPagamento/notificarVencimentoPagamento.usecase";
import { RemoverPagamentoUsecase } from "src/@modules/financeiro/removerPagamento/removerPagamento.usecase";
import { VerificarPagamentoUsecase } from "src/@modules/financeiro/verificarPagamento/verificarPagamento.usecase";

@Controller("pagamentos")
export class PagamentosController {
  constructor(
    readonly financeiroQuery: FinanceiroQuery,
    readonly listaPagamentoUsecase: ListaPagamentoUsecase,
    readonly editarPagamentoUsecase: EditarPagamentoUsecase,
    readonly removerPagamentoUsecase: RemoverPagamentoUsecase,
    readonly verificarPagamentoUsecase: VerificarPagamentoUsecase,
    readonly gerarBoletoPagamentoUsecase: GerarBoletoPagamentoUsecase,
    readonly informarPagamentoManualUsecase: InformarPagamentoManualUsecase,
    readonly desfazerPagamentoManualUsecase: DesfazerPagamentoManualUsecase,
    readonly notificarVencimentoPagamentoUsecase: NotificarVencimentoPagamentoUsecase,
  ) {}

  @Get()
  async listar(@Req() req: Request | any, @Query() query: any, @Res() res: Response) {
    const resultado = await this.listaPagamentoUsecase.execute({
      companyUuid: req.companyUuid,
      busca: query.busca,
      status: query.status,
      pagina: query.pagina ? parseInt(query.pagina, 10) : 1,
      porPagina: query.porPagina ? parseInt(query.porPagina, 10) : 20,
    });
    return res.status(200).json({
      success: true,
      data: resultado.dados,
      meta: { total: resultado.total },
    });
  }

  @Put(":uuid")
  async editar(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.editarPagamentoUsecase.execute({
      companyUuid: req.companyUuid,
      pagamentoUuid: uuid,
      valor: body.valor,
      vencimento: body.vencimento,
    });
    return res.status(200).json({ message: "Pagamento alterado com sucesso" });
  }

  @Delete(":uuid")
  async remover(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    await this.removerPagamentoUsecase.execute({ companyUuid: req.companyUuid, pagamentoUuid: uuid });
    return res.status(200).json({ message: "Pagamento removido com sucesso" });
  }

  @Post(":uuid/verificarPagamento")
  async verificarPagamento(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    await this.verificarPagamentoUsecase.execute({
      companyUuid: req.companyUuid,
      pagamentoUuid: uuid,
    });
    return res.status(200).json({ success: true });
  }

  @Post(":uuid/gerarBoleto")
  async gerarBoletoPagamento(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.gerarBoletoPagamentoUsecase.execute({
      companyUuid: req.companyUuid,
      pagamentoUuid: uuid,
      vencimento: body.vencimento,
    });
    return res.status(200).json({ success: true });
  }

  @Post(":uuid/informarPagamentoManual")
  async informarPagamentoManual(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    const input = {
      companyUuid: req.companyUuid,
      userUuid: req.userUuid,
      pagamentoUuid: uuid,
      valorPago: body.valorPago,
      pagoEm: body.pagoEm,
      pagoDescricao: body.pagoDescricao,
    };
    await this.informarPagamentoManualUsecase.execute(input);
    return res.status(200).json({ success: true });
  }

  @Post(":uuid/desfazerPagamentoManual")
  async desfazerPagamentoManual(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    await this.desfazerPagamentoManualUsecase.execute({ companyUuid: req.companyUuid, pagamentoUuid: uuid });
    return res.status(200).json({ success: true });
  }

  @Post("verificarPagamentoPeriodo")
  async verificarPagamentoPeriodo(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    const { dataInicial, dataFinal } = body;
    await this.financeiroQuery.verificarPagamentoPeriodo(req.companyUuid, dataInicial, dataFinal);
    return res.status(200).json({ success: true });
  }

  @Post("notificarVencimento")
  async notificarVencimento(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    const input = {
      companyUuid: req.companyUuid,
      pagamentosUuid: body.pagamentosUuid,
    };
    await this.notificarVencimentoPagamentoUsecase.execute(input);
    return res.status(200).json({ success: true });
  }
}
