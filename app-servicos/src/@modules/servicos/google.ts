/** Google Identity Services: o script só é carregado quando o backend informa o Client ID. */
interface RespostaGoogle {
  credential?: string;
}

interface OpcoesBotaoGoogle {
  type?: "standard" | "icon";
  theme?: "outline" | "filled_blue" | "filled_black";
  size?: "large" | "medium" | "small";
  text?: "signin_with" | "signup_with" | "continue_with" | "signin";
  shape?: "rectangular" | "pill";
  width?: number;
  locale?: string;
}

interface GoogleId {
  initialize(config: { client_id: string; callback: (resposta: RespostaGoogle) => void; use_fedcm_for_prompt?: boolean }): void;
  renderButton(elemento: HTMLElement, opcoes: OpcoesBotaoGoogle): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const URL_SCRIPT = "https://accounts.google.com/gsi/client";
let carregando: Promise<GoogleId> | null = null;

export function carregarGoogle(): Promise<GoogleId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  carregando ??= new Promise<GoogleId>((resolve, reject) => {
    const falhar = () => {
      carregando = null;
      document.querySelector(`script[src="${URL_SCRIPT}"]`)?.remove();
      reject(new Error("Não foi possível carregar o login do Google."));
    };
    const script = document.createElement("script");
    script.src = URL_SCRIPT;
    script.async = true;
    script.defer = true;
    script.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : falhar());
    script.onerror = falhar;
    document.head.appendChild(script);
  });
  return carregando;
}

/** Renderiza o botão oficial do Google em `elemento`; `aoReceber` recebe o ID token (credential). */
export async function renderizarBotaoGoogle(
  elemento: HTMLElement,
  clientId: string,
  aoReceber: (credential: string) => void,
  opcoes: OpcoesBotaoGoogle = {},
): Promise<void> {
  const google = await carregarGoogle();
  google.initialize({
    client_id: clientId,
    callback: (resposta) => {
      if (resposta.credential) aoReceber(resposta.credential);
    },
  });
  google.renderButton(elemento, { type: "standard", theme: "outline", size: "large", shape: "rectangular", locale: "pt-BR", ...opcoes });
}
