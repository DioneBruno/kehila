import type HttpClient from "../http/httpClient.interface";

export type CriarUsuarioInput = {
  name: string;
  cpf?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  password?: string | undefined;
  position?: string | undefined;
  roles?: string[];
};

export type EditarUsuarioInput = Partial<CriarUsuarioInput> & {
  isAccepted?: boolean;
  cep?: string | undefined;
  endereco?: string | undefined;
  enderecoNumero?: string | undefined;
  bairro?: string | undefined;
  cidade?: string | undefined;
  uf?: string | undefined;
  estadoCivil?: string | undefined;
  dataNascimento?: string | undefined;
  meta?: { batizado?: boolean; outraIgreja?: boolean };
};

export type Cargo = { value: string; label: string };

export class UsuarioHttp {
  constructor(readonly http: HttpClient) {}

  async listar(params?: { busca?: string | undefined; pagina?: number; porPagina?: number }) {
    const query = new URLSearchParams();
    if (params?.busca) query.set("busca", params.busca);
    if (params?.pagina) query.set("pagina", String(params.pagina));
    if (params?.porPagina) query.set("porPagina", String(params.porPagina));
    const qs = query.toString();
    return this.http.get(`usuarios${qs ? `?${qs}` : ""}`);
  }

  async listarCargos(): Promise<{ data: Cargo[] }> {
    return this.http.get("usuarios/cargos");
  }

  async buscarPorUuid(uuid: string) {
    return this.http.get(`usuarios/${uuid}`);
  }

  async criar(input: CriarUsuarioInput) {
    return this.http.post("usuarios", input);
  }

  async editar(uuid: string, input: EditarUsuarioInput) {
    return this.http.put(`usuarios/${uuid}`, input);
  }

  async deletar(uuid: string) {
    return this.http.delete(`usuarios/${uuid}`);
  }
}
