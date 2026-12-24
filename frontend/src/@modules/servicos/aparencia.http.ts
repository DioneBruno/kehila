import type HttpClient from "../http/httpClient.interface";

export type Aparencia = {
  nomeApp: string;
  corPrimaria: string;
  iconeArquivoUuid: string | null;
  iconeUrl: string | null;
  googleClientId: string | null;
  googleMapsKey: string | null;
};

export type AparenciaInput = {
  nomeApp: string;
  corPrimaria: string;
  iconeArquivoUuid?: string | null;
  googleClientId?: string | null;
  googleMapsKey?: string | null;
};

export class AparenciaHttp {
  constructor(readonly http: HttpClient) {}

  async buscar(): Promise<{ data: Aparencia }> {
    return this.http.get("servicos/painel/aparencia");
  }

  async salvar(input: AparenciaInput): Promise<{ data: Aparencia }> {
    return this.http.put("servicos/painel/aparencia", input);
  }

  /** Envia o ícone ao backend (multipart, como no Imóveis); ele grava no storage e devolve o uuid. */
  async enviarIcone(arquivo: File): Promise<{ uuid: string }> {
    const form = new FormData();
    form.append("arquivo", arquivo);
    return this.http.post("servicos/painel/arquivos/icone-app", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  }
}
