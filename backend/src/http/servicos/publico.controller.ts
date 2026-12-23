import { Body, Controller, Get, Post, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { buscarCidades } from "src/@modules/servicos/cidades/cidades";
import { ConfigServicos } from "src/@modules/servicos/config/configServicos";
import { CadastrarClienteEmailUsecase, CadastrarClienteUsecase } from "src/@modules/servicos/pessoas/pessoas.usecases";
import { EntrarComGoogleUsecase } from "src/@modules/servicos/google/google.usecases";
import { GenerateTokenAuthenticationRandomCodeRepository } from "src/@modules/auth/generateTokenAuthenticationRandomCode/generateTokenAuthenticationRandomCodeRepository";
import { TrustedDeviceUsecase } from "src/@modules/auth/trustedDevice/trustedDevice.usecase";

const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");

@Controller("servicos/publico")
export class PublicoController {
  constructor(
    readonly config: ConfigServicos,
    readonly cadastrarCliente: CadastrarClienteUsecase,
    readonly cadastrarClienteEmail: CadastrarClienteEmailUsecase,
    readonly entrarComGoogle: EntrarComGoogleUsecase,
    readonly tokens: GenerateTokenAuthenticationRandomCodeRepository,
    readonly aparelhos: TrustedDeviceUsecase,
  ) {}

  @Get("cidades")
  async cidades(@Query("busca") busca: string, @Query("uf") uf: string, @Res() res: Response) {
    return res.status(200).json(buscarCidades(texto(busca), texto(uf) || undefined));
  }

  /**
   * Resposta estável (sem URL assinada): o Express manda ETag e devolve 304 quando o app já tem a versão atual.
   * `no-cache` faz o navegador guardar e sempre conferir; Vary, porque a empresa vem destes headers.
   */
  @Get("categorias")
  async categorias(@Req() req: any, @Res() res: Response) {
    const arvore = await this.config.categoriasPublicas(req.companyUuid);
    res.setHeader("Cache-Control", "no-cache");
    res.vary("Origin").vary("Tenant").vary("Platform");
    return res.status(200).json(arvore);
  }

  @Get("layout")
  async layout(@Req() req: any, @Res() res: Response) {
    return res.status(200).json(await this.config.layout(req.companyUuid));
  }

  @Get("manifest.webmanifest")
  async manifest(@Req() req: any, @Res() res: Response) {
    // A origin só identifica a empresa (e foi validada) quando não há header `platform` (ver DominioMiddleware).
    const origem = req.headers["platform"] ? null : texto(req.headers["origin"]) || null;
    const manifest = await this.config.manifest(req.companyUuid, origem);
    return res.status(200).type("application/manifest+json").send(JSON.stringify(manifest));
  }

  @Post("cadastro")
  async cadastro(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const data = await this.cadastrarCliente.execute({ companyUuid: req.companyUuid, nome: body?.nome, telefone: body?.telefone, tipo: body?.tipo, ip: req.ip });
    return res.status(201).json(data);
  }

  /** Cadastro por nome, e-mail e senha (sem celular): já entra, respondendo como o login (`token` e, com `trustDevice: true`, `deviceToken`). */
  @Post("cadastro-email")
  async cadastroEmail(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const { userUuid } = await this.cadastrarClienteEmail.execute({
      companyUuid: req.companyUuid,
      nome: body?.nome,
      email: body?.email,
      senha: body?.senha,
      tipo: body?.tipo,
      ip: req.ip,
    });
    return res.status(201).json(await this.entrar(req, userUuid, body?.trustDevice === true));
  }

  /** Entrar com Google: responde como o login por código (`token` e, com `trustDevice: true`, `deviceToken`). */
  @Post("google")
  async google(@Req() req: any, @Body() body: any, @Res() res: Response) {
    const { userUuid } = await this.entrarComGoogle.execute({ companyUuid: req.companyUuid, credential: body?.credential, ip: req.ip });
    return res.status(200).json(await this.entrar(req, userUuid, body?.trustDevice === true));
  }

  private async entrar(req: any, userUuid: string, confiarAparelho: boolean): Promise<{ token: string; deviceToken?: string }> {
    const result: { token: string; deviceToken?: string } = await this.tokens.gerarTokenAuthentication(req.companyUuid, userUuid);
    if (confiarAparelho) {
      result.deviceToken = await this.aparelhos.emitir({ companyUuid: req.companyUuid, userUuid, deviceName: req.headers["user-agent"] ?? null });
    }
    return result;
  }
}
