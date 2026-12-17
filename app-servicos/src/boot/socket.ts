import { boot } from "quasar/wrappers";
import { io } from "socket.io-client";
import type { Socket } from "socket.io-client";
import { ref, watch } from "vue";
import { urlApi } from "src/@modules/http/urlApi";
import { useSessaoStore } from "src/stores/sessao";

type Ouvinte = (...args: any[]) => void;

let socket: Socket | null = null;
const ouvintes = new Map<string, Set<Ouvinte>>();

/** Verdadeiro enquanto o socket está conectado; as telas usam para decidir se precisam de polling. */
export const socketConectado = ref(false);

function desconectar() {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
  socketConectado.value = false;
}

function erroDeAutenticacao(erro: Error & { data?: any }): boolean {
  return /autoriz/i.test(erro?.message ?? "") || erro?.data?.status === 401;
}

function conectar(token: string) {
  desconectar();
  // A empresa é resolvida pela Origin do handshake; a pessoa, pelo token.
  socket = io(`${urlApi()}/servicos`, { auth: { token }, reconnection: true });
  const atual = socket;
  atual.on("connect", () => {
    socketConectado.value = true;
  });
  atual.on("disconnect", () => {
    socketConectado.value = false;
  });
  atual.on("connect_error", (erro) => {
    socketConectado.value = false;
    // Token recusado não melhora tentando de novo: para aqui (reconecta só quando o token mudar).
    // Qualquer outro erro (rede, servidor fora) segue com a reconexão automática do socket.io.
    if (erroDeAutenticacao(erro)) atual.disconnect();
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
