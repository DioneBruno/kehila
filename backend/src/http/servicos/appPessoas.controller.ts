import { Body, Controller, Get, Patch, Post, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { MeuPerfilUsecase } from "src/@modules/servicos/pessoas/pessoas.usecases";
import { ConectarGoogleUsecase } from "src/@modules/servicos/google/google.usecases";

@Controller("servicos/app")
export class AppPessoasController {
  constructor(
    readonly perfil: MeuPerfilUsecase,
    readonly conectarGoogle: ConectarGoogleUsecase,
  ) {}

  @Get("eu")
  async eu(@Req() req: any, @Res() res: Response) {
    return res.status(200).json(await this.perfil.obter(req.companyUuid, req.userUuid));
  }

  @Patch("eu")
  async alterarEu(@Req() req: any, @Body() body: any, @Res() res: Response) {
    return res.status(200).json(await this.perfil.alterar(req.companyUuid, req.userUuid, body));
  }

  @Post("eu/google")
  async conectarGoogleEu(@Req() req: any, @Body() body: any, @Res() res: Response) {
    await this.conectarGoogle.execute({ companyUuid: req.companyUuid, userUuid: req.userUuid, credential: body?.credential });
    return res.status(204).send();
  }
}
