import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { validarArquivoAnexo } from "../contas/anexos/anexosConta";
import { textoOpcional } from "../pessoas/pessoa.entity";
import { garantirUuid } from "../shared/garantirUuid";
import { MSG_DOCUMENTO_NAO_ENCONTRADO, MSG_VERSAO_NAO_ENCONTRADA, validarDadosDocumento, validarNome, validarValidade } from "./documento.entity";
import { AlterarDocumentoDados, DocumentosRepository } from "./documentos.repository";

const URL_EXPIRA_EM_SEGUNDOS = 300;
const NOME_MAXIMO = 255;

const exigirEmpresa = (companyUuid: string) => {
  if (!companyUuid) throw new ApiError("Empresa não identificada", 401);
};

const nomeDoArquivo = (nomeArquivo: unknown, ext: string) => {
  const nome = typeof nomeArquivo === "string" ? nomeArquivo.trim() : "";
  return (nome || `documento.${ext}`).slice(0, NOME_MAXIMO);
};

const caminhoVersao = (companyUuid: string, documentoUuid: string, versaoUuid: string, ext: string) =>
  `empresas/${companyUuid}/imoveis/documentos/${documentoUuid}/${versaoUuid}.${ext}`;

export type IncluirDocumentoInput = { companyUuid: string; userUuid?: string | null; buffer: unknown; nomeArquivo?: string } & Record<
  string,
  unknown
>;

export class IncluirDocumentoUsecase {
  constructor(
    readonly repo: DocumentosRepository,
    readonly storage: StorageInterface,
  ) {}

  async execute(input: IncluirDocumentoInput): Promise<{ uuid: string }> {
    exigirEmpresa(input.companyUuid);
    const dados = validarDadosDocumento(input);
    const { tipo: contentType, ext } = validarArquivoAnexo(input.buffer);
    const buffer = input.buffer as Buffer;

    const uuid = randomUUID();
    const versaoUuid = randomUUID();
    const caminho = caminhoVersao(input.companyUuid, uuid, versaoUuid, ext);
    await this.repo.incluir(
      {
        uuid,
        companyUuid: input.companyUuid,
        imovelUuid: dados.imovelUuid,
        pessoaUuid: dados.pessoaUuid,
        contratoUuid: dados.contratoUuid,
        nome: dados.nome,
        observacoes: dados.observacoes,
      },
      {
        uuid: versaoUuid,
        companyUuid: input.companyUuid,
        documentoUuid: uuid,
        validade: dados.validade,
        nomeArquivo: nomeDoArquivo(input.nomeArquivo, ext),
        caminho,
        contentType,
        tamanho: buffer.length,
        enviadoPorUuid: input.userUuid ?? null,
      },
      async () => {
        await this.storage.upload(caminho, buffer, contentType);
      },
    );
    return { uuid };
  }
}

export type NovaVersaoDocumentoInput = {
  companyUuid: string;
  userUuid?: string | null;
  documentoUuid: string;
  buffer: unknown;
  nomeArquivo?: string;
  validade?: unknown;
};

export class NovaVersaoDocumentoUsecase {
  constructor(
    readonly repo: DocumentosRepository,
    readonly storage: StorageInterface,
  ) {}

  async execute(input: NovaVersaoDocumentoInput): Promise<{ uuid: string }> {
    exigirEmpresa(input.companyUuid);
    const documentoUuid = garantirUuid(input.documentoUuid, MSG_DOCUMENTO_NAO_ENCONTRADO);
    const validade = validarValidade(input.validade);
    const { tipo: contentType, ext } = validarArquivoAnexo(input.buffer);
    const buffer = input.buffer as Buffer;

    const uuid = randomUUID();
    const caminho = caminhoVersao(input.companyUuid, documentoUuid, uuid, ext);
    await this.repo.novaVersao(
      {
        uuid,
        companyUuid: input.companyUuid,
        documentoUuid,
        validade,
        nomeArquivo: nomeDoArquivo(input.nomeArquivo, ext),
        caminho,
        contentType,
        tamanho: buffer.length,
        enviadoPorUuid: input.userUuid ?? null,
      },
      async () => {
        await this.storage.upload(caminho, buffer, contentType);
      },
    );
    return { uuid };
  }
}

export type AlterarDocumentoInput = { companyUuid: string; documentoUuid: string } & Record<string, unknown>;

export class AlterarDocumentoUsecase {
  constructor(readonly repo: DocumentosRepository) {}

  async execute(input: AlterarDocumentoInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const documentoUuid = garantirUuid(input.documentoUuid, MSG_DOCUMENTO_NAO_ENCONTRADO);
    const dados: AlterarDocumentoDados = { alterarValidade: "validade" in input };
    if ("nome" in input) dados.nome = validarNome(input.nome);
    if ("observacoes" in input) dados.observacoes = textoOpcional(input.observacoes as string | null | undefined);
    if (dados.alterarValidade) dados.validade = validarValidade(input.validade);
    await this.repo.alterar(input.companyUuid, documentoUuid, dados);
  }
}

export type VersaoDocumentoRef = { companyUuid: string; documentoUuid: string; versaoUuid: string };

export class RemoverVersaoDocumentoUsecase {
  constructor(readonly repo: DocumentosRepository) {}

  async execute(input: VersaoDocumentoRef): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const documentoUuid = garantirUuid(input.documentoUuid, MSG_DOCUMENTO_NAO_ENCONTRADO);
    const versaoUuid = garantirUuid(input.versaoUuid, MSG_VERSAO_NAO_ENCONTRADA);
    await this.repo.removerVersao(input.companyUuid, documentoUuid, versaoUuid);
  }
}

export class DeletarDocumentoUsecase {
  constructor(readonly repo: DocumentosRepository) {}

  async execute(input: { companyUuid: string; documentoUuid: string }): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const documentoUuid = garantirUuid(input.documentoUuid, MSG_DOCUMENTO_NAO_ENCONTRADO);
    await this.repo.deletar(input.companyUuid, documentoUuid);
  }
}

export class UrlVersaoDocumentoUsecase {
  constructor(
    readonly repo: DocumentosRepository,
    readonly storage: StorageInterface,
  ) {}

  async execute(input: VersaoDocumentoRef): Promise<{ url: string; nomeArquivo: string }> {
    exigirEmpresa(input.companyUuid);
    const documentoUuid = garantirUuid(input.documentoUuid, MSG_DOCUMENTO_NAO_ENCONTRADO);
    const versaoUuid = garantirUuid(input.versaoUuid, MSG_VERSAO_NAO_ENCONTRADA);
    if (!(await this.repo.documentoExiste(input.companyUuid, documentoUuid))) throw new ApiError(MSG_DOCUMENTO_NAO_ENCONTRADO, 404);
    const versao = await this.repo.buscarVersao(input.companyUuid, documentoUuid, versaoUuid);
    if (!versao) throw new ApiError(MSG_VERSAO_NAO_ENCONTRADA, 404);
    const url = await this.storage.generatePresignerUrl(versao.caminho, URL_EXPIRA_EM_SEGUNDOS);
    return { url, nomeArquivo: versao.nomeArquivo };
  }
}
