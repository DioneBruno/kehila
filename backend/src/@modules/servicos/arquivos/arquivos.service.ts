import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { ArquivoDono, LIMITES_MIDIA, MidiaTipo } from "../shared/servicos.tipos";
import { detectarImagem, FormatoImagem } from "../shared/formatoImagem";
import { ContextoAcesso, podeVerArquivo } from "./acessoArquivo";
import { ArquivoServico, ArquivosRepository } from "./arquivos.repository";

const UPLOAD_EXPIRA_EM_SEGUNDOS = 15 * 60;
const LEITURA_EXPIRA_EM_SEGUNDOS = 10 * 60;
const MB = 1024 * 1024;

const EXTENSOES: Record<MidiaTipo, Record<string, string>> = {
  foto: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" },
  video: { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" },
  audio: { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/x-m4a": "m4a" },
};

/** Donos que usam URL assinada (envio direto do app ao storage). */
const DONOS: ArquivoDono[] = ["pedido", "portfolio", "mensagem", "foto_pessoa"];
/**
 * Arquivos da empresa (ícone do app, imagem de categoria, grupo e serviço): a equipe envia pelo painel e o arquivo passa pelo
 * servidor (como no Imóveis), então o bucket não precisa liberar CORS para o painel.
 */
const DONOS_DA_EMPRESA: ArquivoDono[] = ["icone_app", "categoria", "grupo", "servico"];
export type DonoDaEmpresa = "icone_app" | "categoria" | "grupo" | "servico";

export type SolicitarUploadInput = {
  donoTipo?: ArquivoDono;
  donoUuid?: string | null;
  midia?: MidiaTipo;
  mime?: string;
  tamanhoBytes?: number;
  duracaoSegundos?: number | null;
};

/** `pessoaUuid` é null só para equipe sem cadastro de pessoa (rota do painel). */
export type ContextoUpload = ContextoAcesso & { pessoaUuid: string | null };

function maxMb(midia: MidiaTipo): number {
  return midia === "foto" ? LIMITES_MIDIA.fotoMaxMb : midia === "video" ? LIMITES_MIDIA.videoMaxMb : LIMITES_MIDIA.audioMaxMb;
}

/** Limite em bytes de uma foto (SERVICOS_FOTO_MAX_MB). */
export function limiteFotoBytes(): number {
  return maxMb("foto") * MB;
}

export function mensagemTamanho(midia: MidiaTipo): string {
  return `Arquivo maior que o permitido (máx. ${maxMb(midia)} MB)`;
}

export class ArquivosService {
  constructor(
    private readonly repository: ArquivosRepository,
    private readonly storage: StorageInterface,
  ) {}

  async solicitar(ctx: ContextoUpload, entrada: SolicitarUploadInput): Promise<{ uuid: string; uploadUrl: string }> {
    const donoTipo = entrada?.donoTipo as ArquivoDono;
    if (!DONOS.includes(donoTipo)) throw new ApiError("Tipo de arquivo inválido", 400);
    if (!ctx.pessoaUuid) throw new ApiError("Cadastro não encontrado", 403);

    const midia = entrada.midia as MidiaTipo;
    const mime = typeof entrada.mime === "string" ? entrada.mime.toLowerCase() : "";
    const extensao = EXTENSOES[midia]?.[mime];
    if (!extensao) throw new ApiError("Formato não aceito", 400);

    const tamanho = Number(entrada.tamanhoBytes);
    if (!Number.isFinite(tamanho) || tamanho <= 0) throw new ApiError("Tamanho do arquivo inválido", 400);
    if (tamanho > maxMb(midia) * MB) throw new ApiError(mensagemTamanho(midia), 400);

    const duracao = entrada.duracaoSegundos == null ? null : Math.ceil(Number(entrada.duracaoSegundos));
    if (duracao !== null && (!Number.isFinite(duracao) || duracao <= 0)) throw new ApiError("Duração inválida", 400);
    if (midia === "video" && duracao !== null && duracao > LIMITES_MIDIA.videoMaxSeg) {
      throw new ApiError(`Vídeo maior que ${LIMITES_MIDIA.videoMaxSeg} segundos`, 400);
    }
    if (midia === "audio" && duracao !== null && duracao > LIMITES_MIDIA.audioMaxSeg) {
      throw new ApiError(`Áudio maior que ${LIMITES_MIDIA.audioMaxSeg} segundos`, 400);
    }

    const donoUuid = await this.validarDono(ctx, donoTipo, midia, entrada.donoUuid ?? null);

    const uuid = randomUUID();
    const path = `servicos/${ctx.companyUuid}/${donoTipo}/${uuid}.${extensao}`;
    await this.repository.inserir({
      uuid,
      companyUuid: ctx.companyUuid,
      donoTipo,
      donoUuid,
      midia,
      path,
      mime,
      tamanhoBytes: tamanho,
      duracaoSegundos: duracao,
      enviadoPorPessoaUuid: ctx.pessoaUuid,
    });
    const uploadUrl = await this.storage.generatePresignerPutUrl(path, mime, UPLOAD_EXPIRA_EM_SEGUNDOS);
    return { uuid, uploadUrl };
  }

  /**
   * Recebe pelo servidor uma imagem da empresa (equipe, sem pessoa), confere formato pelos bytes e tamanho, grava no
   * storage e já registra confirmada. Se o storage falhar, o registro é desfeito.
   */
  async gravarDaEmpresa(
    companyUuid: string,
    donoTipo: DonoDaEmpresa,
    buffer: unknown,
    aceitos: FormatoImagem["mime"][],
    mensagemFormato: string,
  ): Promise<{ uuid: string }> {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new ApiError("Envie uma imagem", 400);
    const formato = detectarImagem(buffer);
    if (!formato || !aceitos.includes(formato.mime)) throw new ApiError(mensagemFormato, 400);
    if (buffer.length > maxMb("foto") * MB) throw new ApiError(mensagemTamanho("foto"), 400);

    const uuid = randomUUID();
    const path = `servicos/${companyUuid}/${donoTipo}/${uuid}.${formato.ext}`;
    await this.repository.inserir({
      uuid,
      companyUuid,
      donoTipo,
      donoUuid: null,
      midia: "foto",
      path,
      mime: formato.mime,
      tamanhoBytes: buffer.length,
      duracaoSegundos: null,
      enviadoPorPessoaUuid: null,
    });
    try {
      await this.storage.upload(path, buffer, formato.mime);
    } catch (e) {
      await this.repository.excluir(companyUuid, uuid);
      throw e;
    }
    await this.repository.confirmar(companyUuid, uuid, buffer.length);
    return { uuid };
  }

  /** Confere o objeto enviado ao storage: tamanho dentro do declarado e do limite; senão remove e recusa. */
  async confirmar(ctx: ContextoUpload, uuid: string): Promise<{ uuid: string }> {
    const arquivo = await this.repository.buscar(ctx.companyUuid, uuid);
    if (!arquivo || arquivo.enviadoPorPessoaUuid !== ctx.pessoaUuid) throw new ApiError("Arquivo não encontrado", 404);
    // Arquivos da empresa entram já confirmados por gravarDaEmpresa; nunca por aqui.
    if (DONOS_DA_EMPRESA.includes(arquivo.donoTipo)) throw new ApiError("Arquivo não encontrado", 404);
    if (arquivo.confirmado) return { uuid };

    const objeto = await this.storage.headObject(arquivo.path);
    if (!objeto) throw new ApiError("Arquivo ainda não enviado", 400);
    const limite = Math.min(arquivo.tamanhoBytes ?? Infinity, maxMb(arquivo.midia) * MB);
    if (objeto.tamanhoBytes > limite) {
      await this.storage.remover(arquivo.path);
      await this.repository.excluir(ctx.companyUuid, uuid);
      throw new ApiError(mensagemTamanho(arquivo.midia), 400);
    }
    await this.repository.confirmar(ctx.companyUuid, uuid, objeto.tamanhoBytes);
    // Foto de perfil: a anterior só sai quando o perfil é salvo com a nova (PUT /prestador), nunca aqui.
    return { uuid };
  }

  /** URL de leitura; arquivo inexistente, de outra empresa ou sem permissão é sempre 404. */
  async urlLeitura(ctx: ContextoAcesso, uuid: string): Promise<{ url: string }> {
    const arquivo = await this.repository.buscar(ctx.companyUuid, uuid);
    if (!arquivo || !arquivo.confirmado || !(await podeVerArquivo(this.repository, ctx, arquivo))) {
      throw new ApiError("Arquivo não encontrado", 404);
    }
    return { url: await this.storage.generatePresignerUrl(arquivo.path, LEITURA_EXPIRA_EM_SEGUNDOS) };
  }

  /** Valida o dono e devolve o `dono_uuid` a gravar. */
  private async validarDono(ctx: ContextoUpload, donoTipo: ArquivoDono, midia: MidiaTipo, donoUuid: string | null): Promise<string | null> {
    const pessoa = ctx.pessoaUuid as string;
    switch (donoTipo) {
      case "pedido": {
        if (donoUuid && !(await this.repository.pedidoDoCliente(ctx.companyUuid, donoUuid, pessoa))) throw new ApiError("Pedido não encontrado", 404);
        const [max, nome] =
          midia === "foto"
            ? [LIMITES_MIDIA.pedidoMaxFotos, "fotos"]
            : midia === "video"
              ? [LIMITES_MIDIA.pedidoMaxVideos, "vídeos"]
              : [LIMITES_MIDIA.pedidoMaxAudios, "áudios"];
        const atual = await this.repository.contarMidiaPedido(ctx.companyUuid, pessoa, donoUuid, midia);
        if (atual >= max) throw new ApiError(`Limite de ${max} ${nome} por pedido`, 400);
        return donoUuid;
      }
      case "portfolio": {
        if (midia !== "foto") throw new ApiError("O portfólio aceita apenas fotos", 400);
        const prestador = await this.repository.prestadorDaPessoa(ctx.companyUuid, pessoa);
        if (!prestador) throw new ApiError("Apenas prestadores têm portfólio", 403);
        const atual = await this.repository.contarPortfolio(ctx.companyUuid, prestador.uuid);
        if (atual >= LIMITES_MIDIA.portfolioMaxFotos) throw new ApiError(`Limite de ${LIMITES_MIDIA.portfolioMaxFotos} fotos no portfólio`, 400);
        return prestador.uuid;
      }
      case "foto_pessoa":
        if (midia !== "foto") throw new ApiError("A foto de perfil aceita apenas imagem", 400);
        return pessoa;
      case "mensagem":
        if (midia === "video") throw new ApiError("A mensagem aceita apenas foto ou áudio", 400);
        if (!donoUuid || !(await this.repository.participaDaConversa(ctx.companyUuid, donoUuid, pessoa))) throw new ApiError("Conversa não encontrada", 404);
        return donoUuid;
      default:
        throw new ApiError("Tipo de arquivo inválido", 400);
    }
  }
}

export type { ArquivoServico };
