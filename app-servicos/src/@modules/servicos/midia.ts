import type { MidiaPendente } from "./arquivo.http";

/** `audio/webm;codecs=opus` → `audio/webm` (o backend valida o mime exato). */
export function mimeBase(mime: string): string {
  return (mime.split(";")[0] ?? "").trim().toLowerCase();
}

let contador = 0;
export function novoId(): string {
  contador += 1;
  return `m${Date.now()}-${contador}`;
}

export function novaMidia(dados: Pick<MidiaPendente, "midia" | "blob" | "mime" | "duracao">): MidiaPendente {
  return { id: novoId(), ...dados, previewUrl: URL.createObjectURL(dados.blob), estado: "aguardando" };
}

export function liberarMidia(item: MidiaPendente) {
  URL.revokeObjectURL(item.previewUrl);
}

const LADO_MAXIMO = 1600;
const QUALIDADE = 0.85;

/** Reduz a foto para no máximo 1600 px no maior lado e converte para JPEG. */
export async function redimensionarFoto(arquivo: File): Promise<Blob> {
  const url = URL.createObjectURL(arquivo);
  try {
    const imagem = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Não foi possível ler esta foto."));
      img.src = url;
    });
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.naturalWidth, imagem.naturalHeight));
    const largura = Math.max(1, Math.round(imagem.naturalWidth * escala));
    const altura = Math.max(1, Math.round(imagem.naturalHeight * escala));
    const canvas = document.createElement("canvas");
    canvas.width = largura;
    canvas.height = altura;
    const contexto = canvas.getContext("2d");
    if (!contexto) throw new Error("Não foi possível preparar esta foto.");
    contexto.drawImage(imagem, 0, 0, largura, altura);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALIDADE));
    if (!blob) throw new Error("Não foi possível preparar esta foto.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Duração do vídeo em segundos, lida do próprio arquivo antes de qualquer envio. */
export async function duracaoDoVideo(arquivo: File): Promise<number> {
  const url = URL.createObjectURL(arquivo);
  try {
    return await new Promise<number>((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => {
        if (Number.isFinite(video.duration) && video.duration > 0) resolve(video.duration);
        else reject(new Error("Não foi possível ler a duração do vídeo."));
      };
      video.onerror = () => reject(new Error("Não foi possível ler este vídeo."));
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function formatarSegundos(total: number): string {
  const inteiro = Math.max(0, Math.round(total));
  return `${Math.floor(inteiro / 60)}:${String(inteiro % 60).padStart(2, "0")}`;
}
