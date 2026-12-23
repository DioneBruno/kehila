import AxiosAdapter from "../http/axiosAdapter";
import type { Midia } from "./arquivo.http";
import type { Cidade } from "./cidade.http";

const http = new AxiosAdapter();

export type PedidoStatus = "aberto" | "contratado" | "finalizado" | "avaliado" | "nao_realizado" | "cancelado" | "expirado";

export interface EnderecoPedido {
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string;
  uf: string;
  cidadeIbge: string;
  /** Local exato (opcional), só para quem vê o endereço completo. */
  latitude: number | null;
  longitude: number | null;
}

/**
 * Serviço com trajeto: o endereço do pedido é a partida. A chegada só traz as coordenadas para quem vê o endereço
 * completo (cliente dono e prestador contratado); a cidade só quando cai numa cidade atendida.
 */
export interface Trajeto {
  distanciaKm: number;
  destino: { cidade: string | null; uf: string | null; latitude?: number | null; longitude?: number | null };
}

export interface PedidoResumo {
  uuid: string;
  titulo: string;
  status: PedidoStatus;
  quando: string | null;
  categoriaNome: string;
  servicoUuid: string;
  servicoNome: string;
  bairro: string | null;
  cidade: string;
  uf: string;
  criadoEm: string;
  expiraEm: string;
  conversasQtd: number;
  naoLidas: number;
  trajeto: Trajeto | null;
}

export interface Interessado {
  prestadorUuid: string;
  nome: string;
  descricao: string | null;
  fotoUrl: string | null;
  notaMedia: number | null;
  avaliacoesQtd: number;
  conversaUuid: string;
  portfolioUuids: string[];
  comentarios: { nota: number; comentario: string; criadaEm: string }[];
}

export interface PedidoDetalhe {
  pedido: {
    uuid: string;
    titulo: string;
    descricao: string | null;
    quando: string | null;
    status: PedidoStatus;
    categoriaUuid: string;
    categoriaNome: string;
    servicoUuid: string;
    servicoNome: string;
    endereco: EnderecoPedido;
    trajeto: Trajeto | null;
    prestadorContratadoUuid: string | null;
    criadoEm: string;
    contratadoEm: string | null;
    finalizadoEm: string | null;
    canceladoEm: string | null;
    expiraEm: string;
  };
  arquivos: { uuid: string; midia: Midia; duracaoSegundos: number | null }[];
  interessados: Interessado[];
}

export interface Contato {
  nome: string;
  /** Celular é opcional: sem ele, o contato é o e-mail. */
  telefone: string | null;
  email: string | null;
  whatsappUrl?: string | null;
}

export interface NovoPedidoInput {
  servicoUuid: string;
  descricao?: string;
  quando?: string;
  endereco: {
    cep?: string;
    logradouro?: string;
    numero?: string;
    complemento?: string;
    /** Obrigatórios sem o local marcado; com ele, a cidade vem do perímetro e o bairro é opcional. */
    bairro?: string;
    cidadeIbge?: number;
    latitude?: number;
    longitude?: number;
  };
  /** Só em serviço com trajeto: o local de chegada (o endereço acima é a partida). */
  destino?: { latitude: number; longitude: number };
  arquivosUuids: string[];
}

const base = "/servicos/app/pedidos";

export const pedidoHttp = {
  criar: (input: NovoPedidoInput): Promise<{ uuid: string }> => http.post(base, input),
  cidadeDoLocal: (c: { latitude: number; longitude: number }): Promise<{ cidade: Cidade | null }> =>
    http.get(`${base}/cidade-do-local?latitude=${c.latitude}&longitude=${c.longitude}`, { silencioso: true }),
  meus: (silencioso = false): Promise<PedidoResumo[]> => http.get(`${base}/meus`, { silencioso }),
  detalhe: (uuid: string, silencioso = false): Promise<PedidoDetalhe> => http.get(`${base}/${uuid}`, { silencioso }),
  cancelar: (uuid: string) => http.post(`${base}/${uuid}/cancelar`, {}),
  contratar: (uuid: string, prestadorUuid: string) => http.post(`${base}/${uuid}/contratar`, { prestadorUuid }),
  contato: (uuid: string): Promise<Contato> => http.get(`${base}/${uuid}/contato`),
  avaliar: (uuid: string, nota: number, comentario: string) => http.post(`${base}/${uuid}/avaliar`, { nota, comentario }),
  naoRealizado: (uuid: string, relato: string) => http.post(`${base}/${uuid}/nao-realizado`, { relato }),
};
