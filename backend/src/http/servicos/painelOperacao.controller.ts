import { Body, Controller, Get, Param, Post, Put, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { AparenciaUsecase, IconeAppUsecase } from "src/@modules/servicos/config/aparencia.usecases";
import { PainelAvaliacoesUsecase } from "src/@modules/servicos/avaliacoes/avaliacoes.usecases";
import { PainelOcorrenciasUsecase } from "src/@modules/servicos/ocorrencias/ocorrencias.usecases";
import { PainelPedidosUsecase } from "src/@modules/servicos/pedidos/painelPedidos.usecases";

@Controller("servicos/painel")
export class PainelOperacaoController {
  constructor(
    readonly pedidos: PainelPedidosUsecase,
    readonly ocorrencias: PainelOcorrenciasUsecase,
    readonly avaliacoes: PainelAvaliacoesUsecase,
    readonly aparencia: AparenciaUsecase,
    readonly icone: IconeAppUsecase,
  ) {}

  @Get("pedidos")
  async listarPedidos(@Req() req: any, @Query() query: any, @Res() res: Response) {
    const { data, meta } = await this.pedidos.listar(req.companyUuid, query ?? {});
    return res.status(200).json({ success: true, data, meta });
  }

  @Get("pedidos/:uuid")
  async pedido(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.pedidos.obter(req.companyUuid, uuid) });
  }

  @Get("ocorrencias")
  async listarOcorrencias(@Req() req: any, @Query() query: any, @Res() res: Response) {
    const { data, meta } = await this.ocorrencias.listar(req.companyUuid, query ?? {});
    return res.status(200).json({ success: true, data, meta });
  }

  @Get("ocorrencias/:uuid")
  async ocorrencia(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.ocorrencias.obter(req.companyUuid, uuid) });
  }

  @Post("ocorrencias/:uuid/resolver")
  async resolver(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.ocorrencias.resolver(req.companyUuid, uuid, req.userUuid ?? null, body);
    return res.status(200).json({ success: true });
  }

  @Get("avaliacoes")
  async listarAvaliacoes(@Req() req: any, @Query() query: any, @Res() res: Response) {
    const { data, meta } = await this.avaliacoes.listar(req.companyUuid, query ?? {});
    return res.status(200).json({ success: true, data, meta });
  }

  @Post("avaliacoes/:uuid/ocultar-comentario")
  async ocultar(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    await this.avaliacoes.ocultarComentario(req.companyUuid, uuid);
    return res.status(200).json({ success: true });
  }

  @Post("avaliacoes/:uuid/exibir-comentario")
  async exibir(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    await this.avaliacoes.exibirComentario(req.companyUuid, uuid);
    return res.status(200).json({ success: true });
  }

  @Get("aparencia")
  async obterAparencia(@Req() req: any, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.aparencia.obter(req.companyUuid) });
  }

  @Put("aparencia")
  async salvarAparencia(@Req() req: any, @Body() body: any, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.aparencia.salvar(req.companyUuid, body) });
  }

  /** Upload do ícone do app: aceita só `icone_app` em PNG. */
  @Post("arquivos/icone-app/solicitar")
  async solicitarIcone(@Req() req: any, @Body() body: any, @Res() res: Response) {
    return res.status(201).json(await this.icone.solicitar(req.companyUuid, body));
  }

  @Post("arquivos/icone-app/:uuid/confirmar")
  async confirmarIcone(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    return res.status(200).json(await this.icone.confirmar(req.companyUuid, uuid));
  }
}
