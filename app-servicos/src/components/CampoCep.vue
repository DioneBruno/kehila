<template>
  <q-input
    :model-value="digitosCep(modelValue)"
    outlined
    label="CEP (opcional)"
    :hint="aviso || 'Se souber, preenchemos o endereço para você'"
    inputmode="numeric"
    autocomplete="postal-code"
    mask="#####-###"
    unmasked-value
    :loading="buscando"
    :rules="[(v: string) => !v || v.length === 8 || 'CEP incompleto']"
    lazy-rules
    @update:model-value="digitou"
  />
</template>

<script setup lang="ts">
import { ref } from "vue";
import {
  buscarCep,
  digitosCep,
  type EnderecoDoCep,
} from "src/@modules/servicos/cep";

const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{
  "update:modelValue": [cep: string];
  /** O CEP digitado existe: a tela preenche os campos com ele. */
  achado: [endereco: EnderecoDoCep];
}>();

const buscando = ref(false);
const aviso = ref("");
/** Só a busca do último CEP digitado vale. */
let consulta = 0;

async function digitou(valor: string | number | null) {
  const cep = digitosCep(String(valor ?? ""));
  if (cep === digitosCep(props.modelValue)) return;
  emit("update:modelValue", cep);
  const minha = ++consulta;
  aviso.value = "";
  buscando.value = false;
  if (cep.length !== 8) return;
  buscando.value = true;
  try {
    const achado = await buscarCep(cep);
    if (minha !== consulta) return;
    if (achado) emit("achado", achado);
    else aviso.value = "CEP não encontrado. Preencha o endereço abaixo.";
  } catch {
    if (minha === consulta)
      aviso.value =
        "Não foi possível buscar o CEP. Preencha o endereço abaixo.";
  } finally {
    if (minha === consulta) buscando.value = false;
  }
}
</script>
