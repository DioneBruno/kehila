import { Body, Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { ArquivosService } from "src/@modules/servicos/arquivos/arquivos.service";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { pessoaDoReq } from "./pessoaDoReq";

@Controller("servicos/app/arquivos")
export class AppArquivosController {
  constructor(
    readonly arquivos: ArquivosService,
    readonly pessoas: PessoasRepository,
  ) {}

  /** `interno` aqui só vale para leitura; no upload da rota /app ele é sempre false (ícone do app só pelo painel). */
  @Post("solicitar")
  async solicitar(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    const saida = await this.arquivos.solicitar(
      { companyUuid: req.companyUuid, pessoaUuid: pessoa.uuid, interno: false },
      {
        donoTipo: body?.donoTipo,
        donoUuid: body?.donoUuid,
        midia: body?.midia,
        mime: body?.mime,
        tamanhoBytes: body?.tamanhoBytes,
        duracaoSegundos: body?.duracaoSegundos,
      },
    );
    return res.status(201).json(saida);
  }

  @Post(":uuid/confirmar")
  async confirmar(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    const pessoa = await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.arquivos.confirmar({ companyUuid: req.companyUuid, pessoaUuid: pessoa.uuid, interno: false }, uuid));
  }

  @Get(":uuid/url")
  async url(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    // Equipe = usuário com cargo na empresa. Qualquer outro (externo ou sem role) é tratado como não interno.
    const interno = !!req.userPosition;
    const pessoa = interno ? await this.pessoas.porUsuario(req.companyUuid, req.userUuid) : await pessoaDoReq(req, this.pessoas);
    return res.status(200).json(await this.arquivos.urlLeitura({ companyUuid: req.companyUuid, pessoaUuid: pessoa?.uuid ?? null, interno }, uuid));
  }
}
