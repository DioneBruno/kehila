import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { LIMITES_MIDIA } from "../shared/servicos.tipos";
import { ConfigServicosRepository } from "./config.repository";

export const COR_PRIMARIA_PADRAO = "#1976d2";
const URL_EXPIRA_EM_SEGUNDOS = 24 * 60 * 60;

export type LayoutServicos = {
  nomeApp: string;
  corPrimaria: string;
  iconeUrl: string | null;
  limites: typeof LIMITES_MIDIA;
};

export class ConfigServicos {
  constructor(
    private readonly repository: ConfigServicosRepository,
    private readonly storage: StorageInterface,
  ) {}

  async layout(companyUuid: string): Promise<LayoutServicos> {
    const config = await this.repository.buscar(companyUuid);
    const nomeApp = config?.nomeApp || (await this.repository.nomeEmpresa(companyUuid));
    let iconeUrl: string | null = null;
    if (config?.iconeArquivoUuid) {
      const caminho = await this.repository.caminhoIcone(companyUuid, config.iconeArquivoUuid);
      if (caminho) iconeUrl = await this.storage.generatePresignerUrl(caminho, URL_EXPIRA_EM_SEGUNDOS);
    }
    return { nomeApp, corPrimaria: config?.corPrimaria || COR_PRIMARIA_PADRAO, iconeUrl, limites: LIMITES_MIDIA };
  }

  async manifest(companyUuid: string) {
    const { nomeApp, corPrimaria, iconeUrl } = await this.layout(companyUuid);
    const icons = iconeUrl
      ? [
          { src: iconeUrl, sizes: "192x192", type: "image/png" },
          { src: iconeUrl, sizes: "512x512", type: "image/png" },
        ]
      : [
          { src: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
        ];
    return {
      name: nomeApp,
      short_name: nomeApp.slice(0, 12),
      start_url: "/",
      display: "standalone",
      theme_color: corPrimaria,
      background_color: "#ffffff",
      icons,
    };
  }
}
