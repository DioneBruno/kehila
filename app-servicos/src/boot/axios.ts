import { boot } from "quasar/wrappers";
import axios from "axios";
import { Notify } from "quasar";
import { urlApi } from "src/@modules/http/urlApi";
import { armazenamento } from "src/@modules/sessao/armazenamento";

declare module "axios" {
  interface AxiosRequestConfig {
    /** Não mostra notificação de erro nem trata o 401 (quem chamou cuida). */
    silencioso?: boolean;
    /** Não mostra notificação de erro (quem chamou mostra), mas o 401 segue com o interceptor (renovar ou ir ao login). */
    semNotificacao?: boolean;
    /** Já repetida depois de renovar a sessão pelo dispositivo confiável (não tenta de novo). */
    renovada?: boolean;
  }
}

// A empresa é resolvida pelo backend a partir da Origin; não se envia `Tenant`.
const api = axios.create({
  baseURL: urlApi(),
  withCredentials: false,
  headers: { Accept: "application/json" },
});

/** Registrado pela store de sessão: 401 limpa a sessão e leva para /entrar. */
let aoExpirarSessao: () => void = () => undefined;
export function registrarAoExpirarSessao(callback: () => void) {
  aoExpirarSessao = callback;
}

/** Registrado pela store de sessão: troca o deviceToken por um token novo; true se conseguiu. */
let renovarSessao: () => Promise<boolean> = () => Promise.resolve(false);
export function registrarRenovacaoSessao(callback: () => Promise<boolean>) {
  renovarSessao = callback;
}

// Uma renovação só, compartilhada entre as requisições que receberem 401 ao mesmo tempo.
let renovacao: Promise<boolean> | null = null;
function renovarUmaVez(): Promise<boolean> {
  renovacao ??= renovarSessao()
    .catch(() => false)
    .finally(() => {
      renovacao = null;
    });
  return renovacao;
}

/** Rotas de login: 401 nelas é credencial errada, não sessão expirada. */
const ROTAS_DE_LOGIN = ["random-code-authentication", "trusted-device", "servicos/publico/google"];

/** 409 do backend pedindo o celular confirmado: a tela abre a confirmação em vez de mostrar erro. */
export function celularNecessario(error: any): boolean {
  return error?.response?.status === 409 && error?.response?.data?.data?.codigo === "CELULAR_NECESSARIO";
}

api.interceptors.request.use((config) => {
  const token = armazenamento.token();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function mensagensDe(error: any): string[] {
  const mensagem = error?.response?.data?.message;
  if (Array.isArray(mensagem)) return mensagem.map(String);
  if (typeof mensagem === "string" && mensagem) return [mensagem];
  return [error?.response ? "Não foi possível concluir. Tente novamente." : "Sem conexão com o servidor."];
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config ?? {};
    if (config.silencioso) return Promise.reject(error);

    const url: string = config.url ?? "";
    const ehLogin = ROTAS_DE_LOGIN.some((rota) => url.includes(rota));
    if (error?.response?.status === 401 && !ehLogin) {
      // Token vencido com dispositivo confiável: renova uma vez e repete a requisição; só falhando volta ao login.
      if (!config.renovada && armazenamento.deviceToken() && (await renovarUmaVez())) {
        return api({ ...config, renovada: true });
      }
      aoExpirarSessao();
    } else if (!config.semNotificacao && !celularNecessario(error)) {
      mensagensDe(error).forEach((message) =>
        Notify.create({ type: "negative", message, position: "bottom", actions: [{ icon: "close", color: "white", round: true }] }),
      );
    }
    return Promise.reject(error);
  },
);

export default boot(() => undefined);

export { api };
