import { ApiError } from "src/@modules/shared/apiError";
import { ApiValidate } from "src/@modules/shared/apiValidate";
import { AvisaPessoa } from "../avisos/avisarPessoa";
import { cidadePorIbge } from "../cidades/cidades";
import { PessoaServico, PessoasRepository } from "../pessoas/pessoas.repository";
import { exigirCelular } from "../pessoas/confirmarCelular";
import { LIMITE_SERVICOS_PRESTADOR, LIMITES_MIDIA, PrestadorStatus } from "../shared/servicos.tipos";
import { MSG_SERVICO_INVALIDO, PrestadoresRepository } from "./prestadores.repository";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const STATUS: PrestadorStatus[] = ["pendente", "aprovado", "recusado", "suspenso"];

function listaUuids(v: unknown, mensagem: string): string[] {
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || !UUID.test(x))) throw new ApiError(mensagem, 400);
  return [...new Set(v.map((x: string) => x.toLowerCase()))];
}

function uuidOpcional(v: unknown, mensagem: string): string | null {
  if (typeof v !== "string" || !UUID.test(v)) throw new ApiError(mensagem, 400);
  return v.toLowerCase();
}

const MAX_ITENS_PERFIL = 50;
const MSG_MAX_ITENS_PERFIL = "Escolha no máximo 50";
const MAX_SERVICOS_PERFIL = LIMITE_SERVICOS_PRESTADOR;
const MSG_SEM_SERVICO = "Escolha ao menos um serviço";
const MSG_MAX_SERVICOS_PERFIL = `Escolha no máximo ${MAX_SERVICOS_PERFIL} serviços`;

export class SalvarPerfilPrestadorUsecase {
  constructor(
    private readonly repository: PrestadoresRepository,
    private readonly pessoas: PessoasRepository,
    private readonly storage?: Pick<StorageInterface, "remover">,
  ) {}

