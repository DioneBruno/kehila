import { boot } from "quasar/wrappers";
import { io } from "socket.io-client";
import type { Socket } from "socket.io-client";
import { ref, watch } from "vue";
import { urlApi } from "src/@modules/http/urlApi";
import { useSessaoStore } from "src/stores/sessao";

type Ouvinte = (...args: any[]) => void;

let socket: Socket | null = null;
let religar: ReturnType<typeof setTimeout> | null = null;
const ouvintes = new Map<string, Set<Ouvinte>>();

/** Verdadeiro enquanto o socket está conectado; as telas usam para decidir se precisam de polling. */
export const socketConectado = ref(false);

function desconectar() {
  if (religar) clearTimeout(religar);
  religar = null;
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
  socketConectado.value = false;
}

/** Mensagens do middleware do gateway: só "não autorizado" é definitivo; "erro temporário" é falha do servidor. */
const NAO_AUTORIZADO = "não autorizado";
const ESPERA_MAXIMA_MS = 30_000;

function conectar(token: string) {
  desconectar();
  // A empresa é resolvida pela Origin do handshake; a pessoa, pelo token.
  socket = io(`${urlApi()}/servicos`, { auth: { token }, reconnection: true });
  const atual = socket;
  let tentativas = 0;
  atual.on("connect", () => {
    tentativas = 0;
    socketConectado.value = true;
  });
  atual.on("disconnect", () => {
    socketConectado.value = false;
  });
  atual.on("connect_error", (erro) => {
    socketConectado.value = false;
    // Token recusado não melhora tentando de novo: para aqui (reconecta só quando o token mudar).
    if (erro?.message === NAO_AUTORIZADO) {
      atual.disconnect();
      return;
    }
    // Erro de rede: o socket.io segue reconectando sozinho (socket.active). Erro vindo do middleware do servidor
    // ("erro temporário") desliga a reconexão automática: religa aqui, com espera crescente.
    if (!atual.active && socket === atual) {
      const espera = Math.min(ESPERA_MAXIMA_MS, 1000 * 2 ** tentativas++);
      if (religar) clearTimeout(religar);
      religar = setTimeout(() => {
        religar = null;
        if (socket === atual) atual.connect();
      }, espera);
    }
  });
  socket.onAny((nome: string, ...args: any[]) => {
    ouvintes.get(nome)?.forEach((ouvinte) => ouvinte(...args));
  });
}

/** Escuta um evento em tempo real do módulo; devolve a função que cancela. Vale também após reconexões. */
export function onEvento(nome: string, callback: Ouvinte): () => void {
  if (!ouvintes.has(nome)) ouvintes.set(nome, new Set());
  ouvintes.get(nome)!.add(callback);
  return () => {
    ouvintes.get(nome)?.delete(callback);
  };
}

export default boot(({ store }) => {
  const sessao = useSessaoStore(store);
  // Conecta só com sessão válida (token + pessoa carregada); desconecta no logout; reconecta quando o token muda.
  watch(
    () => (sessao.logado ? sessao.token : null),
    (token) => (token ? conectar(token) : desconectar()),
    { immediate: true },
  );
});
