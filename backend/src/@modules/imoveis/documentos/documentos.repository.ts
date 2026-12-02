import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { travarImovel } from "../imoveis/situacaoImovel";
import { MSG_CONTRATO_NAO_ENCONTRADO, MSG_IMOVEL_NAO_ENCONTRADO } from "../contratos/contrato.entity";
import { MSG_DOCUMENTO_NAO_ENCONTRADO, MSG_PESSOA_NAO_ENCONTRADA, MSG_UNICA_VERSAO, MSG_VERSAO_NAO_ENCONTRADA } from "./documento.entity";

export type VersaoRegistro = {
  uuid: string;
  companyUuid: string;
  documentoUuid: string;
  validade: string | null;
  nomeArquivo: string;
  caminho: string;
  contentType: string;
  tamanho: number;
  enviadoPorUuid: string | null;
};

export type DocumentoRegistro = {
  uuid: string;
  companyUuid: string;
  imovelUuid: string | null;
  pessoaUuid: string | null;
  contratoUuid: string | null;
  nome: string;
  observacoes: string | null;
};

export type AlterarDocumentoDados = { nome?: string; observacoes?: string | null; validade?: string | null; alterarValidade: boolean };

export class DocumentosRepository {
  constructor(readonly connectionHub: ConnectionHub) {}

