import { Body, Controller, Get, Param, Put, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { EditarPagadorUsecase } from "src/@modules/financeiro/editarPagador/editarPagador.usecase";
import { EditarValorCobrancaUsecase } from "src/@modules/financeiro/editarValorCobranca/editarValorCobranca.usecase";
import { ListarCobrancaUsecase } from "src/@modules/financeiro/listarCobranca/listarCobranca.usecase";

@Controller("cobrancas")
export class CobrancasController {
  constructor(
    readonly listarCobrancaUsecase: ListarCobrancaUsecase,
    readonly editarPagadorUsecase: EditarPagadorUsecase,
    readonly editarValorCobrancaUsecase: EditarValorCobrancaUsecase,
  ) {}

  @Put(":uuid/pagador")
  async editarPagador(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.editarPagadorUsecase.execute({
      companyUuid: req.companyUuid,
      cobrancaUuid: uuid,
      nome: body.nome,
      documento: body.documento,
      email: body.email,
      telefone: body.telefone,
    });
    return res.status(200).json({ message: "Pagador alterado com sucesso" });
  }

  @Put(":uuid/valor")
  async editarValor(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.editarValorCobrancaUsecase.execute({ companyUuid: req.companyUuid, cobrancaUuid: uuid, valor: body.valor });
    return res.status(200).json({ message: "Valor da cobrança alterado com sucesso" });
  }

  @Get()
  async listar(@Req() req: Request | any, @Query() query: any, @Res() res: Response) {
    const resultado = await this.listarCobrancaUsecase.execute({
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
}
