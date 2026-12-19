import { defineStore } from "pinia";
import { armazenamento } from "src/@modules/sessao/armazenamento";
import { servicosHttp } from "src/@modules/http/servicos.http";
import type { CadastroEmailInput, Eu, Pessoa } from "src/@modules/http/servicos.http";

export type Modo = "cliente" | "prestador";

interface EstadoSessao {
  token: string | null;
  pessoa: Pessoa | null;
  prestador: Eu["prestador"];
  temGoogle: boolean;
  modo: Modo;
}

let inicio: Promise<void> | null = null;

export const useSessaoStore = defineStore("sessao", {
  state: (): EstadoSessao => ({
    token: armazenamento.token(),
    pessoa: null,
    prestador: null,
    temGoogle: false,
    modo: "cliente",
  }),

  getters: {
    logado: (state) => !!state.token && !!state.pessoa,
    /** Só quem é cliente e prestador ao mesmo tempo pode alternar. */
    podeAlternar: (state) => !!state.pessoa?.ehCliente && !!state.prestador,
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

    aplicarEu(eu: Eu) {
      this.pessoa = eu.pessoa;
      this.prestador = eu.prestador;
      this.temGoogle = !!eu.temGoogle;
      // Sem perfil de prestador só existe o modo cliente; quem só presta serviço fica no modo prestador;
      // quem faz as duas coisas volta ao último modo escolhido neste aparelho.
      if (!eu.prestador) this.modo = "cliente";
      else if (!eu.pessoa.ehCliente) this.modo = "prestador";
      else this.modo = armazenamento.modo();
    },

    async carregarEu(): Promise<boolean> {
      try {
        this.aplicarEu(await servicosHttp.eu(true));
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
      await this.abrirConta(await servicosHttp.validarCodigo(username, code));
    },

    async entrarComSenha(email: string, senha: string) {
      await this.abrirConta(await servicosHttp.entrarComSenha(email, senha));
    },

    async cadastrarComEmail(input: CadastroEmailInput) {
      await this.abrirConta(await servicosHttp.cadastrarComEmail(input));
    },

    async entrarComGoogle(credential: string) {
      await this.abrirConta(await servicosHttp.entrarComGoogle(credential));
    },

    async abrirConta(tokens: { token: string; deviceToken?: string }) {
      this.receberTokens(tokens);
      try {
        this.aplicarEu(await servicosHttp.eu(true));
      } catch (error: any) {
        // Código certo, mas a conta não abriu: não deixa token nem dispositivo confiável pela metade,
        // nem no aparelho nem no servidor (revoga o deviceToken recém-emitido, sem travar se falhar).
        if (tokens.deviceToken) await servicosHttp.revogarDispositivo(tokens.deviceToken).catch(() => undefined);
        this.limpar(true);
        const mensagem = error?.response?.data?.message;
        throw new Error(typeof mensagem === "string" && mensagem ? mensagem : "Não foi possível abrir sua conta. Tente de novo.");
      }
    },

    atualizarPessoa(pessoa: Pessoa) {
      this.pessoa = pessoa;
    },

    receberTokens(resposta: { token: string; deviceToken?: string }) {
      armazenamento.definirToken(resposta.token);
      if (resposta.deviceToken) armazenamento.definirDeviceToken(resposta.deviceToken);
      this.token = resposta.token;
    },

    definirModo(modo: Modo) {
      if (modo === "prestador" && !this.prestador) return;
      this.modo = modo;
      armazenamento.definirModo(modo);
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
      if (removerDispositivo) {
        armazenamento.removerDeviceToken();
        armazenamento.removerModo();
      }
      this.token = null;
      this.pessoa = null;
      this.prestador = null;
      this.temGoogle = false;
      this.modo = "cliente";
    },
  },
});
