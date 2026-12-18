import type HttpClient from "../http/httpClient.interface";

export type Aparencia = {
  nomeApp: string;
  corPrimaria: string;
  iconeArquivoUuid: string | null;
  iconeUrl: string | null;
  googleClientId: string | null;
};

export type AparenciaInput = { nomeApp: string; corPrimaria: string; iconeArquivoUuid?: string | null; googleClientId?: string | null };

export class AparenciaHttp {
  constructor(readonly http: HttpClient) {}

  async buscar(): Promise<{ data: Aparencia }> {
    return this.http.get("servicos/painel/aparencia");
  }

  async salvar(input: AparenciaInput): Promise<{ data: Aparencia }> {
    return this.http.put("servicos/painel/aparencia", input);
  }

  async solicitarIcone(tamanhoBytes: number): Promise<{ uuid: string; uploadUrl: string }> {
    return this.http.post("servicos/painel/arquivos/icone-app/solicitar", { mime: "image/png", tamanhoBytes });
  }

  async confirmarIcone(uuid: string) {
    return this.http.post(`servicos/painel/arquivos/icone-app/${uuid}/confirmar`, {});
  }
}
