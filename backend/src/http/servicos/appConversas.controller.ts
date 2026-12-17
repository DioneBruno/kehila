import { Body, Controller, Get, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import {
  EnviarMensagemUsecase,
  IniciarInteresseUsecase,
  ListarConversasUsecase,
  ListarMensagensUsecase,
  MarcarLidasUsecase,
} from "src/@modules/servicos/conversas/conversas.usecases";
import { pessoaDoReq } from "./pessoaDoReq";

@Controller("servicos/app")
export class AppConversasController {
  constructor(
    readonly interesse: IniciarInteresseUsecase,
    readonly listar: ListarConversasUsecase,
    readonly mensagens: ListarMensagensUsecase,
    readonly enviar: EnviarMensagemUsecase,
    readonly lidas: MarcarLidasUsecase,
    readonly pessoas: PessoasRepository,
  ) {}

  @Post("prestador/pedidos/:uuid/interesse")
  async tenhoInteresse(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(201).json(await this.interesse.execute(req.companyUuid, pessoa.uuid, uuid, body));
  }

  @Get("conversas")
  async conversas(@Req() req: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.listar.execute(req.companyUuid, pessoa.uuid));
  }

  @Get("conversas/:uuid/mensagens")
  async listarMensagens(@Req() req: any, @Param("uuid") uuid: string, @Query("antesDe") antesDe: unknown, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.mensagens.execute(req.companyUuid, pessoa.uuid, uuid, antesDe));
  }

  @Post("conversas/:uuid/mensagens")
  async enviarMensagem(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(201).json(await this.enviar.execute(req.companyUuid, pessoa.uuid, uuid, body));
  }

  @Post("conversas/:uuid/lidas")
  async marcarLidas(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.lidas.execute(req.companyUuid, pessoa.uuid, uuid));
  }
}
