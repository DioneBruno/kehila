import { onMounted, ref } from "vue";
import type { ContaBancariaService } from "./contaBancaria.service";

type OpcaoBanco = { label: string; value: string; busca: string };

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Opções do select de bancos, com busca por código ou nome. */
export function useBancos(service: ContaBancariaService) {
  let todos: OpcaoBanco[] = [];
  const opcoesBancos = ref<OpcaoBanco[]>([]);

  onMounted(async () => {
    const bancos = await service.listarBancos();
    todos = bancos
      .map((banco) => ({
        label: `${banco.codigo} - ${banco.nome}`,
        value: banco.codigo,
        busca: normalizar(`${banco.codigo} ${banco.nome} ${banco.nomeExtenso}`),
      }))
      .sort((a, b) => a.value.localeCompare(b.value));
    opcoesBancos.value = todos;
  });

  function filtrarBancos(texto: string, update: (callback: () => void) => void) {
    update(() => {
      const termo = normalizar(texto.trim());
      opcoesBancos.value = termo ? todos.filter((banco) => banco.busca.includes(termo)) : todos;
    });
  }

  return { opcoesBancos, filtrarBancos };
}