  private inserirVersao(manager: { query: (sql: string, p?: unknown[]) => Promise<any> }, v: VersaoRegistro) {
    return manager.query(
      `INSERT INTO imovel_documento_versoes
         (uuid, company_uuid, documento_uuid, validade, nome_arquivo, caminho, content_type, tamanho, enviado_por_uuid)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [v.uuid, v.companyUuid, v.documentoUuid, v.validade, v.nomeArquivo, v.caminho, v.contentType, v.tamanho, v.enviadoPorUuid],
    );
  }

  /**
   * Transação: trava o dono (FOR UPDATE; serializa com a exclusão dele), envia ao bucket e grava documento + primeira versão.
   * Se o envio ou a gravação falham, nada é gravado (arquivo órfão no bucket é aceito).
   */
  async incluir(doc: DocumentoRegistro, versao: VersaoRegistro, enviar: () => Promise<void>): Promise<void> {
    await this.connectionHub.database!.transaction(async (manager) => {
      if (doc.imovelUuid) {
        if (!(await travarImovel(manager, doc.companyUuid, doc.imovelUuid))) throw new ApiError(MSG_IMOVEL_NAO_ENCONTRADO, 404);
      } else if (doc.contratoUuid) {
        // Qualquer status: contrato encerrado também recebe documentos (distrato, vistoria de saída).
        const [contrato] = await manager.query(
          `SELECT uuid FROM imovel_contratos WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2 FOR UPDATE`,
          [doc.companyUuid, doc.contratoUuid],
        );
        if (!contrato) throw new ApiError(MSG_CONTRATO_NAO_ENCONTRADO, 404);
      } else {
        const [pessoa] = await manager.query(
          `SELECT uuid FROM imovel_pessoas WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2 FOR UPDATE`,
          [doc.companyUuid, doc.pessoaUuid],
        );
        if (!pessoa) throw new ApiError(MSG_PESSOA_NAO_ENCONTRADA, 404);
      }
      await enviar();
      await manager.query(
        `INSERT INTO imovel_documentos (uuid, company_uuid, imovel_uuid, pessoa_uuid, contrato_uuid, nome, observacoes) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [doc.uuid, doc.companyUuid, doc.imovelUuid, doc.pessoaUuid, doc.contratoUuid, doc.nome, doc.observacoes],
      );
      await this.inserirVersao(manager, versao);
    });
  }

  private async travarDocumento(manager: { query: (sql: string, p?: unknown[]) => Promise<any> }, companyUuid: string, documentoUuid: string) {
    const [doc] = await manager.query(`SELECT uuid FROM imovel_documentos WHERE deleted_at IS NULL AND company_uuid = $1 AND uuid = $2 FOR UPDATE`, [
      companyUuid,
      documentoUuid,
    ]);
    if (!doc) throw new ApiError(MSG_DOCUMENTO_NAO_ENCONTRADO, 404);
  }

  /** Transação: trava o documento, envia ao bucket e grava a versão. */
  async novaVersao(versao: VersaoRegistro, enviar: () => Promise<void>): Promise<void> {
    await this.connectionHub.database!.transaction(async (manager) => {
      await this.travarDocumento(manager, versao.companyUuid, versao.documentoUuid);
      await enviar();
      await this.inserirVersao(manager, versao);
    });
  }

  async alterar(companyUuid: string, documentoUuid: string, dados: AlterarDocumentoDados): Promise<void> {
    await this.connectionHub.database!.transaction(async (manager) => {
      await this.travarDocumento(manager, companyUuid, documentoUuid);
      const sets: string[] = ["updated_at = now()"];
      const params: unknown[] = [companyUuid, documentoUuid];
      if (dados.nome !== undefined) {
        params.push(dados.nome);
        sets.push(`nome = $${params.length}`);
      }
      if (dados.observacoes !== undefined) {
        params.push(dados.observacoes);
        sets.push(`observacoes = $${params.length}`);
      }
      await manager.query(`UPDATE imovel_documentos SET ${sets.join(", ")} WHERE company_uuid = $1 AND uuid = $2`, params);
      if (dados.alterarValidade) {
        await manager.query(
          `UPDATE imovel_documento_versoes SET validade = $3
           WHERE uuid = (
             SELECT uuid FROM imovel_documento_versoes
             WHERE company_uuid = $1 AND documento_uuid = $2 AND deleted_at IS NULL
             ORDER BY created_at DESC, uuid DESC LIMIT 1
           )`,
          [companyUuid, documentoUuid, dados.validade ?? null],
        );
      }
    });
  }

  async removerVersao(companyUuid: string, documentoUuid: string, versaoUuid: string): Promise<void> {
    await this.connectionHub.database!.transaction(async (manager) => {
      await this.travarDocumento(manager, companyUuid, documentoUuid);
      const versoes: { uuid: string }[] = await manager.query(
        `SELECT uuid FROM imovel_documento_versoes WHERE company_uuid = $1 AND documento_uuid = $2 AND deleted_at IS NULL`,
        [companyUuid, documentoUuid],
      );
      if (!versoes.some((v) => v.uuid === versaoUuid)) throw new ApiError(MSG_VERSAO_NAO_ENCONTRADA, 404);
      if (versoes.length <= 1) throw new ApiError(MSG_UNICA_VERSAO, 409);
      await manager.query(`UPDATE imovel_documento_versoes SET deleted_at = now() WHERE company_uuid = $1 AND uuid = $2`, [companyUuid, versaoUuid]);
    });
  }

  async deletar(companyUuid: string, documentoUuid: string): Promise<void> {
    await this.connectionHub.database!.transaction(async (manager) => {
      await this.travarDocumento(manager, companyUuid, documentoUuid);
      await manager.query(`UPDATE imovel_documentos SET deleted_at = now(), updated_at = now() WHERE company_uuid = $1 AND uuid = $2`, [
        companyUuid,
        documentoUuid,
      ]);
      await manager.query(
        `UPDATE imovel_documento_versoes SET deleted_at = now() WHERE company_uuid = $1 AND documento_uuid = $2 AND deleted_at IS NULL`,
        [companyUuid, documentoUuid],
      );
    });
  }

  async documentoExiste(companyUuid: string, documentoUuid: string): Promise<boolean> {
    const [row] = await this.connectionHub.database!.query(
      `SELECT 1 FROM imovel_documentos WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, documentoUuid],
    );
    return !!row;
  }

  async buscarVersao(companyUuid: string, documentoUuid: string, versaoUuid: string): Promise<{ caminho: string; nomeArquivo: string } | null> {
    const [row] = await this.connectionHub.database!.query(
      `SELECT v.caminho, v.nome_arquivo FROM imovel_documento_versoes v
       JOIN imovel_documentos d ON d.uuid = v.documento_uuid AND d.deleted_at IS NULL
       WHERE v.company_uuid = $1 AND v.documento_uuid = $2 AND v.uuid = $3 AND v.deleted_at IS NULL`,
      [companyUuid, documentoUuid, versaoUuid],
    );
    return row ? { caminho: row.caminho, nomeArquivo: row.nome_arquivo } : null;
  }
}
