export interface ConnectionCacheInterface {
  saveObject(key: string, object: object, expireSeconds: number): Promise<void>;
  findKey(key: string): Promise<any>;
  deleteKey(key: string): Promise<void>;
  /**
   * Soma `por` (padrão 1) ao campo `campo` do hash `key` de forma atômica e devolve o novo valor.
   * Se a chave ainda não tem validade (acabou de nascer), passa a expirar em `expireSecondsIfNew`; uma chave que já
   * tem validade mantém a original (o contador nunca a renova).
   */
  incrementar(key: string, campo: string, expireSecondsIfNew: number, por?: number): Promise<number>;
}
