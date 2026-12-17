import { Body, Controller, Get, Param, Post, Put, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { SalvarPerfilPrestadorUsecase } from "src/@modules/servicos/prestadores/prestadores.usecases";
import { DetalharPedidoPrestadorUsecase, ListarPedidosPrestadorUsecase, ListarTrabalhosPrestadorUsecase } from "src/@modules/servicos/pedidos/consultasPedido.usecases";
import { FinalizarServicoUsecase } from "src/@modules/servicos/pedidos/acoesPedido.usecases";
import { garantirUuid } from "src/@modules/servicos/shared/garantirUuid";
import { pessoaDoReq } from "./pessoaDoReq";

@Controller("servicos/app")
export class AppPrestadorController {
  constructor(
    readonly salvarPerfil: SalvarPerfilPrestadorUsecase,
    readonly pessoas: PessoasRepository,
    readonly listarPedidos: ListarPedidosPrestadorUsecase,
    readonly detalharPedido: DetalharPedidoPrestadorUsecase,
    readonly listarTrabalhos: ListarTrabalhosPrestadorUsecase,
    readonly finalizar: FinalizarServicoUsecase,
  ) {}

  @Put("prestador")
  async salvar(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.salvarPerfil.execute(req.companyUuid, pessoa, body));
  }

  @Get("prestador/pedidos")
  async pedidosDisponiveis(@Req() req: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.listarPedidos.execute(req.companyUuid, pessoa.uuid));
  }

  @Get("prestador/pedidos/:uuid")
  async pedidoDisponivel(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.detalharPedido.execute(req.companyUuid, pessoa.uuid, garantirUuid(uuid, "Pedido não encontrado")));
  }

  @Get("prestador/trabalhos")
  async trabalhos(@Req() req: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.listarTrabalhos.execute(req.companyUuid, pessoa.uuid));
  }

  @Post("prestador/trabalhos/:uuid/finalizar")
  async finalizarTrabalho(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.finalizar.execute(req.companyUuid, pessoa.uuid, garantirUuid(uuid, "Pedido não encontrado")));
  }
}
