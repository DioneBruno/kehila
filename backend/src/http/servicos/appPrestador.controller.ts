import { Body, Controller, Put, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { SalvarPerfilPrestadorUsecase } from "src/@modules/servicos/prestadores/prestadores.usecases";
import { pessoaDoReq } from "./pessoaDoReq";

@Controller("servicos/app")
export class AppPrestadorController {
  constructor(
    readonly salvarPerfil: SalvarPerfilPrestadorUsecase,
    readonly pessoas: PessoasRepository,
  ) {}

  @Put("prestador")
  async salvar(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.salvarPerfil.execute(req.companyUuid, pessoa, body));
  }
}
