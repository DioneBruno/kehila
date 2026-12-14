import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { AbrirBoletoUsecase } from "src/@modules/financeiro/abrirBoleto/abrirBoleto.usecase";

/** Rota pública: o pagador abre o boleto pelo link, sem login. O acesso depende da chave aleatória do link. */
@Controller("boletos")
export class BoletosController {
  constructor(readonly abrirBoletoUsecase: AbrirBoletoUsecase) {}

  @Get(":pagamentoUuid/:chave")
  async abrir(@Param("pagamentoUuid") pagamentoUuid: string, @Param("chave") chave: string, @Res() res: Response) {
    const pdf = await this.abrirBoletoUsecase.execute({ pagamentoUuid, chave });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="boleto.pdf"');
    res.setHeader("Cache-Control", "private, no-store");
    return res.send(pdf);
  }
}
