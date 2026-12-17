import { defineStore } from "pinia";
import { armazenamento } from "src/@modules/sessao/armazenamento";
import { servicosHttp } from "src/@modules/http/servicos.http";
import type { Eu, Pessoa } from "src/@modules/http/servicos.http";

export type Modo = "cliente" | "prestador";

let inicio: Promise<void> | null = null;

export const useSessaoStore = defineStore("sessao", {
  state: () => ({
    token: armazenamento.token(),
    pessoa: null as Pessoa | null,
    prestador: null as Eu["prestador"],
    modo: "cliente",
  }),

  getters: {
    logado: (state) => !!state.token && !!state.pessoa,
  },

  actions: {
    /** Restaura a sessão ao abrir o app (uma vez): token salvo ou, na falta dele, dispositivo confiável. */
    iniciar(): Promise<void> {
      inicio ??= this.restaurar();
      return inicio;
    },

    async restaurar() {
      if (this.token && (await this.carregarEu())) return;
      const deviceToken = armazenamento.deviceToken();
      if (deviceToken && (await this.entrarComDispositivo(deviceToken))) await this.carregarEu();
    },

    async carregarEu(): Promise<boolean> {
      try {
        const eu = await servicosHttp.eu(true);
        this.pessoa = eu.pessoa;
        this.prestador = eu.prestador;
        this.modo = eu.prestador ? "prestador" : "cliente";
        return true;
      } catch (error: any) {
        if (error?.response?.status === 401) this.limpar();
        return false;
      }
    },

    async entrarComDispositivo(deviceToken: string): Promise<boolean> {
      try {
        this.receberTokens(await servicosHttp.loginDispositivo(deviceToken));
        return true;
      } catch (error: any) {
        // Só descarta o dispositivo quando o servidor o recusa (e não numa falha de rede).
        if (error?.response?.status === 401) armazenamento.removerDeviceToken();
        return false;
      }
    },

    async pedirCodigo(username: string) {
      await servicosHttp.pedirCodigo(username);
    },

    async entrar(username: string, code: string) {
      this.receberTokens(await servicosHttp.validarCodigo(username, code));
      if (!(await this.carregarEu())) throw new Error("Não foi possível abrir sua conta");
    },

    receberTokens(resposta: { token: string; deviceToken?: string }) {
      armazenamento.definirToken(resposta.token);
      if (resposta.deviceToken) armazenamento.definirDeviceToken(resposta.deviceToken);
      this.token = resposta.token;
    },

    definirModo(modo: Modo) {
      if (modo === "prestador" && !this.prestador) return;
      this.modo = modo;
    },

    /** Encerra o dispositivo confiável no servidor e limpa a sessão local. */
    async sair() {
      const deviceToken = armazenamento.deviceToken();
      if (deviceToken) {
        try {
          await servicosHttp.revogarDispositivo(deviceToken);
        } catch {
          // sai mesmo sem conseguir avisar o servidor
        }
      }
      this.limpar(true);
    },

    limpar(removerDispositivo = false) {
      armazenamento.removerToken();
      if (removerDispositivo) armazenamento.removerDeviceToken();
      this.token = null;
      this.pessoa = null;
      this.prestador = null;
      this.modo = "cliente";
    },
  },
});
