<template>
  <q-page class="pagina">
    <div class="row items-center q-mb-md">
      <q-btn
        flat
        round
        icon="arrow_back"
        aria-label="Voltar"
        :to="{ name: 'pedido', params: { uuid } }"
      />
      <div class="text-h6">Avaliar o serviço</div>
    </div>

    <q-form class="column q-gutter-y-md" @submit.prevent="enviar">
      <div class="text-subtitle1">Como foi o serviço?</div>
      <q-rating
        v-model="nota"
        size="48px"
        :max="5"
        color="amber-8"
        icon="star_border"
        icon-selected="star"
        class="self-center"
      />
      <q-input
        v-model="comentario"
        outlined
        stack-label
        type="textarea"
        autogrow
        label="Quer contar mais? (opcional)"
        maxlength="1000"
        counter
      />
      <q-btn
        type="submit"
        color="primary"
        unelevated
        no-caps
        label="Enviar avaliação"
        class="botao-grande"
        :loading="enviando"
        :disable="!nota"
      />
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

const nota = ref(0);
const comentario = ref("");
const enviando = ref(false);

async function enviar() {
  if (!nota.value) return;
  enviando.value = true;
  try {
    await pedidoHttp.avaliar(props.uuid, nota.value, comentario.value.trim());
    Notify.create({
      type: "positive",
      message: "Obrigado pela sua avaliação!",
      position: "bottom",
    });
    await router.replace({ name: "pedido", params: { uuid: props.uuid } });
  } catch {
    // o erro já foi mostrado
  } finally {
    enviando.value = false;
  }
}
</script>
