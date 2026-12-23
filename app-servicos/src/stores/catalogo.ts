import { defineStore } from "pinia";
import { categoriaHttp } from "src/@modules/servicos/categoria.http";
import type { CategoriaPublica } from "src/@modules/servicos/categoria.http";

/** Última árvore recebida, para abrir o app já com as categorias (troque a versão se o formato mudar). */
const CHAVE = "servicos:catalogo:v2";
/** Com o app aberto, confere de novo no máximo a cada 30 min (a conferência é barata: 304 quando nada mudou). */
const RECONFERIR_MS = 30 * 60 * 1000;

/** Uma busca por vez: telas que abrem juntas aproveitam a mesma requisição. */
let emAndamento: Promise<void> | null = null;

function lerGuardado(): CategoriaPublica[] | null {
  try {
    const bruto = localStorage.getItem(CHAVE);
    const arvore: unknown = bruto ? JSON.parse(bruto) : null;
    return Array.isArray(arvore) ? (arvore as CategoriaPublica[]) : null;
  } catch {
    return null;
  }
}

function guardar(arvore: CategoriaPublica[]) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(arvore));
  } catch {
    // sem espaço ou modo privado: segue só com a memória
  }
}

/**
 * Árvore de categorias (categoria → grupo → serviço) compartilhada pelas telas: mostra na hora a última versão
 * conhecida e confere a atual por trás (stale-while-revalidate). Só espera a rede quando ainda não tem nada.
 */
export const useCatalogoStore = defineStore("catalogo", {
  state: () => ({
    arvore: lerGuardado(),
    conferidoEm: 0,
  }),

  getters: {
    categorias: (s): CategoriaPublica[] => s.arvore ?? [],
  },

  actions: {
    /**
     * Garante a árvore para a tela. Com algo guardado, volta na hora e atualiza em segundo plano; sem nada, espera a
     * rede e lança o erro (a tela mostra "tentar de novo").
     */
    async garantir(): Promise<void> {
      const vencido = Date.now() - this.conferidoEm > RECONFERIR_MS;
      if (this.arvore) {
        if (vencido) void this.atualizar().catch(() => undefined);
        return;
      }
      await this.atualizar();
    },

    /** Busca a versão atual (o navegador usa a ETag: sem mudança, a resposta é um 304 sem corpo). */
    async atualizar(): Promise<void> {
      if (emAndamento) return emAndamento;
      emAndamento = (async () => {
        try {
          const arvore = await categoriaHttp.listar();
          this.arvore = arvore;
          this.conferidoEm = Date.now();
          guardar(arvore);
        } finally {
          emAndamento = null;
        }
      })();
      return emAndamento;
    },
  },
});
