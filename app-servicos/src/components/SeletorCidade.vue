<template>
  <q-select
    :model-value="modelValue"
    outlined
    use-input
    hide-selected
    fill-input
    input-debounce="300"
    :label="label"
    :options="opcoes"
    :option-label="rotulo"
    option-value="ibge"
    :loading="buscando"
    :rules="rules"
    lazy-rules
    @filter="filtrar"
    @update:model-value="(v) => emit('update:modelValue', v)"
  >
    <template #no-option>
      <q-item>
        <q-item-section class="text-grey">Digite o nome da cidade</q-item-section>
      </q-item>
    </template>
  </q-select>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { cidadeHttp } from "src/@modules/servicos/cidade.http";
import type { Cidade } from "src/@modules/servicos/cidade.http";

withDefaults(defineProps<{ modelValue: Cidade | null; label?: string; rules?: any[] }>(), { label: "Cidade", rules: () => [] });
const emit = defineEmits<{ "update:modelValue": [valor: Cidade | null] }>();

const opcoes = ref<Cidade[]>([]);
const buscando = ref(false);

const rotulo = (c: Cidade) => `${c.nome} - ${c.uf}`;

function filtrar(texto: string, atualizar: (fn: () => void) => void, abortar: () => void) {
  if (texto.trim().length < 2) {
    abortar();
    return;
  }
  buscando.value = true;
  cidadeHttp
    .buscar(texto.trim())
    .then((lista) => atualizar(() => (opcoes.value = lista)))
    .catch(() => abortar())
    .finally(() => (buscando.value = false));
}
</script>
