import { inflateRawSync } from "zlib";

const FIM_DO_DIRETORIO = 0x06054b50;
const ENTRADA_DO_DIRETORIO = 0x02014b50;
const SEM_COMPRESSAO = 0;

/** Conteúdo dos arquivos de um ZIP simples (sem senha e sem ZIP64), lido pelo diretório central. */
export function lerZip(zip: Buffer): Buffer[] {
  let fim = zip.length - 22;
  while (fim >= 0 && zip.readUInt32LE(fim) !== FIM_DO_DIRETORIO) fim--;
  if (fim < 0) throw new Error("ZIP inválido");

  const arquivos: Buffer[] = [];
  const quantidade = zip.readUInt16LE(fim + 10);
  let entrada = zip.readUInt32LE(fim + 16);
  for (let i = 0; i < quantidade; i++) {
    if (zip.readUInt32LE(entrada) !== ENTRADA_DO_DIRETORIO) throw new Error("ZIP inválido");
    const metodo = zip.readUInt16LE(entrada + 10);
    const tamanho = zip.readUInt32LE(entrada + 20);
    const local = zip.readUInt32LE(entrada + 42);
    const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const dados = zip.subarray(inicio, inicio + tamanho);
    arquivos.push(metodo === SEM_COMPRESSAO ? dados : inflateRawSync(dados));
    entrada += 46 + zip.readUInt16LE(entrada + 28) + zip.readUInt16LE(entrada + 30) + zip.readUInt16LE(entrada + 32);
  }
  return arquivos;
}