  async execute(companyUuid: string, pessoa: PessoaServico, body: any) {
    // Prestador sempre tem celular: quem entrou pelo Google confirma antes (o app abre a confirmação com este 409).
    exigirCelular(pessoa);
    if (body?.tipo !== "PF" && body?.tipo !== "PJ") throw new ApiError("Tipo inválido", 400);
    const tipo = body.tipo as "PF" | "PJ";

    const documento = texto(body.documento).replace(/\D/g, "");
    if (!documento) throw new ApiError("Informe o documento", 400);
    if (tipo === "PF" && !ApiValidate.validateCpf(documento)) throw new ApiError("CPF inválido", 400);
    if (tipo === "PJ" && !ApiValidate.validateCnpj(documento)) throw new ApiError("CNPJ inválido", 400);

    const nome = texto(body.nome);
    if (!nome) throw new ApiError("Informe o nome", 400);
    if (nome.length > 150) throw new ApiError("Nome muito longo", 400);
    const nomeFantasia = texto(body.nomeFantasia) || null;
    if (nomeFantasia && nomeFantasia.length > 150) throw new ApiError("Nome fantasia muito longo", 400);
    const descricao = texto(body.descricao) || null;
    if (descricao && descricao.length > 2000) throw new ApiError("Descrição muito longa", 400);

    if (!Array.isArray(body.servicosUuids) || body.servicosUuids.length === 0) throw new ApiError(MSG_SEM_SERVICO, 400);
    if (body.servicosUuids.length > MAX_SERVICOS_PERFIL) throw new ApiError(MSG_MAX_SERVICOS_PERFIL, 400);
    // A visibilidade dos serviços é conferida dentro da transação do salvarPerfil, com os serviços travados.
    const servicosUuids = listaUuids(body.servicosUuids, MSG_SERVICO_INVALIDO);

    if (!Array.isArray(body.cidadesIbge) || body.cidadesIbge.length === 0) throw new ApiError("Escolha ao menos uma cidade", 400);
    if (body.cidadesIbge.length > MAX_ITENS_PERFIL) throw new ApiError(MSG_MAX_ITENS_PERFIL, 400);
    const cidades = [...new Set(body.cidadesIbge.map(Number))].map((ibge) => {
      const cidade = cidadePorIbge(ibge as number);
      if (!cidade) throw new ApiError("Cidade inválida", 400);
      return cidade;
    });

    let fotoArquivoUuid: string | null | undefined;
    if (body.fotoArquivoUuid === null) fotoArquivoUuid = null;
    else if (body.fotoArquivoUuid !== undefined) {
      fotoArquivoUuid = uuidOpcional(body.fotoArquivoUuid, "Arquivo inválido");
      if ((await this.repository.arquivosDaPessoa(companyUuid, pessoa.uuid, "foto_pessoa", [fotoArquivoUuid!])) !== 1) throw new ApiError("Arquivo inválido", 400);
    }

    let portfolioUuids: string[] | undefined;
    if (body.portfolioUuids !== undefined && body.portfolioUuids !== null) {
      portfolioUuids = listaUuids(body.portfolioUuids, "Arquivo inválido");
      if (portfolioUuids.length > LIMITES_MIDIA.portfolioMaxFotos) {
        throw new ApiError(`Limite de ${LIMITES_MIDIA.portfolioMaxFotos} fotos no portfólio`, 400);
      }
      if (portfolioUuids.length && (await this.repository.arquivosDaPessoa(companyUuid, pessoa.uuid, "portfolio", portfolioUuids)) !== portfolioUuids.length) {
        throw new ApiError("Arquivo inválido", 400);
      }
    }

    const { fotosRemovidas } = await this.repository.salvarPerfil(companyUuid, pessoa.uuid, {
      tipo,
      documento,
      nome,
      nomeFantasia,
      descricao,
      servicosUuids,
      cidades: cidades.map((c) => ({ ibge: c.ibge, nome: c.nome, uf: c.uf })),
      fotoArquivoUuid,
      portfolioUuids,
    });
    for (const path of fotosRemovidas) await this.storage?.remover(path).catch(() => undefined);
    return { prestador: await this.pessoas.prestadorDaPessoa(companyUuid, pessoa.uuid) };
  }
}

const TEXTO_APROVADO = "seu cadastro de prestador foi aprovado!";

export class PainelPrestadoresUsecase {
  constructor(
    private readonly repository: PrestadoresRepository,
    private readonly avisos: AvisaPessoa,
  ) {}

  async listar(
    companyUuid: string,
    q: { status?: string; categoria?: string; servico?: string; cidadeIbge?: string; busca?: string; pagina?: string; porPagina?: string },
  ) {
    if (q.status && !STATUS.includes(q.status as PrestadorStatus)) throw new ApiError("Status inválido", 400);
    if (q.categoria && !UUID.test(q.categoria)) throw new ApiError("Categoria inválida", 400);
    if (q.servico && !UUID.test(q.servico)) throw new ApiError(MSG_SERVICO_INVALIDO, 400);
    const cidadeIbge = q.cidadeIbge ? Number(q.cidadeIbge) : undefined;
    if (q.cidadeIbge && !Number.isInteger(cidadeIbge)) throw new ApiError("Cidade inválida", 400);
    const { data, total } = await this.repository.listar(companyUuid, {
      status: (q.status || undefined) as PrestadorStatus | undefined,
      categoriaUuid: q.categoria || undefined,
      servicoUuid: q.servico || undefined,
      cidadeIbge,
      busca: q.busca,
      pagina: Number(q.pagina) > 0 ? Math.floor(Number(q.pagina)) : 1,
      porPagina: Number(q.porPagina) > 0 ? Math.min(Math.floor(Number(q.porPagina)), 100) : 20,
    });
    return { data, meta: { total } };
  }

  async obter(companyUuid: string, uuid: string) {
    const prestador = UUID.test(uuid) ? await this.repository.detalhe(companyUuid, uuid) : null;
    if (!prestador) throw new ApiError("Prestador não encontrado", 404);
    return prestador;
  }

