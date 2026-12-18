import { ApiError } from "src/@modules/shared/apiError";
import { ArquivosService, ContextoUpload } from "../arquivos/arquivos.service";
import { CategoriasRepository } from "./categorias.repository";

export const MSG_IMAGEM_FORMATO = "Envie a imagem em JPG, PNG ou WebP";
const MIMES = ["image/jpeg", "image/png", "image/webp"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Upload da imagem de categoria pelo painel (mesmo fluxo do ícone do app): só `categoria`, só equipe. */
export class CategoriaImagemUsecase {
  constructor(
    private readonly arquivos: ArquivosService,
    private readonly repository: CategoriasRepository,
  ) {}

  solicitar(companyUuid: string, body: any) {
    const mime = typeof body?.mime === "string" ? body.mime.toLowerCase() : "";
    if (!MIMES.includes(mime)) throw new ApiError(MSG_IMAGEM_FORMATO, 400);
    return this.arquivos.solicitar(this.contexto(companyUuid), {
      donoTipo: "categoria",
      donoUuid: null,
      midia: "foto",
      mime,
      tamanhoBytes: body?.tamanhoBytes,
    });
  }

  async confirmar(companyUuid: string, uuid: string) {
    if (!UUID.test(uuid) || !(await this.repository.imagemPendenteOuValida(companyUuid, uuid))) throw new ApiError("Arquivo não encontrado", 404);
    return this.arquivos.confirmar(this.contexto(companyUuid), uuid);
  }

  private contexto(companyUuid: string): ContextoUpload {
    return { companyUuid, pessoaUuid: null, interno: true };
  }
}
