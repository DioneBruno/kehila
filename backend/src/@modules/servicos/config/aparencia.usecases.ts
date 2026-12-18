import { ApiError } from "src/@modules/shared/apiError";
import { ArquivosService, ContextoUpload } from "../arquivos/arquivos.service";
import { ConfigServicos } from "./configServicos";
import { ConfigServicosRepository } from "./config.repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GOOGLE_CLIENT_ID = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/;
const COR = /^#[0-9A-Fa-f]{6}$/;
export const MSG_NOME_APP = "Informe o nome do app (até 60 caracteres)";
export const MSG_COR = "Cor inválida. Use #RRGGBB";
export const MSG_GOOGLE_CLIENT_ID = "Client ID do Google inválido";
export const MSG_ICONE_PNG = "Envie o ícone em PNG";

/** Layout e manifest são lidos direto do banco a cada chamada (sem cache), então salvar já vale para o app. */
export class AparenciaUsecase {
  constructor(
    private readonly repository: ConfigServicosRepository,
    private readonly config: ConfigServicos,
  ) {}

  async obter(companyUuid: string) {
    const { nomeApp, corPrimaria, iconeUrl } = await this.config.layout(companyUuid);
    const salvo = await this.repository.buscar(companyUuid);
    return { nomeApp, corPrimaria, iconeArquivoUuid: salvo?.iconeArquivoUuid ?? null, iconeUrl, googleClientId: salvo?.googleClientId ?? null };
  }

  async salvar(companyUuid: string, body: any) {
    const nomeApp = typeof body?.nomeApp === "string" ? body.nomeApp.trim() : "";
    if (!nomeApp || nomeApp.length > 60) throw new ApiError(MSG_NOME_APP, 400);
    if (typeof body?.corPrimaria !== "string" || !COR.test(body.corPrimaria)) throw new ApiError(MSG_COR, 400);
    let iconeArquivoUuid: string | null;
    if (body.iconeArquivoUuid === undefined) {
      iconeArquivoUuid = (await this.repository.buscar(companyUuid))?.iconeArquivoUuid ?? null;
    } else if (body.iconeArquivoUuid === null) {
      iconeArquivoUuid = null;
    } else {
      if (typeof body.iconeArquivoUuid !== "string" || !UUID.test(body.iconeArquivoUuid) || !(await this.repository.iconeValido(companyUuid, body.iconeArquivoUuid))) {
        throw new ApiError("Arquivo inválido", 400);
      }
      iconeArquivoUuid = body.iconeArquivoUuid.toLowerCase();
    }
    const googleClientId = this.googleClientId(body.googleClientId);
    await this.repository.salvar(companyUuid, { nomeApp, corPrimaria: body.corPrimaria, iconeArquivoUuid, googleClientId });
    return this.obter(companyUuid);
  }

  /** Vazio/ausente → null (usa o padrão do ambiente); senão precisa ter o formato de um Client ID do Google. */
  private googleClientId(valor: unknown): string | null {
    if (valor === undefined || valor === null) return null;
    if (typeof valor !== "string") throw new ApiError(MSG_GOOGLE_CLIENT_ID, 400);
    const id = valor.trim();
    if (!id) return null;
    if (id.length > 200 || !GOOGLE_CLIENT_ID.test(id)) throw new ApiError(MSG_GOOGLE_CLIENT_ID, 400);
    return id;
  }
}

/** Upload do ícone do app pelo painel (fluxo da Task 7): só `icone_app`, só PNG, só equipe. */
export class IconeAppUsecase {
  constructor(
    private readonly arquivos: ArquivosService,
    private readonly repository: ConfigServicosRepository,
  ) {}

  solicitar(companyUuid: string, body: any) {
    if (typeof body?.mime !== "string" || body.mime.toLowerCase() !== "image/png") throw new ApiError(MSG_ICONE_PNG, 400);
    return this.arquivos.solicitar(this.contexto(companyUuid), {
      donoTipo: "icone_app",
      donoUuid: null,
      midia: "foto",
      mime: "image/png",
      tamanhoBytes: body?.tamanhoBytes,
    });
  }

  async confirmar(companyUuid: string, uuid: string) {
    if (!UUID.test(uuid) || !(await this.repository.iconePendenteOuValido(companyUuid, uuid))) throw new ApiError("Arquivo não encontrado", 404);
    return this.arquivos.confirmar(this.contexto(companyUuid), uuid);
  }

  private contexto(companyUuid: string): ContextoUpload {
    return { companyUuid, pessoaUuid: null, interno: true };
  }
}
