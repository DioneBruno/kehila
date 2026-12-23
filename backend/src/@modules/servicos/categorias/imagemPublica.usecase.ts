import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Endereço fixo da imagem de categoria, grupo ou serviço (o app guarda em cache): `/servicos/imagens/<uuid do arquivo>`. */
export const caminhoImagemPublica = (arquivoUuid: string) => `/servicos/imagens/${arquivoUuid}`;

export type ImagemPublica = { mime: string; conteudo: NodeJS.ReadableStream };

/**
 * Imagem de categoria, grupo ou serviço servida pelo backend com endereço fixo: o arquivo é imutável (imagem nova é
 * outro uuid), então pode ficar em cache para sempre. Sem empresa no request (a tag <img> não manda tenant): o uuid
 * sorteado identifica o arquivo, e só sai imagem confirmada e em uso por um item não excluído do mesmo tipo.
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
       WHERE a.uuid = $1 AND a.confirmado AND a.deleted_at IS NULL
         AND CASE a.dono_tipo
           WHEN 'categoria' THEN EXISTS (SELECT 1 FROM servico_categorias c WHERE c.imagem_arquivo_uuid = a.uuid AND c.company_uuid = a.company_uuid AND c.deleted_at IS NULL)
           WHEN 'grupo' THEN EXISTS (SELECT 1 FROM servico_grupos g WHERE g.imagem_arquivo_uuid = a.uuid AND g.company_uuid = a.company_uuid AND g.deleted_at IS NULL)
           WHEN 'servico' THEN EXISTS (SELECT 1 FROM servico_servicos s WHERE s.imagem_arquivo_uuid = a.uuid AND s.company_uuid = a.company_uuid AND s.deleted_at IS NULL)
           ELSE false
         END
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
