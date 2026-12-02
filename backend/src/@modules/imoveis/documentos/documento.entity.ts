import { ApiError } from "src/@modules/shared/apiError";
import { MSG_CONTRATO_NAO_ENCONTRADO, MSG_IMOVEL_NAO_ENCONTRADO, validarData } from "../contratos/contrato.entity";
import { textoOpcional } from "../pessoas/pessoa.entity";
import { garantirUuid } from "../shared/garantirUuid";
import { DocumentoSituacao } from "../shared/imoveis.tipos";

export const MSG_DOCUMENTO_NAO_ENCONTRADO = "Documento não encontrado";
export const MSG_VERSAO_NAO_ENCONTRADA = "Versão não encontrada";
export const MSG_PESSOA_NAO_ENCONTRADA = "Pessoa não encontrada";
export const MSG_INFORME_DONO = "Informe o imóvel, a pessoa ou o contrato do documento";
export const MSG_DONO_UNICO = "O documento é de um só: imóvel, pessoa ou contrato";
export const MSG_INFORME_NOME_DOCUMENTO = "Informe o nome do documento";
export const MSG_NOME_DOCUMENTO_LONGO = "O nome do documento deve ter até 120 caracteres";
export const MSG_VALIDADE_INVALIDA = "Validade inválida";
export const MSG_UNICA_VERSAO = "Não é possível remover a única versão: exclua o documento";
export const MSG_SITUACAO_DOCUMENTO_INVALIDA = "Situação inválida";
export const MSG_PESSOA_COM_DOCUMENTOS = "Não é possível excluir: há documentos desta pessoa";
export const MSG_IMOVEL_COM_DOCUMENTOS = "Não é possível excluir imóvel com documentos";

export type DadosDocumento = {
  imovelUuid: string | null;
  pessoaUuid: string | null;
  contratoUuid: string | null;
  nome: string;
  validade: string | null;
  observacoes: string | null;
};

const vazio = (v: unknown) => v === undefined || v === null || v === "";

export function validarNome(valor: unknown): string {
  const nome = typeof valor === "string" ? valor.trim() : "";
  if (!nome) throw new ApiError(MSG_INFORME_NOME_DOCUMENTO);
  if (nome.length > 120) throw new ApiError(MSG_NOME_DOCUMENTO_LONGO);
  return nome;
}

export function validarValidade(valor: unknown): string | null {
  if (vazio(valor)) return null;
  return validarData(valor, MSG_VALIDADE_INVALIDA);
}

export function validarDadosDocumento(input: Record<string, unknown>): DadosDocumento {
  const temImovel = !vazio(input.imovelUuid);
  const temPessoa = !vazio(input.pessoaUuid);
  const temContrato = !vazio(input.contratoUuid);
  const donos = [temImovel, temPessoa, temContrato].filter(Boolean).length;
  if (!donos) throw new ApiError(MSG_INFORME_DONO);
  if (donos > 1) throw new ApiError(MSG_DONO_UNICO);
  return {
    imovelUuid: temImovel ? garantirUuid(input.imovelUuid, MSG_IMOVEL_NAO_ENCONTRADO) : null,
    pessoaUuid: temPessoa ? garantirUuid(input.pessoaUuid, MSG_PESSOA_NAO_ENCONTRADA) : null,
    contratoUuid: temContrato ? garantirUuid(input.contratoUuid, MSG_CONTRATO_NAO_ENCONTRADO) : null,
    nome: validarNome(input.nome),
    validade: validarValidade(input.validade),
    observacoes: textoOpcional(input.observacoes as string | null | undefined),
  };
}

/** Soma dias a uma data AAAA-MM-DD (UTC, sem efeito de fuso). */
export function somarDias(data: string, dias: number): string {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

export function situacaoDocumento(validade: string | null, hoje: string): DocumentoSituacao {
  if (!validade) return "sem_validade";
  if (validade < hoje) return "vencido";
  if (validade <= somarDias(hoje, 29)) return "vence_em_breve";
  return "em_dia";
}
