<template>
  <q-btn
    v-if="podeGerar"
    flat
    dense
    no-caps
    :round="compacto"
    color="primary"
    icon="receipt_long"
    :label="compacto ? undefined : 'Gerar financeiro'"
    title="Gerar financeiro (boleto)"
    @click="gerar"
  />
  <q-btn
    v-if="aluguel.financeiro?.linkBoleto"
    flat
    dense
    no-caps
    :round="compacto"
    color="primary"
    icon="open_in_new"
    :label="compacto ? undefined : 'Ver boleto'"
    title="Ver boleto"
    :href="aluguel.financeiro.linkBoleto"
    target="_blank"
  />
  <q-btn
    v-if="ativo"
    flat
    dense
    no-caps
    :round="compacto"
    color="negative"
    icon="money_off"
    :label="compacto ? undefined : 'Cancelar financeiro'"
    title="Cancelar financeiro"
    @click="cancelar"
  />
</template>

<script lang="ts">
import { useQuasar } from "quasar";
import { computed, defineComponent, type PropType } from "vue";
import type { Aluguel } from "src/@modules/imoveis/aluguel.http";
import { ImoveisService, financeiroAtivo } from "./imoveis.service";

/** Gerar financeiro, ver boleto e cancelar financeiro de um aluguel. */
export default defineComponent({
  name: "AluguelFinanceiroAcoes",
  props: {
    aluguel: { type: Object as PropType<Aluguel>, required: true },
    /** Só ícones (tabela). */
    compacto: { type: Boolean, default: false },
  },
  emits: ["alterado"],
  setup(props, { emit }) {
    const $q = useQuasar();
    const $service = new ImoveisService();
    const ativo = computed(() => financeiroAtivo(props.aluguel));
    const podeGerar = computed(
      () => props.aluguel.situacao !== "pago" && !props.aluguel.financeiro,
    );

    async function gerar() {
      const r = await $service.gerarFinanceiroAluguel(props.aluguel.uuid);
      if (!r) return;
      emit("alterado");
      const link = r.linkBoleto;
      // O clique na confirmação conta como gesto do usuário; se o navegador bloquear, oferece o link.
      if (link && !window.open(link, "_blank")) {
        $q.notify({
          message: "Boleto emitido",
          timeout: 0,
          actions: [
            { label: "Abrir boleto", color: "white", handler: () => window.open(link, "_blank") },
            { label: "Fechar", color: "white" },
          ],
        });
      }
    }

    async function cancelar() {
      if (await $service.cancelarFinanceiroAluguel(props.aluguel.uuid)) emit("alterado");
    }

    return { ativo, podeGerar, gerar, cancelar };
  },
});
</script>
