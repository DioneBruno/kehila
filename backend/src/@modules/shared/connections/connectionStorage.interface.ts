export interface StorageInterface {
  generatePresignerUrl(path: string, expiresIn: number): Promise<string>;
  generatePresignerPutUrl(path: string, contentType: string, expiresIn: number): Promise<string>;
  headObject(path: string): Promise<{ tamanhoBytes: number } | null>;
  remover(path: string): Promise<void>;
  upload(path: string, file: Buffer, contentType?: string): Promise<{ path: string }>;
  download(path: string): Promise<NodeJS.ReadableStream>;
}
