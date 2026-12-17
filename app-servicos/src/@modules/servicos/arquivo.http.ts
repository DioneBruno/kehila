import AxiosAdapter from "../http/axiosAdapter";

const http = new AxiosAdapter();

export type Midia = "foto" | "video" | "audio";
export type DonoArquivo = "pedido" | "mensagem" | "portfolio" | "foto_pessoa";

export interface SolicitarArquivoInput {
  donoTipo: DonoArquivo;
  /** Pedido novo ainda não existe: vai sem dono e é ligado ao pedido ao criá-lo. Portfólio e foto de perfil também vão sem dono (o backend usa o prestador/a pessoa do token). */
  donoUuid: string | null;
  midia: Midia;
  mime: string;
  tamanhoBytes: number;
  duracaoSegundos: number | null;
}

/** Arquivo preparado no aparelho, esperando (ou já em) envio. */
export interface MidiaPendente {
  id: string;
  midia: Midia;
  blob: Blob;
  /** Mime exato (sem `;codecs`): é o que o backend valida e o que assina a URL de envio. */
  mime: string;
  duracao: number | null;
  previewUrl: string;
  estado: "aguardando" | "enviando" | "enviado" | "erro";
  uuid?: string;
  erro?: string | undefined;
}

const MENSAGEM_PADRAO = "Não foi possível enviar o arquivo. Tente novamente.";

export const arquivoHttp = {
  solicitar: (input: SolicitarArquivoInput): Promise<{ uuid: string; uploadUrl: string }> => http.post("/servicos/app/arquivos/solicitar", input),
  confirmar: (uuid: string): Promise<{ uuid: string }> => http.post(`/servicos/app/arquivos/${uuid}/confirmar`, {}),
  url: (uuid: string): Promise<{ url: string }> => http.get(`/servicos/app/arquivos/${uuid}/url`, { silencioso: true }),
};

/** Solicitar → PUT na URL assinada (fetch, sem Authorization, Content-Type = mime solicitado) → confirmar. Devolve o uuid confirmado. */
export async function enviarArquivo(item: MidiaPendente, donoTipo: DonoArquivo, donoUuid: string | null): Promise<string> {
  if (item.uuid && item.estado === "enviado") return item.uuid;
  const { uuid, uploadUrl } = await arquivoHttp.solicitar({
    donoTipo,
    donoUuid,
    midia: item.midia,
    mime: item.mime,
    tamanhoBytes: item.blob.size,
    duracaoSegundos: item.duracao,
  });
  let resposta: Response;
  try {
    resposta = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": item.mime }, body: item.blob });
  } catch {
    throw new Error("Sem conexão para enviar o arquivo. Tente novamente.");
  }
  if (!resposta.ok) throw new Error(MENSAGEM_PADRAO);
  await arquivoHttp.confirmar(uuid);
  return uuid;
}

const cacheUrl = new Map<string, { url: string; ate: number }>();
const VALIDADE_MS = 8 * 60 * 1000; // a URL assinada dura 10 min

/** URL de leitura de um arquivo, com cache curto para não pedir a mesma a cada renderização. */
export async function urlDoArquivo(uuid: string): Promise<string> {
  const guardada = cacheUrl.get(uuid);
  if (guardada && guardada.ate > Date.now()) return guardada.url;
  const { url } = await arquivoHttp.url(uuid);
  cacheUrl.set(uuid, { url, ate: Date.now() + VALIDADE_MS });
  return url;
}
