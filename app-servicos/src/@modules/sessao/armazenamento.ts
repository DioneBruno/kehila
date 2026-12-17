const CHAVE_TOKEN = "servicos:token";
const CHAVE_DEVICE = "servicos:deviceToken";

export const armazenamento = {
  token: () => localStorage.getItem(CHAVE_TOKEN),
  definirToken: (token: string) => localStorage.setItem(CHAVE_TOKEN, token),
  removerToken: () => localStorage.removeItem(CHAVE_TOKEN),
  deviceToken: () => localStorage.getItem(CHAVE_DEVICE),
  definirDeviceToken: (token: string) => localStorage.setItem(CHAVE_DEVICE, token),
  removerDeviceToken: () => localStorage.removeItem(CHAVE_DEVICE),
};
