<template>
  <div v-if="clientId" class="column items-center">
    <div ref="alvo" :style="{ minHeight: '44px' }" />
    <div v-if="falhou" class="text-caption text-negative q-mt-xs">Não foi possível carregar o login do Google.</div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { renderizarBotaoGoogle } from "src/@modules/servicos/google";

const props = defineProps<{ clientId: string | null; texto?: "signin_with" | "signup_with" | "continue_with" }>();
const emit = defineEmits<{ credential: [credential: string] }>();

const alvo = ref<HTMLElement | null>(null);
const falhou = ref(false);

onMounted(async () => {
  if (!props.clientId || !alvo.value) return;
  try {
    const largura = Math.min(alvo.value.parentElement?.clientWidth || 320, 400);
    await renderizarBotaoGoogle(alvo.value, props.clientId, (credential) => emit("credential", credential), {
      text: props.texto ?? "continue_with",
      width: largura,
    });
  } catch {
    falhou.value = true;
  }
});
</script>
