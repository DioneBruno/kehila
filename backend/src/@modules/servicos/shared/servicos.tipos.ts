export type PessoaTipo = "PF" | "PJ";
export type PrestadorStatus = "pendente" | "aprovado" | "recusado" | "suspenso";
export type PedidoStatus = "aberto" | "contratado" | "finalizado" | "avaliado" | "cancelado" | "nao_realizado" | "expirado";
export type ConversaStatus = "ativa" | "somente_leitura";
export type MidiaTipo = "foto" | "video" | "audio";
export type ArquivoDono = "pedido" | "portfolio" | "mensagem" | "foto_pessoa" | "icone_app" | "categoria" | "grupo" | "servico";
export type OcorrenciaStatus = "aberta" | "resolvida";

/** Máximo de serviços visíveis marcados por prestador (marcações em serviços ocultos não contam). */
export const LIMITE_SERVICOS_PRESTADOR = 300;

function inteiro(nome: string, padrao: number): number {
  const valor = Number(process.env[nome]);
  return Number.isFinite(valor) && valor > 0 ? valor : padrao;
}

export const LIMITES_MIDIA = {
  pedidoMaxFotos: inteiro("SERVICOS_PEDIDO_MAX_FOTOS", 10),
  pedidoMaxVideos: inteiro("SERVICOS_PEDIDO_MAX_VIDEOS", 2),
  pedidoMaxAudios: inteiro("SERVICOS_PEDIDO_MAX_AUDIOS", 3),
  fotoMaxMb: inteiro("SERVICOS_FOTO_MAX_MB", 10),
  videoMaxMb: inteiro("SERVICOS_VIDEO_MAX_MB", 80),
  videoMaxSeg: inteiro("SERVICOS_VIDEO_MAX_SEG", 60),
  audioMaxMb: inteiro("SERVICOS_AUDIO_MAX_MB", 10),
  audioMaxSeg: inteiro("SERVICOS_AUDIO_MAX_SEG", 180),
  portfolioMaxFotos: inteiro("SERVICOS_PORTFOLIO_MAX_FOTOS", 20),
} as const;
