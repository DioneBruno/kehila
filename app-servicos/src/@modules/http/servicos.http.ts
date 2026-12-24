import AxiosAdapter from "./axiosAdapter";

const http = new AxiosAdapter();

/** Limites de mídia vindos do backend (`layout.limites`); o app nunca fixa esses valores. */
export interface Limites {
  pedidoMaxFotos: number;
  pedidoMaxVideos: number;
  pedidoMaxAudios: number;
  fotoMaxMb: number;
  videoMaxMb: number;
  videoMaxSeg: number;
  audioMaxMb: number;
  audioMaxSeg: number;
  portfolioMaxFotos: number;
}

export interface Layout {
  nomeApp: string;
  corPrimaria: string;
  iconeUrl: string | null;
  limites?: Limites;
  googleClientId?: string | null;
  googleMapsKey?: string | null;
}

export interface Pessoa {
  uuid: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  tipo: "PF" | "PJ";
  documento: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cidadeIbge: string | null;
  ehCliente: boolean;
  ehPrestador: boolean;
}

export type PrestadorStatus = "pendente" | "aprovado" | "recusado" | "suspenso";

export interface PrestadorEu {
  uuid: string;
  nomeFantasia: string | null;
  fotoArquivoUuid: string | null;
  portfolioUuids: string[];
  status: PrestadorStatus;
  descricao: string | null;
  motivoStatus: string | null;
  plano: { uuid: string; nome: string } | null;
  /** Só os serviços visíveis. */
  servicos: { uuid: string; nome: string }[];
  cidades: { ibge: number; nome: string; uf: string }[];
}

export interface Eu {
  pessoa: Pessoa;
  prestador: PrestadorEu | null;
  temGoogle: boolean;
}

export interface EnderecoPerfil {
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidadeIbge: number | null;
}

export interface PerfilInput {
  nome: string;
  email: string;
  endereco: EnderecoPerfil;
}

export interface TokenResposta {
  token: string;
  deviceToken?: string;
}

export interface CadastroEmailInput {
  nome: string;
  email: string;
  senha: string;
  tipo: "PF" | "PJ";
}

export const servicosHttp = {
  layout: (timeoutMs?: number): Promise<Layout> => http.get("/servicos/publico/layout", { silencioso: true, ...(timeoutMs ? { timeout: timeoutMs } : {}) }),
  cadastrarComEmail: (input: CadastroEmailInput): Promise<TokenResposta> => http.post("/servicos/publico/cadastro-email", { ...input, trustDevice: true }),
  entrarComSenha: (username: string, password: string): Promise<TokenResposta> => http.post("/token-generate", { username, password, trustDevice: true }),
  eu: (silencioso = false): Promise<Eu> => http.get("/servicos/app/eu", { silencioso }),
  alterarEu: (input: PerfilInput): Promise<{ pessoa: Pessoa }> => http.patch("/servicos/app/eu", input),
  pedirCodigo: (username: string) => http.post("/random-code-authentication/generate", { username }),
  validarCodigo: (username: string, code: string): Promise<TokenResposta> =>
    http.post("/random-code-authentication/validate", { username, code, trustDevice: true }),
  entrarComGoogle: (credential: string): Promise<TokenResposta> =>
    http.post("/servicos/publico/google", { credential, trustDevice: true }),
  // A tela mostra os próprios erros (inclusive o 401 de credencial recusada, que não é sessão vencida).
  conectarGoogle: (credential: string): Promise<void> => http.post("/servicos/app/eu/google", { credential }, { silencioso: true }),
  pedirCelular: (telefone: string): Promise<{ telefone: string }> => http.post("/servicos/app/eu/celular", { telefone }),
  confirmarCelular: (codigo: string): Promise<{ pessoa: Pessoa }> => http.post("/servicos/app/eu/celular/confirmar", { codigo }),
  loginDispositivo: (deviceToken: string): Promise<TokenResposta> =>
    http.post("/trusted-device/login", { deviceToken }, { silencioso: true }),
  revogarDispositivo: (deviceToken: string) => http.post("/trusted-device/revoke", { deviceToken }, { silencioso: true }),
};
