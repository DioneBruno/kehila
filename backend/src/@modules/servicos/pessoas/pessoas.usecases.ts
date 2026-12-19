import * as bcryptjs from "bcryptjs";
import { ApiError } from "src/@modules/shared/apiError";
import { ApiValidate } from "src/@modules/shared/apiValidate";
import { cidadePorIbge } from "../cidades/cidades";
import { normalizarTelefone } from "../shared/telefone";
import { PessoaTipo } from "../shared/servicos.tipos";
import { LimiteCadastroServicos } from "./limiteCadastro";
import { MSG_CELULAR_JA_CADASTRADO, MSG_CELULAR_NAO_CADASTRAVEL, MSG_EMAIL_JA_CADASTRADO, PessoaAlteracao, PessoaServico, PessoasRepository } from "./pessoas.repository";

export type EnviadorDeCodigo = { execute(input: { companyUuid: string; username: string }): Promise<unknown> };

export type CadastroClienteInput = { companyUuid: string; nome?: unknown; telefone?: unknown; tipo?: unknown; ip?: string };

export type CadastroClienteEmailInput = { companyUuid: string; nome?: unknown; email?: unknown; senha?: unknown; tipo?: unknown; ip?: string };

export const SENHA_MINIMO = 8;
export const MSG_SENHA_CURTA = `A senha deve ter pelo menos ${SENHA_MINIMO} caracteres`;

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const soDigitos = (v: string) => v.replace(/\D/g, "");

function tipoValido(v: unknown, padrao?: PessoaTipo): PessoaTipo {
  if (v === undefined || v === null || v === "") {
    if (padrao) return padrao;
    return "PF";
  }
  if (v !== "PF" && v !== "PJ") throw new ApiError("Tipo inválido", 400);
  return v;
}

function emailValido(v: unknown): string | null {
  const email = texto(v);
  if (!email) return null;
  if (email.length > 150 || !ApiValidate.validateEmail(email)) throw new ApiError("E-mail inválido", 400);
  return email;
}

function nomeValido(v: unknown): string {
  const nome = texto(v);
  if (!nome) throw new ApiError("Informe o nome", 400);
  if (nome.length > 150) throw new ApiError("Nome muito longo", 400);
  return nome;
}

export function mascararTelefone(telefone: string): string;
export function mascararTelefone(telefone: string | null): string | null;
export function mascararTelefone(telefone: string | null): string | null {
  if (!telefone) return null;
  const ddd = telefone.slice(0, 2);
  const resto = telefone.slice(2);
  const prefixo = resto.length === 9 ? "9****" : "****";
  return `(${ddd}) ${prefixo}-${telefone.slice(-4)}`;
}

export class CadastrarClienteUsecase {
  constructor(
    private readonly repository: PessoasRepository,
    private readonly enviarCodigo: EnviadorDeCodigo,
    private readonly limite?: LimiteCadastroServicos,
  ) {}

  /**
   * Rota pública: não prova posse de nada. Por isso não aceita e-mail (o campo é ignorado; ele só entra depois,
   * autenticado por SMS, pelo PATCH /eu), não toca em usuário que já tenha vínculo com a empresa e só reaproveita
   * conta sem e-mail, CPF ou senha.
   */
  async execute(input: CadastroClienteInput): Promise<{ telefone: string }> {
    await this.limite?.consumir(input.companyUuid, input.ip);
    const nome = nomeValido(input.nome);
    const telefone = normalizarTelefone(typeof input.telefone === "string" ? input.telefone : "");
    if (!telefone) throw new ApiError("Celular inválido", 400);
    const tipo = tipoValido(input.tipo);

    if (await this.repository.porTelefone(input.companyUuid, telefone)) throw new ApiError(MSG_CELULAR_JA_CADASTRADO, 409);
    const usuarios = await this.repository.usuariosPorTelefone(input.companyUuid, telefone);
    if (usuarios.some((u) => u.vinculadoNaEmpresa)) throw new ApiError(MSG_CELULAR_JA_CADASTRADO, 409);
    // Conta que entra por e-mail, CPF ou senha não é reaproveitada: ninguém provou esses dados aqui, e quem os
    // conhece entraria na mesma conta. Só a conta "só SMS" (como as criadas pelo Serviços) é reaproveitada.
    if (usuarios.some((u) => u.temCredencial)) throw new ApiError(MSG_CELULAR_NAO_CADASTRAVEL, 409);
    const usuario = usuarios[0];

    await this.repository.cadastrarCliente({ companyUuid: input.companyUuid, nome, telefone, email: null, tipo }, usuario?.uuid ?? null);
    await this.enviarCodigo.execute({ companyUuid: input.companyUuid, username: telefone });
    return { telefone: mascararTelefone(telefone) };
  }
}

export class CadastrarClienteEmailUsecase {
  constructor(
    private readonly repository: PessoasRepository,
    private readonly limite?: LimiteCadastroServicos,
  ) {}

