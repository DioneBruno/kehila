<template>
  <div>
    <q-form v-if="!telefoneEnviado" class="column q-gutter-y-md" @submit.prevent="pedirCodigo">
      <div class="text-subtitle1">Digite seu celular para entrar.</div>
      <q-input
        v-model="telefone"
        outlined
        autofocus
        label="Seu celular"
        type="tel"
        inputmode="tel"
        autocomplete="tel-national"
        mask="(##) #####-####"
        unmasked-value
        :rules="[(v: string) => [10, 11].includes(v?.length) || 'Informe o DDD e o número']"
        lazy-rules
      />
      <q-btn type="submit" color="primary" label="Receber código" class="botao-grande" no-caps unelevated :loading="enviando" />
      <q-btn flat no-caps color="primary" label="Não tenho cadastro" :to="{ name: 'cadastro' }" />
    </q-form>

    <codigo-sms v-else :telefone="telefoneEnviado" @voltar="telefoneEnviado = ''" />
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import CodigoSms from "components/CodigoSms.vue";
import { useSessaoStore } from "src/stores/sessao";

const sessao = useSessaoStore();

const telefone = ref("");
const telefoneEnviado = ref("");
const enviando = ref(false);

async function pedirCodigo() {
  enviando.value = true;
  try {
    await sessao.pedirCodigo(telefone.value);
    telefoneEnviado.value = telefone.value;
  } catch {
    // o erro já foi mostrado
  } finally {
    enviando.value = false;
  }
}
</script>
