import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { ImagemPublicaUsecase } from "src/@modules/servicos/categorias/imagemPublica.usecase";

/** Um ano: o arquivo nunca muda (imagem nova ganha outro uuid). */
const CACHE_IMUTAVEL = "public, max-age=31536000, immutable";

/** Fora do DominioMiddleware: a tag <img> do app não manda tenant. */
@Controller("servicos/imagens")
export class ImagensPublicasController {
  constructor(readonly imagens: ImagemPublicaUsecase) {}

  @Get(":uuid")
  async imagem(@Param("uuid") uuid: string, @Res() res: Response) {
    const imagem = await this.imagens.abrir(uuid);
    if (!imagem) return res.status(404).json({ message: "Imagem não encontrada" });
    res.status(200).type(imagem.mime).setHeader("Cache-Control", CACHE_IMUTAVEL);
    imagem.conteudo.on("error", () => res.destroy());
    imagem.conteudo.pipe(res);
  }
}