  /**
   * Cadastro público por nome, e-mail e senha, sem celular. O e-mail não é confirmado; por isso nunca reaproveita
   * conta existente: e-mail já usado em qualquer auth_users → 409. Grava o e-mail em minúsculas (o login compara exato).
   */
  async execute(input: CadastroClienteEmailInput): Promise<{ userUuid: string }> {
    const nome = nomeValido(input.nome);
    const email = emailValido(input.email)?.toLowerCase();
    if (!email) throw new ApiError("Informe o e-mail", 400);
    const senha = typeof input.senha === "string" ? input.senha : "";
    if (senha.length < SENHA_MINIMO) throw new ApiError(MSG_SENHA_CURTA, 400);
    if (senha.length > 72) throw new ApiError("Senha muito longa", 400);
    const tipo = tipoValido(input.tipo);

    if (await this.repository.emailEmUso(email)) throw new ApiError(MSG_EMAIL_JA_CADASTRADO, 409);
    await this.limite?.consumir(input.companyUuid, input.ip);
    const senhaHash = await bcryptjs.hash(senha, 10);
    const userUuid = await this.repository.cadastrarClienteComSenha({ companyUuid: input.companyUuid, nome, email, senhaHash, tipo });
    return { userUuid };
  }
}

export class MeuPerfilUsecase {
  constructor(private readonly repository: PessoasRepository) {}

  /** Pessoa do token; quem veio de outro módulo ganha o cadastro de cliente a partir de auth_users. */
  async pessoa(companyUuid: string, userUuid: string): Promise<PessoaServico> {
    const existente = await this.repository.porUsuario(companyUuid, userUuid);
    if (existente) return existente;
    const usuario = await this.repository.usuario(userUuid);
    const telefone = normalizarTelefone(usuario?.phone);
    if (!usuario || !telefone) throw new ApiError("Cadastro não encontrado", 403);
    return this.repository.criarCliente({
      companyUuid,
      userUuid,
      nome: usuario.nome.slice(0, 150),
      telefone,
      email: usuario.email && ApiValidate.validateEmail(usuario.email) ? usuario.email.slice(0, 150) : null,
      tipo: "PF",
    });
  }

  async obter(companyUuid: string, userUuid: string) {
    const pessoa = await this.pessoa(companyUuid, userUuid);
    const prestador = pessoa.ehPrestador ? await this.repository.prestadorDaPessoa(companyUuid, pessoa.uuid) : null;
    const temGoogle = await this.repository.temGoogle(userUuid);
    return { pessoa, prestador, temGoogle };
  }

  async alterar(companyUuid: string, userUuid: string, body: any) {
    const atual = await this.pessoa(companyUuid, userUuid);
    const alteracao: PessoaAlteracao = {};

    if (body?.nome !== undefined) alteracao.nome = nomeValido(body.nome);
    if (body?.email !== undefined) alteracao.email = emailValido(body.email);
    if (body?.tipo !== undefined) alteracao.tipo = tipoValido(body.tipo);

    if (body?.documento !== undefined) alteracao.documento = soDigitos(texto(body.documento)) || null;
    const tipoFinal = alteracao.tipo ?? atual.tipo;
    const documentoFinal = alteracao.documento !== undefined ? alteracao.documento : atual.documento;
    if (documentoFinal && (alteracao.documento !== undefined || alteracao.tipo !== undefined)) {
      if (tipoFinal === "PF" && !ApiValidate.validateCpf(documentoFinal)) throw new ApiError("CPF inválido", 400);
      if (tipoFinal === "PJ" && !ApiValidate.validateCnpj(documentoFinal)) throw new ApiError("CNPJ inválido", 400);
    }

    const endereco = body?.endereco;
    if (endereco !== undefined && endereco !== null) {
      const cep = soDigitos(texto(endereco.cep));
      if (cep && !ApiValidate.validateCep(cep)) throw new ApiError("CEP inválido", 400);
      const limitar = (v: unknown, max: number, nome: string) => {
        const t = texto(v);
        if (t.length > max) throw new ApiError(`${nome} muito longo`, 400);
        return t || null;
      };
      alteracao.cep = cep || null;
      alteracao.logradouro = limitar(endereco.logradouro, 150, "Logradouro");
      alteracao.numero = limitar(endereco.numero, 20, "Número");
      alteracao.complemento = limitar(endereco.complemento, 80, "Complemento");
      alteracao.bairro = limitar(endereco.bairro, 80, "Bairro");
      if (endereco.cidadeIbge === undefined || endereco.cidadeIbge === null || endereco.cidadeIbge === "") {
        alteracao.cidade = null;
        alteracao.uf = null;
        alteracao.cidadeIbge = null;
      } else {
        const cidade = cidadePorIbge(Number(endereco.cidadeIbge));
        if (!cidade) throw new ApiError("Cidade inválida", 400);
        alteracao.cidade = cidade.nome;
        alteracao.uf = cidade.uf;
        alteracao.cidadeIbge = String(cidade.ibge);
      }
    }

    const pessoa = await this.repository.atualizar(companyUuid, atual.uuid, alteracao);
    return { pessoa };
  }
}
