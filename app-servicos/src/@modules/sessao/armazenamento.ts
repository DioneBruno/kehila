const CHAVE_TOKEN = "servicos:token";
const CHAVE_DEVICE = "servicos:deviceToken";
const CHAVE_MODO = "servicos:modo";

export const armazenamento = {
  token: () => localStorage.getItem(CHAVE_TOKEN),
  definirToken: (token: string) => localStorage.setItem(CHAVE_TOKEN, token),
  removerToken: () => localStorage.removeItem(CHAVE_TOKEN),
  deviceToken: () => localStorage.getItem(CHAVE_DEVICE),
  definirDeviceToken: (token: string) => localStorage.setItem(CHAVE_DEVICE, token),
  removerDeviceToken: () => localStorage.removeItem(CHAVE_DEVICE),
  modo: (): "cliente" | "prestador" => (localStorage.getItem(CHAVE_MODO) === "prestador" ? "prestador" : "cliente"),
  definirModo: (modo: "cliente" | "prestador") => localStorage.setItem(CHAVE_MODO, modo),
  removerModo: () => localStorage.removeItem(CHAVE_MODO),
};
