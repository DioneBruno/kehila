import AxiosAdapter from "../http/axiosAdapter";
import { linkMapaCoordenadas } from "./localizacao";
import type { PrestadorEu } from "../http/servicos.http";
import type { Midia } from "./arquivo.http";
import type { EnderecoPedido, PedidoStatus, Trajeto } from "./pedido.http";

const http = new AxiosAdapter();

export interface PerfilPrestadorInput {
  tipo: "PF" | "PJ";
  documento: string;
  nome: string;
  nomeFantasia?: string;
  descricao: string;
  /** Só os serviços visíveis da tela; os ocultos que o perfil já tinha o backend mantém. */
  servicosUuids: string[];
  cidadesIbge: number[];
  /** `undefined` mantém a foto; `null` remove. */
  fotoArquivoUuid?: string | null;
  /** Lista final do portfólio (o que ficou de fora é removido). `undefined` mantém. */
  portfolioUuids?: string[];
}

export interface PedidoParaMim {
  uuid: string;
  titulo: string;
  categoria: string;
  servico: string;
  bairro: string | null;
  cidade: string;
  quando: string | null;
  criadoEm: string;
  midias: { fotos: number; videos: number; audios: number };
  jaConversando: boolean;
  trajeto: Trajeto | null;
}

export interface PedidoParaMimDetalhe {
  uuid: string;
  titulo: string;
  descricao: string | null;
  categoria: string;
  servico: string;
  quando: string | null;
  bairro: string | null;
  cidade: string;
  uf: string;
  criadoEm: string;
  arquivos: { uuid: string; midia: Midia }[];
  jaConversando: boolean;
  trajeto: Trajeto | null;
}

export interface Trabalho {
  uuid: string;
  titulo: string;
  descricao: string | null;
  status: PedidoStatus;
  categoria: string;
  servico: string;
  quando: string | null;
  endereco: Omit<EnderecoPedido, "cidadeIbge">;
  trajeto: Trajeto | null;
  cliente: { nome: string; telefone: string | null; email: string | null };
  criadoEm: string;
  contratadoEm: string | null;
  finalizadoEm: string | null;
}

export interface AvaliacaoRecebida {
  uuid: string;
  nota: number;
  /** `null` quando a empresa ocultou o comentário (ou não havia). */
  comentario: string | null;
  comentarioOculto: boolean;
  criadaEm: string;
  pedidoTitulo: string | null;
}

export interface PaginaAvaliacoes {
  data: AvaliacaoRecebida[];
  meta: { total: number; notaMedia: number | null };
}

const base = "/servicos/app/prestador";

export const prestadorHttp = {
  salvar: (input: PerfilPrestadorInput): Promise<{ prestador: PrestadorEu }> => http.put(base, input),
  pedidos: (silencioso = false): Promise<PedidoParaMim[]> => http.get(`${base}/pedidos`, { silencioso }),
  // A tela mostra os próprios erros (404/409 = indisponível), mas o 401 fica com o interceptor.
  pedido: (uuid: string): Promise<PedidoParaMimDetalhe> => http.get(`${base}/pedidos/${uuid}`, { semNotificacao: true }),
  interesse: (uuid: string, texto: string): Promise<{ conversaUuid: string }> =>
    http.post(`${base}/pedidos/${uuid}/interesse`, { texto }, { semNotificacao: true }),
  trabalhos: (silencioso = false): Promise<Trabalho[]> => http.get(`${base}/trabalhos`, { silencioso }),
  finalizar: (uuid: string) => http.post(`${base}/trabalhos/${uuid}/finalizar`, {}),
  avaliacoes: (pagina: number): Promise<PaginaAvaliacoes> => http.get(`${base}/avaliacoes`, { params: { pagina, porPagina: 20 } }),
};

/** Mensagem do backend para mostrar ao usuário (ou o padrão). */
export function mensagemDoErro(error: any, padrao = "Não foi possível concluir. Tente novamente."): string {
  const m = error?.response?.data?.message;
  if (Array.isArray(m) && m.length) return m.map(String).join(" ");
  if (typeof m === "string" && m) return m;
  return error?.response ? padrao : "Sem conexão com o servidor.";
}

export function enderecoCompleto(e: Trabalho["endereco"]): string {
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  const partes = [rua, e.complemento, e.bairro, e.cidade && e.uf ? `${e.cidade} - ${e.uf}` : e.cidade, e.cep].filter(Boolean);
  return partes.join(", ");
}

/** Link do mapa: o ponto exato quando o cliente marcou latitude e longitude; senão, a busca pelo endereço. */
export function linkMapa(e: Trabalho["endereco"]): string {
  if (e.latitude !== null && e.latitude !== undefined && e.longitude !== null && e.longitude !== undefined) {
    return linkMapaCoordenadas({ latitude: e.latitude, longitude: e.longitude });
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoCompleto(e))}`;
}
