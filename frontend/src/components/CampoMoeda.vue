<template>
  <q-input
    v-bind="$attrs"
    :model-value="texto"
    :rules="regras"
    inputmode="decimal"
    autocomplete="off"
    @update:model-value="aoDigitar"
    @focus="focado = true"
    @blur="aoSair"
  >
    <template #prepend>
      <span class="text-body2 text-grey-7">R$</span>
    </template>
    <template v-for="(_, nome) in $slots" #[nome]="dados">
      <slot :name="nome" v-bind="dados || {}" />
    </template>
  </q-input>
</template>

<script lang="ts">
import type { PropType } from "vue";
import { computed, defineComponent, ref, watch } from "vue";
import { exibirMoeda, lerMoeda } from "./moeda";

type Regra = (valor: any) => boolean | string | Promise<boolean | string>;

/**
 * Campo de valor em reais. Aceita vírgula ou ponto como decimal ("1500,50", "1.500,50", "1500.50"),
 * exibe formatado ao sair do campo e devolve no v-model o valor com ponto decimal ("1500.50", ou ""
 * quando vazio) — com `v-model.number`, vira número. As `rules` recebem esse mesmo valor.
 */
export default defineComponent({
  name: "CampoMoeda",
  inheritAttrs: false,
  props: {
    modelValue: { type: [String, Number, null] as PropType<string | number | null>, default: "" },
    // Declarado para não ir em $attrs: o q-input aplicaria o `.number` ao texto digitado e
    // "1.080,50" viraria 1.08 antes de lerMoeda. O Vue ainda converte o valor emitido aqui.
    modelModifiers: { type: Object as PropType<Record<string, boolean>>, default: () => ({}) },
    rules: { type: Array as PropType<Regra[]>, default: () => [] },
  },
  emits: ["update:modelValue"],
  setup(props, { emit }) {
    const focado = ref(false);
    const texto = ref(exibirMoeda(props.modelValue));

    // Valor mudou por fora (formulário carregado, cálculo sugerido): reexibe, exceto enquanto digita.
    watch(
      () => props.modelValue,
      (valor) => {
        if (focado.value) return;
        texto.value = exibirMoeda(valor);
      },
    );

    function aoDigitar(valor: string | number | null) {
      texto.value = valor === null ? "" : String(valor).replace(/[^\d.,\-R$\s]/g, "");
      const lido = lerMoeda(texto.value);
      emit("update:modelValue", lido === null ? texto.value : lido);
    }

    function aoSair() {
      focado.value = false;
      const lido = lerMoeda(texto.value);
      if (lido !== null) texto.value = exibirMoeda(lido);
    }

    const regras = computed<Regra[]>(() => [
      () => lerMoeda(texto.value) !== null || "Valor inválido. Use até 2 casas decimais, ex.: 1.500,50",
      ...props.rules.map((regra) => () => regra(lerMoeda(texto.value) ?? texto.value)),
    ]);

    return { texto, focado, regras, aoDigitar, aoSair };
  },
});
</script>
