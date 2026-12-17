<template>
  <q-page class="pagina">
    <div class="row items-center q-mb-md">
      <q-btn flat round icon="arrow_back" aria-label="Voltar" :to="{ name: 'pedido', params: { uuid } }" />
      <div class="text-h6">O serviço não foi realizado</div>
    </div>

    <q-form class="column q-gutter-y-md" @submit.prevent="enviar">
      <div>Conte o que aconteceu. A equipe vai acompanhar o caso.</div>
      <q-input v-model="relato" outlined type="textarea" autogrow label="O que aconteceu? (opcional)" maxlength="2000" counter />
      <q-btn type="submit" color="negative" unelevated no-caps label="Informar que não foi realizado" class="botao-grande" :loading="enviando" />
    </q-form>
  </q-page>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { Notify } from "quasar";
import { useRouter } from "vue-router";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";

const props = defineProps<{ uuid: string }>();
const router = useRouter();

const relato = ref("");
const enviando = ref(false);

async function enviar() {
  enviando.value = true;
  try {
    await pedidoHttp.naoRealizado(props.uuid, relato.value.trim());
    Notify.create({ type: "positive", message: "Recebemos o seu aviso.", position: "bottom" });
    await router.replace({ name: "pedido", params: { uuid: props.uuid } });
  } catch {
    // o erro (inclusive "só é possível informar após 7 dias") já foi mostrado
  } finally {
    enviando.value = false;
  }
}
</script>
