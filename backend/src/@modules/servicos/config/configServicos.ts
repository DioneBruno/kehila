import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { LIMITES_MIDIA } from "../shared/servicos.tipos";
import { CategoriaPublicaNo } from "../arvore/arvore.repository";
import { ArvorePublicaUsecase } from "../arvore/arvore.usecases";
import { ConfigServicosRepository } from "./config.repository";

export const COR_PRIMARIA_PADRAO = "#1976d2";
const URL_EXPIRA_EM_SEGUNDOS = 24 * 60 * 60;

export type LayoutServicos = {
  nomeApp: string;
  corPrimaria: string;
  iconeUrl: string | null;
  googleClientId: string | null;
  googleMapsKey: string | null;
  limites: typeof LIMITES_MIDIA;
};

/** Client ID salvo pela empresa ou, sem ele, o padrão do ambiente. */
const clientIdGoogle = (config: { googleClientId: string | null } | null) => config?.googleClientId || process.env.SERVICOS_GOOGLE_CLIENT_ID || null;

/** Chave do Maps JavaScript API da empresa ou, sem ela, a do ambiente; `null` faz o app usar o mapa do OpenStreetMap. */
const chaveMapsGoogle = (config: { googleMapsKey: string | null } | null) => config?.googleMapsKey || process.env.SERVICOS_GOOGLE_MAPS_KEY || null;

export class ConfigServicos {
  constructor(
    private readonly repository: ConfigServicosRepository,
    private readonly storage: StorageInterface,
    private readonly arvorePublica: ArvorePublicaUsecase,
  ) {}

  /** Árvore visível do app (categoria → grupo → serviço); a imagem sai como URL assinada (mesma validade do ícone). */
  async categoriasPublicas(companyUuid: string): Promise<CategoriaPublicaNo[]> {
    return this.arvorePublica.execute(companyUuid);
  }

  async layout(companyUuid: string): Promise<LayoutServicos> {
    const config = await this.repository.buscar(companyUuid);
    const nomeApp = config?.nomeApp || (await this.repository.nomeEmpresa(companyUuid));
    let iconeUrl: string | null = null;
    if (config?.iconeArquivoUuid) {
      const caminho = await this.repository.caminhoIcone(companyUuid, config.iconeArquivoUuid);
      if (caminho) iconeUrl = await this.storage.generatePresignerUrl(caminho, URL_EXPIRA_EM_SEGUNDOS);
    }
    const googleClientId = clientIdGoogle(config);
    const googleMapsKey = chaveMapsGoogle(config);
    return { nomeApp, corPrimaria: config?.corPrimaria || COR_PRIMARIA_PADRAO, iconeUrl, googleClientId, googleMapsKey, limites: LIMITES_MIDIA };
  }

  /** Client ID do Google da empresa (ou o padrão do ambiente); `null` desliga o login com Google. */
  async googleClientId(companyUuid: string): Promise<string | null> {
    return clientIdGoogle(await this.repository.buscar(companyUuid));
  }

  /**
   * `origem` (ex.: https://app.exemplo.com.br) é a do request, já validada como domínio da empresa pelo DominioMiddleware.
   * Com ela, ícones padrão, start_url e scope saem absolutos; sem ela, relativos.
   */
  async manifest(companyUuid: string, origem?: string | null) {
    const { nomeApp, corPrimaria, iconeUrl } = await this.layout(companyUuid);
    const base = origem && /^https?:\/\/[^/\s]+$/i.test(origem) ? origem.toLowerCase() : "";
    const icons = iconeUrl
      ? [
          { src: iconeUrl, sizes: "192x192", type: "image/png" },
          { src: iconeUrl, sizes: "512x512", type: "image/png" },
        ]
      : [
          { src: `${base}/icons/icon-192x192.png`, sizes: "192x192", type: "image/png" },
          { src: `${base}/icons/icon-512x512.png`, sizes: "512x512", type: "image/png" },
        ];
    return {
      name: nomeApp,
      short_name: nomeApp.slice(0, 12),
      start_url: `${base}/`,
      ...(base ? { scope: `${base}/` } : {}),
      display: "standalone",
      theme_color: corPrimaria,
      background_color: "#ffffff",
      icons,
    };
  }
}
