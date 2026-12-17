import { ApiError } from "src/@modules/shared/apiError";
import { cidadePorIbge } from "../cidades/cidades";
import { PessoaServico } from "../pessoas/pessoas.repository";
import { PedidosRepository } from "./pedidos.repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const opcional = (v: unknown, max: number, mensagem: string): string | null => {
  const t = texto(v);
  if (t.length > max) throw new ApiError(mensagem, 400);
  return t || null;
};

export class CriarPedidoUsecase {
  constructor(private readonly repository: PedidosRepository) {}

  async execute(companyUuid: string, cliente: PessoaServico, body: any): Promise<{ uuid: string }> {
    const categoriaUuid = texto(body?.categoriaUuid);
    const nomeCategoria = UUID.test(categoriaUuid) ? await this.repository.nomeCategoriaAtiva(companyUuid, categoriaUuid.toLowerCase()) : null;
    if (!nomeCategoria) throw new ApiError("Categoria inválida", 400);

    const titulo = opcional(body.titulo, 120, "Título muito longo") ?? nomeCategoria;
    const descricao = opcional(body.descricao, 5000, "Descrição muito longa");
    const quando = opcional(body.quando, 60, "Informe o quando em até 60 caracteres");

    const e = body.endereco ?? {};
    const cidade = Number.isInteger(Number(e.cidadeIbge)) && String(e.cidadeIbge).trim() !== "" ? cidadePorIbge(Number(e.cidadeIbge)) : null;
    if (!cidade) throw new ApiError("Cidade inválida", 400);
    const bairro = texto(e.bairro);
    if (!bairro) throw new ApiError("Informe o bairro", 400);
    if (bairro.length > 80) throw new ApiError("Bairro muito longo", 400);
    const cep = texto(e.cep).replace(/\D/g, "");
    if (cep && cep.length !== 8) throw new ApiError("CEP inválido", 400);

    if (body.arquivosUuids !== undefined && !Array.isArray(body.arquivosUuids)) throw new ApiError(MSG_ARQUIVO, 400);
    const ids: unknown[] = body.arquivosUuids ?? [];
    if (ids.some((id) => typeof id !== "string" || !UUID.test(id))) throw new ApiError(MSG_ARQUIVO, 400);
    const arquivosUuids = [...new Set((ids as string[]).map((id) => id.toLowerCase()))];

    if (!descricao && !arquivosUuids.length) throw new ApiError("Conte o que precisa por texto, áudio ou foto", 400);

    const uuid = await this.repository.criar({
      companyUuid,
      clienteUuid: cliente.uuid,
      categoriaUuid: categoriaUuid.toLowerCase(),
      titulo,
      descricao,
      quando,
      endereco: {
        cep: cep || null,
        logradouro: opcional(e.logradouro, 150, "Logradouro muito longo"),
        numero: opcional(e.numero, 20, "Número muito longo"),
        complemento: opcional(e.complemento, 80, "Complemento muito longo"),
        bairro,
        cidade: cidade.nome,
        uf: cidade.uf,
        cidadeIbge: String(cidade.ibge),
      },
      arquivosUuids,
    });
    return { uuid };
  }
}

const MSG_ARQUIVO = "Arquivo inválido";
