import AxiosAdapter from "./axiosAdapter";

const http = new AxiosAdapter();

export interface Layout {
  nomeApp: string;
  corPrimaria: string;
  iconeUrl: string | null;
}

export interface Pessoa {
  uuid: string;
  nome: string;
  telefone: string;
  email: string | null;
  tipo: "PF" | "PJ";
  ehCliente: boolean;
  ehPrestador: boolean;
}

export interface Eu {
  pessoa: Pessoa;
  prestador: Record<string, any> | null;
}

export interface TokenResposta {
  token: string;
  deviceToken?: string;
}

export interface CadastroInput {
  nome: string;
  telefone: string;
  email?: string | undefined;
  tipo: "PF" | "PJ";
}

export const servicosHttp = {
  layout: (): Promise<Layout> => http.get("/servicos/publico/layout", { silencioso: true }),
  cadastrar: (input: CadastroInput): Promise<{ telefone: string }> => http.post("/servicos/publico/cadastro", input),
  eu: (silencioso = false): Promise<Eu> => http.get("/servicos/app/eu", { silencioso }),
  pedirCodigo: (username: string) => http.post("/random-code-authentication/generate", { username }),
  validarCodigo: (username: string, code: string): Promise<TokenResposta> =>
    http.post("/random-code-authentication/validate", { username, code, trustDevice: true }),
  loginDispositivo: (deviceToken: string): Promise<TokenResposta> =>
    http.post("/trusted-device/login", { deviceToken }, { silencioso: true }),
  revogarDispositivo: (deviceToken: string) => http.post("/trusted-device/revoke", { deviceToken }, { silencioso: true }),
};
