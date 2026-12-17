import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { PainelPrestadoresUsecase } from "src/@modules/servicos/prestadores/prestadores.usecases";

@Controller("servicos/painel/prestadores")
export class PainelPrestadoresController {
  constructor(readonly prestadores: PainelPrestadoresUsecase) {}

  @Get()
  async listar(@Req() req: any, @Query() query: any, @Res() res: Response) {
    const { data, meta } = await this.prestadores.listar(req.companyUuid, query ?? {});
    return res.status(200).json({ success: true, data, meta });
  }

  @Get(":uuid")
  async obter(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.prestadores.obter(req.companyUuid, uuid) });
  }

  @Post(":uuid/aprovar")
  async aprovar(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.prestadores.aprovar(req.companyUuid, uuid, req.userUuid, body?.planoUuid);
    return res.status(200).json({ success: true });
  }

  @Post(":uuid/recusar")
  async recusar(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.prestadores.recusar(req.companyUuid, uuid, body?.motivo);
    return res.status(200).json({ success: true });
  }

  @Post(":uuid/suspender")
  async suspender(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.prestadores.suspender(req.companyUuid, uuid, body?.motivo);
    return res.status(200).json({ success: true });
  }

  @Post(":uuid/reativar")
  async reativar(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    await this.prestadores.reativar(req.companyUuid, uuid, req.userUuid);
    return res.status(200).json({ success: true });
  }

  @Patch(":uuid/plano")
  async plano(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.prestadores.alterarPlano(req.companyUuid, uuid, body?.planoUuid);
    return res.status(200).json({ success: true });
  }
}
