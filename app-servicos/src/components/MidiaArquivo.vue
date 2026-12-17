<template>
  <div>
    <template v-if="url">
      <video v-if="midia === 'video'" :src="url" controls preload="metadata" class="midia" />
      <img v-else :src="url" class="midia midia-foto" alt="Foto" @click="ampliada = true" />
    </template>
    <div v-else-if="falhou" class="text-negative text-caption">Não foi possível carregar o arquivo.</div>
    <q-skeleton v-else height="160px" />

    <q-dialog v-model="ampliada">
      <img :src="url" class="midia-ampliada" alt="Foto ampliada" @click="ampliada = false" />
    </q-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { urlDoArquivo } from "src/@modules/servicos/arquivo.http";

const props = defineProps<{ arquivoUuid: string; midia: "foto" | "video" }>();

const url = ref("");
const falhou = ref(false);
const ampliada = ref(false);

onMounted(async () => {
  try {
    url.value = await urlDoArquivo(props.arquivoUuid);
  } catch {
    falhou.value = true;
  }
});
</script>

<style scoped>
.midia {
  display: block;
  width: 100%;
  max-height: 320px;
  object-fit: cover;
  border-radius: 8px;
  background: #000;
}
.midia-foto {
  cursor: zoom-in;
}
.midia-ampliada {
  max-width: 100%;
  max-height: 90vh;
  object-fit: contain;
}
</style>