  async aprovar(companyUuid: string, uuid: string, usuarioUuid: string, planoUuid: unknown) {
    const atual = await this.carregar(companyUuid, uuid);
    if (typeof planoUuid !== "string" || !planoUuid) throw new ApiError("Escolha o plano do prestador", 400);
    this.exigir(atual.status, ["pendente"]);
    await this.planoValido(companyUuid, planoUuid);
    await this.transicionar(companyUuid, atual, "aprovado", { planoUuid, aprovadoPorUuid: usuarioUuid }, TEXTO_APROVADO, "Cadastro de prestador aprovado");
  }

  async recusar(companyUuid: string, uuid: string, motivo: unknown) {
    const atual = await this.carregar(companyUuid, uuid);
    const m = this.motivo(motivo);
    this.exigir(atual.status, ["pendente"]);
    await this.transicionar(companyUuid, atual, "recusado", { motivo: m }, `seu cadastro de prestador foi recusado. Motivo: ${m}`, "Cadastro de prestador recusado");
  }

  async suspender(companyUuid: string, uuid: string, motivo: unknown) {
    const atual = await this.carregar(companyUuid, uuid);
    const m = this.motivo(motivo);
    this.exigir(atual.status, ["aprovado"]);
    await this.transicionar(companyUuid, atual, "suspenso", { motivo: m }, `seu cadastro de prestador foi suspenso. Motivo: ${m}`, "Cadastro de prestador suspenso");
  }

  async reativar(companyUuid: string, uuid: string, usuarioUuid: string) {
    const atual = await this.carregar(companyUuid, uuid);
    this.exigir(atual.status, ["suspenso"]);
    await this.transicionar(companyUuid, atual, "aprovado", { aprovadoPorUuid: usuarioUuid }, TEXTO_APROVADO, "Cadastro de prestador aprovado");
  }

  async alterarPlano(companyUuid: string, uuid: string, planoUuid: unknown) {
    await this.carregar(companyUuid, uuid);
    if (typeof planoUuid !== "string" || !planoUuid) throw new ApiError("Escolha o plano do prestador", 400);
    await this.planoValido(companyUuid, planoUuid);
    await this.repository.trocarPlano(companyUuid, uuid, planoUuid);
  }

  private async carregar(companyUuid: string, uuid: string) {
    const atual = UUID.test(uuid) ? await this.repository.resumo(companyUuid, uuid) : null;
    if (!atual) throw new ApiError("Prestador não encontrado", 404);
    return atual;
  }

  private exigir(status: PrestadorStatus, permitidos: PrestadorStatus[]) {
    if (!permitidos.includes(status)) throw new ApiError(`Ação não permitida para prestador ${status}`, 409);
  }

  private motivo(v: unknown): string {
    const m = texto(v);
    if (!m) throw new ApiError("Informe o motivo", 400);
    if (m.length > 500) throw new ApiError("Motivo muito longo", 400);
    return m;
  }

  private async planoValido(companyUuid: string, planoUuid: string) {
    if (!UUID.test(planoUuid) || !(await this.repository.planoAtivo(companyUuid, planoUuid))) throw new ApiError("Plano inválido", 400);
  }

  private async transicionar(
    companyUuid: string,
    atual: { uuid: string; pessoaUuid: string; status: PrestadorStatus },
    para: PrestadorStatus,
    extra: { motivo?: string; planoUuid?: string; aprovadoPorUuid?: string },
    aviso: string,
    titulo: string,
  ) {
    const ok = await this.repository.mudarStatus(companyUuid, atual.uuid, atual.status, para, extra);
    if (!ok) throw new ApiError(`Ação não permitida para prestador ${atual.status}`, 409);
    await this.avisos.avisar(companyUuid, atual.pessoaUuid, { titulo, texto: aviso });
  }
}
