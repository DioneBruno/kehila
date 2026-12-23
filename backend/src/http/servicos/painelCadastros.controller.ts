import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  AlterarCategoriaUsecase,
  DeletarCategoriaUsecase,
  IncluirCategoriaUsecase,
} from "src/@modules/servicos/categorias/categorias.usecases";
import {
  AlterarGrupoUsecase,
  AlterarServicoUsecase,
  ArvorePainelUsecase,
  DeletarGrupoUsecase,
  DeletarServicoUsecase,
  IncluirGrupoUsecase,
  IncluirServicoUsecase,
  ItemImagemUsecase,
} from "src/@modules/servicos/arvore/arvore.usecases";
import { ImportarCatalogoBaseUsecase } from "src/@modules/servicos/catalogo/catalogoBase.usecase";
import { CategoriaImagemUsecase } from "src/@modules/servicos/categorias/categoriaImagem.usecase";
import { AlterarPlanoUsecase, DeletarPlanoUsecase, IncluirPlanoUsecase, ListarPlanosUsecase } from "src/@modules/servicos/planos/planos.usecases";
import {
  AlterarCidadeAtendidaUsecase,
  DeletarCidadeAtendidaUsecase,
  IncluirCidadeAtendidaUsecase,
  ListarCidadesAtendidasUsecase,
} from "src/@modules/servicos/cidades/cidadesAtendidas.usecases";
import { buscarCidades } from "src/@modules/servicos/cidades/cidades";
import { exigirAdmin } from "../middleware/perfil.middleware";
import { ImagemGrandeInterceptor, UPLOAD_IMAGEM } from "./uploadImagem";

function camposCategoria(body: any) {
  return {
    nome: body?.nome,
    icone: body?.icone,
    ordem: body?.ordem,
    ativa: body?.ativa,
    mostrarNoInicio: body?.mostrarNoInicio,
    imagemArquivoUuid: body?.imagemArquivoUuid,
  };
}

function camposItem(body: any) {
  return {
    nome: body?.nome,
    icone: body?.icone,
    ordem: body?.ordem,
    ativo: body?.ativo,
    imagemArquivoUuid: body?.imagemArquivoUuid,
    mostrarNoInicio: body?.mostrarNoInicio,
  };
}

