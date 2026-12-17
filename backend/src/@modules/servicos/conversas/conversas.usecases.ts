import { ApiError } from "src/@modules/shared/apiError";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { garantirUuid } from "../shared/garantirUuid";
import { ServicosNotificador } from "../eventos/servicosEventos";
import { ConversaDoParticipante, ConversasRepository, MSG_ANTES_DE_INVALIDO, MSG_CONVERSA_NAO_ENCONTRADA, MSG_PEDIDO_NAO_ENCONTRADO } from "./conversas.repository";
import { NotificarMensagem } from "./notificarMensagem";

const FOTO_EXPIRA_EM_SEGUNDOS = 10 * 60;
export const TEXTO_MAX = 2000;
export const MSG_TEXTO_OBRIGATORIO = "Escreva a mensagem";
export const MSG_TEXTO_LONGO = `A mensagem pode ter no máximo ${TEXTO_MAX} caracteres`;
export const MSG_MENSAGEM_VAZIA = "Escreva uma mensagem ou envie um arquivo";

/** Texto opcional: null se vazio; 400 se não for texto ou passar do limite. */
function textoOpcional(valor: unknown): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") throw new ApiError(MSG_TEXTO_OBRIGATORIO, 400);
  const texto = valor.trim();
  if (texto.length > TEXTO_MAX) throw new ApiError(MSG_TEXTO_LONGO, 400);
  return texto || null;
}

async function conversaDoParticipante(repository: ConversasRepository, companyUuid: string, pessoaUuid: string, uuid: string): Promise<ConversaDoParticipante> {
  const conversa = await repository.doParticipante(companyUuid, garantirUuid(uuid, MSG_CONVERSA_NAO_ENCONTRADA), pessoaUuid);
  if (!conversa) throw new ApiError(MSG_CONVERSA_NAO_ENCONTRADA, 404);
  return conversa;
}

export class IniciarInteresseUsecase {
  constructor(
    private readonly repository: ConversasRepository,
    private readonly notificar: NotificarMensagem,
  ) {}

  /** Pedido não liberado, não aberto ou prestador não aprovado: 404, igual ao detalhe do pedido. */
  async execute(companyUuid: string, pessoaUuid: string, pedidoUuid: string, body: any): Promise<{ conversaUuid: string }> {
    const texto = textoOpcional(body?.texto);
    if (!texto) throw new ApiError(MSG_TEXTO_OBRIGATORIO, 400);
    const gravada = await this.repository.interesse(companyUuid, pessoaUuid, garantirUuid(pedidoUuid, MSG_PEDIDO_NAO_ENCONTRADO), texto);
    await this.notificar.execute(companyUuid, gravada);
    return { conversaUuid: gravada.conversaUuid };
  }
}

export class ListarConversasUsecase {
  constructor(
    private readonly repository: ConversasRepository,
    private readonly storage: StorageInterface,
  ) {}

  async execute(companyUuid: string, pessoaUuid: string) {
    const conversas = await this.repository.listar(companyUuid, pessoaUuid);
    return Promise.all(
      conversas.map(async ({ outro: { fotoPath, ...outro }, ...c }) => ({
        ...c,
        outro: { ...outro, fotoUrl: fotoPath ? await this.storage.generatePresignerUrl(fotoPath, FOTO_EXPIRA_EM_SEGUNDOS) : null },
      })),
    );
  }
}

export class ListarMensagensUsecase {
  constructor(private readonly repository: ConversasRepository) {}

  /** `antesDe`: uuid de uma mensagem; devolve até 50 anteriores a ela (ou as últimas 50), em ordem cronológica. */
  async execute(companyUuid: string, pessoaUuid: string, conversaUuid: string, antesDe?: unknown) {
    const conversa = await conversaDoParticipante(this.repository, companyUuid, pessoaUuid, conversaUuid);
    let cursor: string | null = null;
    if (antesDe !== undefined && antesDe !== "") {
      if (typeof antesDe !== "string") throw new ApiError(MSG_ANTES_DE_INVALIDO, 400);
      try {
        cursor = garantirUuid(antesDe, MSG_ANTES_DE_INVALIDO);
      } catch {
        throw new ApiError(MSG_ANTES_DE_INVALIDO, 400);
      }
    }
    const { mensagens, temMais } = await this.repository.mensagens(companyUuid, conversa.uuid, pessoaUuid, cursor);
    return { mensagens: mensagens.reverse(), temMais };
  }
}

export class EnviarMensagemUsecase {
  constructor(
    private readonly repository: ConversasRepository,
    private readonly notificar: NotificarMensagem,
  ) {}

  async execute(companyUuid: string, pessoaUuid: string, conversaUuid: string, body: any): Promise<{ uuid: string }> {
    const conversa = await conversaDoParticipante(this.repository, companyUuid, pessoaUuid, conversaUuid);
    const texto = textoOpcional(body?.texto);
    let arquivoUuid: string | null = null;
    if (body?.arquivoUuid !== undefined && body?.arquivoUuid !== null) {
      try {
        arquivoUuid = garantirUuid(body.arquivoUuid, "Arquivo inválido");
      } catch {
        throw new ApiError("Arquivo inválido", 400);
      }
    }
    if (!texto && !arquivoUuid) throw new ApiError(MSG_MENSAGEM_VAZIA, 400);
    const gravada = await this.repository.enviar(companyUuid, conversa, pessoaUuid, texto, arquivoUuid);
    await this.notificar.execute(companyUuid, gravada);
    return { uuid: gravada.mensagemUuid };
  }
}

export class MarcarLidasUsecase {
  constructor(
    private readonly repository: ConversasRepository,
    private readonly notificador: ServicosNotificador,
  ) {}

  /** Só emite `conversa:atualizada` se alguma mensagem mudou (o app chama isto a cada abertura/polling). */
  async execute(companyUuid: string, pessoaUuid: string, conversaUuid: string): Promise<{ marcadas: number }> {
    const conversa = await conversaDoParticipante(this.repository, companyUuid, pessoaUuid, conversaUuid);
    const marcadas = await this.repository.marcarLidas(companyUuid, conversa.uuid, pessoaUuid);
    if (marcadas > 0) {
      try {
        this.notificador.emitirParaPessoa(companyUuid, conversa.outroUuid, "conversa:atualizada", { conversaUuid: conversa.uuid });
      } catch (e: any) {
        console.error("[servicos] falha ao emitir conversa:atualizada", e?.message ?? e);
      }
    }
    return { marcadas };
  }
}
