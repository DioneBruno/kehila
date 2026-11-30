/** Componentes registrados globalmente (boot/shared.boot.ts), para o type-check dos templates. */
import type CampoMoeda from "./components/CampoMoeda.vue";

declare module "vue" {
  interface GlobalComponents {
    CampoMoeda: typeof CampoMoeda;
  }
}

export {};
