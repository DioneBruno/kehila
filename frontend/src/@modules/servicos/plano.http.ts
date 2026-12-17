import type HttpClient from "../http/httpClient.interface";

export type Plano = {
  uuid: string;
  nome: string;
  prioridade: number;
  atrasoAvisoMinutos: number;
  valorMensal: number;
  diasGratis: number;
  ativo: boolean;
};
export type PlanoInput = Omit<Plano, "uuid">;

export class PlanoHttp {
  constructor(readonly http: HttpClient) {}

  async listar(): Promise<{ data: Plano[] }> {
    return this.http.get("servicos/painel/planos");
  }

  async incluir(input: PlanoInput): Promise<{ data: Plano }> {
    return this.http.post("servicos/painel/planos", input);
  }

  async alterar(uuid: string, input: PlanoInput) {
    return this.http.patch(`servicos/painel/planos/${uuid}`, input);
  }

  async deletar(uuid: string) {
    return this.http.delete(`servicos/painel/planos/${uuid}`);
  }
}
