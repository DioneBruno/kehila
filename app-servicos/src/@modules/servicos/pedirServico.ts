import type { Router } from "vue-router";
import { destino } from "src/@modules/sessao/destino";

/**
 * Para pedir é preciso conta: guarda o novo pedido (já com o serviço, se escolheu um) como destino e manda
 * entrar. Depois do login o app volta direto para `pedidos/novo?servico=<uuid>`.
 */
export function pedirServico(router: Router, servicoUuid?: string) {
  const caminho = router.resolve({ name: "pedido-novo", query: servicoUuid ? { servico: servicoUuid } : {} }).fullPath;
  destino.definir(caminho);
  void router.push({ name: "entrar" });
}
