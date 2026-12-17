import { onUnmounted, watch } from "vue";
import { onEvento, socketConectado } from "src/boot/socket";

/** Evento sintético: o socket voltou a conectar e a tela pode ter perdido algo enquanto estava fora. */
export const RECONECTOU = "socket:reconectado";

/** Executa `aoMudar` a cada evento dado (com o payload) e ao reconectar; cancela tudo ao desmontar a tela. */
export function aoVivo(eventos: string[], aoMudar: (evento: string, dados: any) => void) {
  const cancelar = eventos.map((evento) => onEvento(evento, (dados: any) => aoMudar(evento, dados)));
  const parar = watch(socketConectado, (conectado) => {
    if (conectado) aoMudar(RECONECTOU, null);
  });
  onUnmounted(() => {
    cancelar.forEach((c) => c());
    parar();
  });
}
