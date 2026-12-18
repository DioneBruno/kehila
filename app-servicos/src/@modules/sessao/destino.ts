import type { Router } from "vue-router";

/**
 * Para onde ir depois de entrar: quem toca em "pedir" na vitrine sem estar logado passa pelo
 * entrar/cadastro/código e volta direto para o pedido. Fica na sessionStorage para sobreviver à troca
 * entre as telas de entrar e de cadastro (e some ao fechar a aba).
 */
const CHAVE = "servicos:destino";

export const destino = {
  definir: (caminho: string) => sessionStorage.setItem(CHAVE, caminho),
  existe: () => !!sessionStorage.getItem(CHAVE),
  limpar: () => sessionStorage.removeItem(CHAVE),
};

/** Depois do login: vai para o destino guardado (só caminhos internos) ou para o início. */
export async function irDepoisDeEntrar(router: Router) {
  const caminho = sessionStorage.getItem(CHAVE);
  destino.limpar();
  if (caminho && caminho.startsWith("/") && !caminho.startsWith("//")) {
    await router.replace(caminho);
  } else {
    await router.replace({ name: "inicio" });
  }
}
