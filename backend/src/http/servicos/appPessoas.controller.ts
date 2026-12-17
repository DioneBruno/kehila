import { Body, Controller, Get, Patch, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { MeuPerfilUsecase } from "src/@modules/servicos/pessoas/pessoas.usecases";

@Controller("servicos/app")
export class AppPessoasController {
  constructor(readonly perfil: MeuPerfilUsecase) {}

  @Get("eu")
  async eu(@Req() req: any, @Res() res: Response) {
    return res.status(200).json(await this.perfil.obter(req.companyUuid, req.userUuid));
  }

  @Patch("eu")
  async alterarEu(@Req() req: any, @Body() body: any, @Res() res: Response) {
    return res.status(200).json(await this.perfil.alterar(req.companyUuid, req.userUuid, body));
  }
}
