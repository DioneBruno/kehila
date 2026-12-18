import { ArquivosService } from "../arquivos/arquivos.service";

export const MSG_IMAGEM_FORMATO = "Envie a imagem em JPG, PNG ou WebP";

/** Imagem de categoria enviada pelo painel: passa pelo servidor (sem CORS no bucket), só JPG, PNG ou WebP. */
export class CategoriaImagemUsecase {
  constructor(private readonly arquivos: ArquivosService) {}

  enviar(companyUuid: string, buffer: unknown): Promise<{ uuid: string }> {
    return this.arquivos.gravarDaEmpresa(companyUuid, "categoria", buffer, ["image/jpeg", "image/png", "image/webp"], MSG_IMAGEM_FORMATO);
  }
}
