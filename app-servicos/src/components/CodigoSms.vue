<template>
  <q-form class="column q-gutter-y-md" @submit.prevent="confirmar">
    <div class="text-body1">
      Enviamos um código de 6 dígitos por SMS para <strong>{{ telefoneMascarado }}</strong>.
    </div>

    <q-input
      v-model="codigo"
      outlined
      autofocus
      label="Código"
      inputmode="numeric"
      autocomplete="one-time-code"
      mask="######"
      unmasked-value
      input-class="text-h5 text-center"
      :rules="[(v: string) => v?.length === 6 || 'Digite os 6 dígitos']"
      lazy-rules
    />

    <q-btn type="submit" color="primary" label="Entrar" class="botao-grande" no-caps unelevated :loading="enviando" />

    <div class="row justify-between items-center">
      <q-btn flat no-caps color="primary" label="Voltar" @click="emit('voltar')" />
      <q-btn
        flat
        no-caps
        color="primary"
        :disable="espera > 0"
        :label="espera > 0 ? `Reenviar código (${espera}s)` : 'Reenviar código'"
        @click="reenviar"
      />
    </div>
  </q-form>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { Notify } from "quasar";
import { useRouter } from "vue-router";
import { useSessaoStore } from "src/stores/sessao";
import { irDepoisDeEntrar } from "src/@modules/sessao/destino";

const props = defineProps<{ telefone: string }>();
const emit = defineEmits<{ voltar: [] }>();

const sessao = useSessaoStore();
const router = useRouter();

const codigo = ref("");
const enviando = ref(false);
const espera = ref(60);

const telefoneMascarado = computed(() => {
  const d = props.telefone;
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
});

const relogio = setInterval(() => {
  if (espera.value > 0) espera.value -= 1;
}, 1000);
onBeforeUnmount(() => clearInterval(relogio));

async function confirmar() {
  if (codigo.value.length !== 6) return;
  enviando.value = true;
  try {
    await sessao.entrar(props.telefone, codigo.value);
    await irDepoisDeEntrar(router);
  } catch (error: any) {
    // Erro do servidor já foi mostrado pelo interceptor; o que sobra é a falha de abrir a conta depois do código.
    if (!error?.isAxiosError) {
      Notify.create({ type: "negative", message: error?.message || "Não foi possível entrar. Tente de novo.", position: "bottom" });
    }
    codigo.value = "";
  } finally {
    enviando.value = false;
  }
}

async function reenviar() {
  try {
    await sessao.pedirCodigo(props.telefone);
    espera.value = 60;
  } catch {
    // o erro já foi mostrado
  }
}
</script>