function camposServico(body: any) {
  return { ...camposItem(body), pedeTrajeto: body?.pedeTrajeto, aceitaMidia: body?.aceitaMidia };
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
    readonly arvorePainel: ArvorePainelUsecase,
    readonly incluirCategoria: IncluirCategoriaUsecase,
    readonly alterarCategoria: AlterarCategoriaUsecase,
    readonly deletarCategoria: DeletarCategoriaUsecase,
    readonly imagemCategoria: CategoriaImagemUsecase,
    readonly imagemItem: ItemImagemUsecase,
    readonly incluirGrupo: IncluirGrupoUsecase,
    readonly alterarGrupo: AlterarGrupoUsecase,
    readonly deletarGrupo: DeletarGrupoUsecase,
    readonly incluirServico: IncluirServicoUsecase,
    readonly alterarServico: AlterarServicoUsecase,
    readonly deletarServico: DeletarServicoUsecase,
    readonly importarCatalogoBase: ImportarCatalogoBaseUsecase,
    readonly listarPlanos: ListarPlanosUsecase,
    readonly incluirPlano: IncluirPlanoUsecase,
    readonly alterarPlano: AlterarPlanoUsecase,
    readonly deletarPlano: DeletarPlanoUsecase,
    readonly listarCidades: ListarCidadesAtendidasUsecase,
    readonly incluirCidade: IncluirCidadeAtendidaUsecase,
    readonly alterarCidade: AlterarCidadeAtendidaUsecase,
    readonly deletarCidade: DeletarCidadeAtendidaUsecase,
  ) {}

  @Get("categorias")
  async categorias(@Req() req: Request | any, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.arvorePainel.execute(req.companyUuid) });
  }

  @Post("categorias")
  async novaCategoria(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    const data = await this.incluirCategoria.execute({ companyUuid: req.companyUuid, ...camposCategoria(body) });
    return res.status(201).json({ success: true, data });
  }

  /** Imagem da categoria (antes de salvar a categoria; multipart, campo `arquivo`): passa pelo servidor, só JPG, PNG ou WebP. */
  @Post("categorias/imagem")
  @UseInterceptors(ImagemGrandeInterceptor, UPLOAD_IMAGEM)
  async enviarImagemCategoria(@Req() req: Request | any, @UploadedFile() arquivo: any, @Res() res: Response) {
    return res.status(201).json(await this.imagemCategoria.enviar(req.companyUuid, arquivo?.buffer));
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

  @Post("grupos")
  async novoGrupo(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    const data = await this.incluirGrupo.execute({ companyUuid: req.companyUuid, categoriaUuid: body?.categoriaUuid, ...camposItem(body) });
    return res.status(201).json({ success: true, data });
  }

  /** Imagem do grupo (antes de salvar o grupo; multipart, campo `arquivo`), como a da categoria. */
  @Post("grupos/imagem")
  @UseInterceptors(ImagemGrandeInterceptor, UPLOAD_IMAGEM)
  async enviarImagemGrupo(@Req() req: Request | any, @UploadedFile() arquivo: any, @Res() res: Response) {
    return res.status(201).json(await this.imagemItem.enviar(req.companyUuid, "grupo", arquivo?.buffer));
  }

  @Patch("grupos/:uuid")
  async editarGrupo(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.alterarGrupo.execute({ companyUuid: req.companyUuid, uuid, ...camposItem(body) });
    return res.status(200).json({ success: true });
  }

  @Delete("grupos/:uuid")
  async excluirGrupo(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    exigirAdmin(req);
    await this.deletarGrupo.execute({ companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }

  @Post("servicos")
  async novoServico(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    const data = await this.incluirServico.execute({ companyUuid: req.companyUuid, grupoUuid: body?.grupoUuid, ...camposServico(body) });
    return res.status(201).json({ success: true, data });
  }

  /** Imagem do serviço (antes de salvar o serviço; multipart, campo `arquivo`), como a da categoria. */
  @Post("servicos/imagem")
  @UseInterceptors(ImagemGrandeInterceptor, UPLOAD_IMAGEM)
  async enviarImagemServico(@Req() req: Request | any, @UploadedFile() arquivo: any, @Res() res: Response) {
    return res.status(201).json(await this.imagemItem.enviar(req.companyUuid, "servico", arquivo?.buffer));
  }

  @Patch("servicos/:uuid")
  async editarServico(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.alterarServico.execute({ companyUuid: req.companyUuid, uuid, ...camposServico(body) });
    return res.status(200).json({ success: true });
  }

  @Delete("servicos/:uuid")
  async excluirServico(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    exigirAdmin(req);
    await this.deletarServico.execute({ companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }

  /** Cadastra o catálogo base (seed-service-catalog.json), só acrescentando o que falta. Só admin. */
  @Post("catalogo-base")
  async catalogoBase(@Req() req: Request | any, @Res() res: Response) {
    exigirAdmin(req);
    return res.status(201).json({ success: true, data: await this.importarCatalogoBase.execute(req.companyUuid) });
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

  /** Municípios do IBGE para escolher a cidade no cadastro (busca por nome, sem acento; UF opcional). */
  @Get("municipios")
  async municipios(@Query("busca") busca: string, @Query("uf") uf: string, @Res() res: Response) {
    const texto = (v: unknown) => (typeof v === "string" ? v : "");
    return res.status(200).json({ success: true, data: buscarCidades(texto(busca), texto(uf) || undefined) });
  }

  @Get("cidades")
  async cidades(@Req() req: Request | any, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.listarCidades.execute(req.companyUuid) });
  }

  @Post("cidades")
  async novaCidade(@Req() req: Request | any, @Body() body: any, @Res() res: Response) {
    const data = await this.incluirCidade.execute({ companyUuid: req.companyUuid, cidadeIbge: body?.cidadeIbge, poligonos: body?.poligonos });
    return res.status(201).json({ success: true, data });
  }

  @Patch("cidades/:uuid")
  async editarCidade(@Req() req: Request | any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.alterarCidade.execute({ companyUuid: req.companyUuid, uuid, cidadeIbge: body?.cidadeIbge, poligonos: body?.poligonos });
    return res.status(200).json({ success: true });
  }

  @Delete("cidades/:uuid")
  async excluirCidade(@Req() req: Request | any, @Param("uuid") uuid: string, @Res() res: Response) {
    exigirAdmin(req);
    await this.deletarCidade.execute({ companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }
}
