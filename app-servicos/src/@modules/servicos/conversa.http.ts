import AxiosAdapter from "../http/axiosAdapter";
import type { Midia } from "./arquivo.http";

const http = new AxiosAdapter();

export interface ConversaResumo {
  uuid: string;
  pedido: { uuid: string; titulo: string; status: string };
  outro: { nome: string; fotoUrl: string | null; notaMedia?: number };
  /** Só vem quando você é o cliente do pedido (quem pode contratar). */
  prestadorUuid?: string;
  ultimaMensagem: { texto: string | null; temArquivo: boolean; sistema: boolean; minha: boolean; criadoEm: string } | null;
  naoLidas: number;
  status: "ativa" | "somente_leitura";
}

export interface Mensagem {
  uuid: string;
  autorPessoaUuid: string | null;
  minha: boolean;
  sistema: boolean;
  texto: string | null;
  arquivo: { uuid: string; midia: Midia; duracaoSegundos: number | null } | null;
  lidaEm: string | null;
  criadoEm: string;
}

export interface PaginaMensagens {
  mensagens: Mensagem[];
  temMais: boolean;
}

const base = "/servicos/app/conversas";

export const conversaHttp = {
  listar: (silencioso = false): Promise<ConversaResumo[]> => http.get(base, { silencioso }),
  mensagens: (uuid: string, antesDe?: string, silencioso = false): Promise<PaginaMensagens> =>
    http.get(`${base}/${uuid}/mensagens`, { params: antesDe ? { antesDe } : undefined, silencioso }),
  enviar: (uuid: string, corpo: { texto?: string; arquivoUuid?: string }): Promise<{ uuid: string }> => http.post(`${base}/${uuid}/mensagens`, corpo),
  lidas: (uuid: string): Promise<{ marcadas: number }> => http.post(`${base}/${uuid}/lidas`, {}, { silencioso: true }),
};
