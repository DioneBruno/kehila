require("dotenv").config();
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Upload } from "@aws-sdk/lib-storage";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";

/** Endpoint S3-compatível; URLs da própria AWS (ex.: https://bucket.s3.amazonaws.com) são ignoradas. */
function endpointCompativel(valor: string | undefined): string | undefined {
  const url = valor?.trim();
  if (!url) return undefined;
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host === "amazonaws.com" || host.endsWith(".amazonaws.com")) return undefined;
  } catch {
    return undefined;
  }
  return url;
}

/**
 * Cliente S3. Com STORAGE_BASE_URL usa um provedor compatível com S3 (MinIO, Spaces, R2, Wasabi...)
 * em path-style; vazio ou URL da AWS = AWS na STORAGE_REGION. Sem região, provedores compatíveis recebem "auto".
 */
export function criarClienteS3(env: NodeJS.ProcessEnv = process.env): S3Client {
  const endpoint = endpointCompativel(env.STORAGE_BASE_URL);
  return new S3Client({
    region: env.STORAGE_REGION?.trim() || (endpoint ? "auto" : undefined),
    credentials: {
      accessKeyId: env.STORAGE_KEYID as string,
      secretAccessKey: env.STORAGE_ACCESSKEY as string,
    },
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  });
}

function detectContentType(buffer: Buffer): string {
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) return "application/pdf";
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return "image/gif";
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  )
    return "image/webp";
  // DOCX, XLSX, PPTX também iniciam com magic bytes ZIP — indistinguíveis sem inspecionar o conteúdo interno.
  // Nesse fallback retornamos application/zip; o contentType correto deve vir do caller via file.type.
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) return "application/zip";
  if (buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0) return "application/msword";
  return "application/octet-stream";
}

export class ConnectionStorageAwsS3 implements StorageInterface {
  async generatePresignerUrl(path: string, expiresIn: number = 3600): Promise<string> {
    const s3 = criarClienteS3();
    const command = new GetObjectCommand({
      Bucket: process.env.STORAGE_BUCKET,
      Key: path,
    });
    try {
      const url = await getSignedUrl(s3, command, { expiresIn });
      return url;
    } catch (error) {
      console.error("Erro ao gerar URL temporária:", error);
      throw error;
    }
  }

  /** URL pré-assinada de PUT; o ContentType fica fixo na assinatura (o envio precisa usar o mesmo). */
  async generatePresignerPutUrl(path: string, contentType: string, expiresIn: number = 900): Promise<string> {
    const s3 = criarClienteS3();
    const command = new PutObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: path, ContentType: contentType });
    return getSignedUrl(s3, command, { expiresIn });
  }

  /** Tamanho do objeto no storage; null se não existir. */
  async headObject(path: string): Promise<{ tamanhoBytes: number } | null> {
    const s3 = criarClienteS3();
    try {
      const saida = await s3.send(new HeadObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: path }));
      return { tamanhoBytes: Number(saida.ContentLength ?? 0) };
    } catch (error: any) {
      if (error?.name === "NotFound" || error?.$metadata?.httpStatusCode === 404) return null;
      throw error;
    }
  }

  async remover(path: string): Promise<void> {
    const s3 = criarClienteS3();
    await s3.send(new DeleteObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: path }));
  }

  async generatePresignerUrlInline(path: string, expiresIn: number = 3600): Promise<string> {
    const s3 = criarClienteS3();
    const command = new GetObjectCommand({
      Bucket: process.env.STORAGE_BUCKET,
      Key: path,
      ResponseContentDisposition: "inline",
      ResponseContentType: "application/pdf",
    });
    try {
      const url = await getSignedUrl(s3, command, { expiresIn });
      return url;
    } catch (error) {
      console.error("Erro ao gerar URL temporária inline:", error);
      throw error;
    }
  } //TODO: Verificar sobre o inline (repliquei o generatePresignerUrl que virou generatePresignerUrlInline)

  async upload(path: string, file: Buffer, contentType?: string): Promise<{ path: string }> {
    const client = criarClienteS3();
    const resolvedContentType = contentType ?? detectContentType(file);
    const params = {
      Bucket: process.env.STORAGE_BUCKET,
      Key: path,
      Body: file,
      ContentType: resolvedContentType,
      ContentDisposition: "inline",
    };
    const parallelUploads3 = new Upload({ client, params });
    try {
      await parallelUploads3.done();
      return { path };
    } catch (error) {
      throw error;
    }
  }

  async download(path: string): Promise<NodeJS.ReadableStream> {
    const s3 = criarClienteS3();
    const command = new GetObjectCommand({
      Bucket: process.env.STORAGE_BUCKET,
      Key: path,
    });
    const item = await s3.send(command);
    return item.Body as NodeJS.ReadableStream;
  }
}
