import { Body, Controller, Delete, Get, Param, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  AlterarCategoriaUsecase,
  DeletarCategoriaUsecase,
  IncluirCategoriaUsecase,
  ListarCategoriasUsecase,
} from "src/@modules/servicos/categorias/categorias.usecases";
import { CategoriaImagemUsecase } from "src/@modules/servicos/categorias/categoriaImagem.usecase";
import { AlterarPlanoUsecase, DeletarPlanoUsecase, IncluirPlanoUsecase, ListarPlanosUsecase } from "src/@modules/servicos/planos/planos.usecases";
import { exigirAdmin } from "../middleware/perfil.middleware";

function camposCategoria(body: any) {
  return { nome: body?.nome, icone: body?.icone, ordem: body?.ordem, ativa: body?.ativa, imagemArquivoUuid: body?.imagemArquivoUuid };
}

function camposPlano(body: any) {
  return {
    nome: body?.nome,
    prioridade: body?.prioridade,
    atrasoAvisoMinutos: body?.atrasoAvisoMinutos,
    valorMensal: body?.valorMensal,
    diasGratis: body?.diasGratis,
    ativo: body?.ativo,
  };
}

@Controller("servicos/painel")
export class PainelCadastrosController {
  constructor(
    readonly listarCategorias: ListarCategoriasUsecase,
    readonly incluirCategoria: IncluirCategoriaUsecase,
    readonly alterarCategoria: AlterarCategoriaUsecase,
    readonly deletarCategoria: DeletarCategoriaUsecase,
    readonly imagemCategoria: CategoriaImagemUsecase,
    readonly listarPlanos: ListarPlanosUsecase,
    readonly incluirPlano: IncluirPlanoUsecase,
    readonly alterarPlano: AlterarPlanoUsecase,
    readonly deletarPlano: DeletarPlanoUsecase,
  ) {}

  @Get("categorias")
  async categorias(@Req() req: Request | any, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.listarCategorias.execute(req.companyUuid) });
  }

  @Post("categorias")
  async novaCategoria(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    const data = await this.incluirCategoria.execute({ companyUuid: req.companyUuid, ...camposCategoria(body) });
    return res.status(201).json({ success: true, data });
  }

  /** Upload da imagem da categoria (antes de salvar a categoria): só JPG, PNG ou WebP, só equipe. */
  @Post("categorias/imagem/solicitar")
  async solicitarImagemCategoria(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    return res.status(201).json(await this.imagemCategoria.solicitar(req.companyUuid, body));
  }

  @Post("categorias/imagem/:uuid/confirmar")
  async confirmarImagemCategoria(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    return res.status(200).json(await this.imagemCategoria.confirmar(req.companyUuid, uuid));
  }

  @Patch("categorias/:uuid")
  async editarCategoria(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.alterarCategoria.execute({ companyUuid: req.companyUuid, uuid, ...camposCategoria(body) });
    return res.status(200).json({ success: true });
  }

  @Delete("categorias/:uuid")
  async excluirCategoria(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    exigirAdmin(req);
    await this.deletarCategoria.execute({ companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }

  @Get("planos")
  async planos(@Req() req: Request | any, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.listarPlanos.execute(req.companyUuid) });
  }

  @Post("planos")
  async novoPlano(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    const data = await this.incluirPlano.execute({ companyUuid: req.companyUuid, ...camposPlano(body) });
    return res.status(201).json({ success: true, data });
  }

  @Patch("planos/:uuid")
  async editarPlano(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.alterarPlano.execute({ companyUuid: req.companyUuid, uuid, ...camposPlano(body) });
    return res.status(200).json({ success: true });
  }

  @Delete("planos/:uuid")
  async excluirPlano(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    exigirAdmin(req);
    await this.deletarPlano.execute({ companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }
}
