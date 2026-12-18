export type FormatoImagem = { mime: "image/jpeg" | "image/png" | "image/webp"; ext: string };

const FORMATOS: (FormatoImagem & { bate: (b: Buffer) => boolean })[] = [
  { mime: "image/png", ext: "png", bate: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: "image/jpeg", ext: "jpg", bate: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: "image/webp",
    ext: "webp",
    bate: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  },
];

/** Formato da imagem pelos bytes iniciais (não confia no tipo informado pelo navegador); null se não for JPG, PNG ou WebP. */
export function detectarImagem(buffer: Buffer): FormatoImagem | null {
  const formato = FORMATOS.find((f) => f.bate(buffer));
  return formato ? { mime: formato.mime, ext: formato.ext } : null;
}
