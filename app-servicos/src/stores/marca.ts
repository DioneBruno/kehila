import { defineStore } from "pinia";
import { setCssVar } from "quasar";
import { servicosHttp } from "src/@modules/http/servicos.http";
import { urlApi } from "src/@modules/http/urlApi";

const NOME_PADRAO = "Serviços";

function definirMeta(nome: string, conteudo: string) {
  let meta = document.querySelector<HTMLMetaElement>(`meta[name="${nome}"]`);
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = nome;
    document.head.appendChild(meta);
  }
  meta.content = conteudo;
}

function injetarManifest() {
  let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "manifest";
    document.head.appendChild(link);
  }
  link.href = `${urlApi()}/servicos/publico/manifest.webmanifest`;
}

export const useMarcaStore = defineStore("marca", {
  state: () => ({
    nomeApp: NOME_PADRAO,
    corPrimaria: null as string | null,
    iconeUrl: null as string | null,
  }),

  actions: {
    /** Busca a marca da empresa (pelo domínio) e aplica no documento; falhando, mantém o padrão. */
    async carregar() {
      try {
        const layout = await servicosHttp.layout();
        this.nomeApp = layout.nomeApp || NOME_PADRAO;
        this.corPrimaria = layout.corPrimaria || null;
        this.iconeUrl = layout.iconeUrl ?? null;
      } catch {
        this.nomeApp = NOME_PADRAO;
        this.corPrimaria = null;
        this.iconeUrl = null;
      }
      this.aplicar();
    },

    aplicar() {
      document.title = this.nomeApp;
      if (this.corPrimaria) {
        setCssVar("primary", this.corPrimaria);
        definirMeta("theme-color", this.corPrimaria);
      }
      injetarManifest();
    },
  },
});
