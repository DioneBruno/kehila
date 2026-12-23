import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Endereço fixo da imagem de categoria (o app guarda em cache): `/servicos/imagens/<uuid do arquivo>`. */
export const caminhoImagemPublica = (arquivoUuid: string) => `/servicos/imagens/${arquivoUuid}`;

export type ImagemPublica = { mime: string; conteudo: NodeJS.ReadableStream };

/**
 * Imagem de categoria servida pelo backend com endereço fixo: o arquivo é imutável (imagem nova é outro uuid), então
 * pode ficar em cache para sempre. Sem empresa no request (a tag <img> não manda tenant): o uuid sorteado identifica o
 * arquivo, e só sai imagem de categoria confirmada e em uso por uma categoria não excluída.
 */
export class ImagemPublicaUsecase {
  constructor(
    private readonly hub: ConnectionHub,
    private readonly storage: StorageInterface,
  ) {}

  async abrir(arquivoUuid: unknown): Promise<ImagemPublica | null> {
    if (typeof arquivoUuid !== "string" || !UUID.test(arquivoUuid)) return null;
    const [linha] = await this.hub.database!.query(
      `SELECT a.path, a.mime FROM servico_arquivos a
       JOIN servico_categorias c ON c.imagem_arquivo_uuid = a.uuid AND c.company_uuid = a.company_uuid AND c.deleted_at IS NULL
       WHERE a.uuid = $1 AND a.dono_tipo = 'categoria' AND a.confirmado AND a.deleted_at IS NULL
       LIMIT 1`,
      [arquivoUuid.toLowerCase()],
    );
    if (!linha) return null;
    try {
      return { mime: linha.mime || "application/octet-stream", conteudo: await this.storage.download(linha.path) };
    } catch {
      // Registro sem objeto no storage: tratado como inexistente.
      return null;
    }
  }
}
