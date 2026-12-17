<template>
  <div class="player-audio">
    <audio v-if="origem" :src="origem" controls preload="metadata" class="full-width" />
    <div v-else-if="falhou" class="text-negative text-caption">Não foi possível carregar o áudio.</div>
    <q-skeleton v-else type="QInput" height="40px" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { urlDoArquivo } from "src/@modules/servicos/arquivo.http";

// Ou recebe o endereço direto (gravação ainda no aparelho) ou o uuid do arquivo já enviado.
const props = defineProps<{ src?: string; arquivoUuid?: string }>();

const origem = ref(props.src ?? "");
const falhou = ref(false);

onMounted(async () => {
  if (origem.value || !props.arquivoUuid) return;
  try {
    origem.value = await urlDoArquivo(props.arquivoUuid);
  } catch {
    falhou.value = true;
  }
});
</script>
