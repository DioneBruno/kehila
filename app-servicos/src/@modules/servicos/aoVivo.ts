import { onUnmounted } from "vue";
import { onEvento } from "src/boot/socket";

/** Executa `aoMudar` a cada evento dado (com o payload) e cancela tudo ao desmontar a tela. */
export function aoVivo(eventos: string[], aoMudar: (evento: string, dados: any) => void) {
  const cancelar = eventos.map((evento) => onEvento(evento, (dados: any) => aoMudar(evento, dados)));
  onUnmounted(() => cancelar.forEach((c) => c()));
}
