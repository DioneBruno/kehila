import { Body, Controller, Get, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { AvaliarPedidoUsecase } from "src/@modules/servicos/avaliacoes/avaliacoes.usecases";
import { RegistrarNaoRealizadoUsecase } from "src/@modules/servicos/ocorrencias/ocorrencias.usecases";
import { CancelarPedidoUsecase, ContratarPrestadorUsecase } from "src/@modules/servicos/pedidos/acoesPedido.usecases";
import { ContatoPedidoUsecase, DetalharPedidoClienteUsecase, ListarMeusPedidosUsecase } from "src/@modules/servicos/pedidos/consultasPedido.usecases";
import { coordenadasValidas, CriarPedidoUsecase } from "src/@modules/servicos/pedidos/criarPedido.usecase";
import { LocalizarCidadeUsecase } from "src/@modules/servicos/cidades/cidadesAtendidas.usecases";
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
    readonly contratar: ContratarPrestadorUsecase,
    readonly contato: ContatoPedidoUsecase,
    readonly avaliar: AvaliarPedidoUsecase,
    readonly naoRealizado: RegistrarNaoRealizadoUsecase,
    readonly localizarCidade: LocalizarCidadeUsecase,
  ) {}

  /** Cidade atendida cujo perímetro contém o ponto (o app mostra antes de enviar); `cidade: null` se fica fora. */
  @Get("cidade-do-local")
  async cidadeDoLocal(@Req() req: any, @Query("latitude") latitude: string, @Query("longitude") longitude: string, @Res() res: Response) {
    const ponto = coordenadasValidas(latitude, longitude);
    if (ponto.latitude === null || ponto.longitude === null) return res.status(200).json({ cidade: null });
    const cidade = await this.localizarCidade.execute(req.companyUuid, { latitude: ponto.latitude, longitude: ponto.longitude });
    return res.status(200).json({ cidade });
  }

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

  @Post(":uuid/contratar")
  async contratarPrestador(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.contratar.execute(req.companyUuid, pessoa.uuid, garantirUuid(uuid, "Pedido não encontrado"), body));
  }

  @Get(":uuid/contato")
  async contatoLiberado(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.contato.execute(req.companyUuid, pessoa.uuid, garantirUuid(uuid, "Pedido não encontrado")));
  }

  @Post(":uuid/avaliar")
  async avaliarPedido(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.avaliar.execute(req.companyUuid, pessoa.uuid, garantirUuid(uuid, "Pedido não encontrado"), body));
  }

  @Post(":uuid/nao-realizado")
  async naoRealizadoPedido(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.naoRealizado.execute(req.companyUuid, pessoa.uuid, garantirUuid(uuid, "Pedido não encontrado"), body));
  }
}
