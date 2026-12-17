import { Body, Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { CancelarPedidoUsecase } from "src/@modules/servicos/pedidos/acoesPedido.usecases";
import { DetalharPedidoClienteUsecase, ListarMeusPedidosUsecase } from "src/@modules/servicos/pedidos/consultasPedido.usecases";
import { CriarPedidoUsecase } from "src/@modules/servicos/pedidos/criarPedido.usecase";
import { garantirUuid } from "src/@modules/servicos/shared/garantirUuid";
import { pessoaDoReq } from "./pessoaDoReq";

@Controller("servicos/app/pedidos")
export class AppPedidosController {
  constructor(
    readonly criar: CriarPedidoUsecase,
    readonly listarMeus: ListarMeusPedidosUsecase,
    readonly detalhar: DetalharPedidoClienteUsecase,
    readonly cancelar: CancelarPedidoUsecase,
    readonly pessoas: PessoasRepository,
  ) {}

  @Post()
  async criarPedido(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(201).json(await this.criar.execute(req.companyUuid, pessoa, body));
  }

  @Get("meus")
  async meus(@Req() req: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.listarMeus.execute(req.companyUuid, pessoa.uuid));
  }

  @Get(":uuid")
  async detalhe(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.detalhar.execute(req.companyUuid, pessoa.uuid, garantirUuid(uuid, "Pedido não encontrado")));
  }

  @Post(":uuid/cancelar")
  async cancelarPedido(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.cancelar.execute(req.companyUuid, pessoa.uuid, garantirUuid(uuid, "Pedido não encontrado")));
  }
}
