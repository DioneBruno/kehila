import { Controller, Get, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { buscarCidades } from "src/@modules/servicos/cidades/cidades";
import { ConfigServicos } from "src/@modules/servicos/config/configServicos";
import { ConfigServicosRepository } from "src/@modules/servicos/config/config.repository";

const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");

@Controller("servicos/publico")
export class PublicoController {
  constructor(
    readonly config: ConfigServicos,
    readonly configRepository: ConfigServicosRepository,
  ) {}

  @Get("cidades")
  async cidades(@Query("busca") busca: string, @Query("uf") uf: string, @Res() res: Response) {
    return res.status(200).json(buscarCidades(texto(busca), texto(uf) || undefined));
  }

  @Get("categorias")
  async categorias(@Req() req: any, @Res() res: Response) {
    return res.status(200).json(await this.configRepository.categoriasAtivas(req.companyUuid));
  }

  @Get("layout")
  async layout(@Req() req: any, @Res() res: Response) {
    return res.status(200).json(await this.config.layout(req.companyUuid));
  }

  @Get("manifest.webmanifest")
  async manifest(@Req() req: any, @Res() res: Response) {
    const manifest = await this.config.manifest(req.companyUuid);
    return res.status(200).type("application/manifest+json").send(JSON.stringify(manifest));
  }
}
