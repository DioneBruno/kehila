<template>
  <div>
    <q-form v-if="!telefoneEnviado" class="column q-gutter-y-md" @submit.prevent="cadastrar">
      <div class="text-subtitle1">Crie seu cadastro.</div>

      <q-btn-toggle
        v-model="form.tipo"
        spread
        no-caps
        unelevated
        toggle-color="primary"
        :options="[
          { label: 'Pessoa física', value: 'PF' },
          { label: 'Empresa', value: 'PJ' },
        ]"
      />

      <q-input
        v-model="form.nome"
        outlined
        autofocus
        autocomplete="name"
        :label="form.tipo === 'PJ' ? 'Nome da empresa' : 'Seu nome'"
        :rules="[(v: string) => !!v?.trim() || 'Informe o nome']"
        lazy-rules
      />
      <q-input
        v-model="form.telefone"
        outlined
        label="Seu celular"
        type="tel"
        inputmode="tel"
        autocomplete="tel-national"
        mask="(##) #####-####"
        unmasked-value
        :rules="[(v: string) => [10, 11].includes(v?.length) || 'Informe o DDD e o número']"
        lazy-rules
      />
      <q-input
        v-model="form.email"
        outlined
        label="E-mail (opcional)"
        type="email"
        autocomplete="email"
        :rules="[(v: string) => !v || /^\S+@\S+\.\S+$/.test(v) || 'E-mail inválido']"
        lazy-rules
      />

      <q-btn type="submit" color="primary" label="Cadastrar e receber código" class="botao-grande" no-caps unelevated :loading="enviando" />
      <q-btn flat no-caps color="primary" label="Já tenho cadastro" :to="{ name: 'entrar' }" />
    </q-form>

    <codigo-sms v-else :telefone="telefoneEnviado" @voltar="telefoneEnviado = ''" />
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import CodigoSms from "components/CodigoSms.vue";
import { servicosHttp } from "src/@modules/http/servicos.http";

const form = reactive<{ tipo: "PF" | "PJ"; nome: string; telefone: string; email: string }>({ tipo: "PF", nome: "", telefone: "", email: "" });
const telefoneEnviado = ref("");
const enviando = ref(false);

// O cadastro público já dispara o SMS com o código; basta seguir para a tela do código.
async function cadastrar() {
  enviando.value = true;
  try {
    await servicosHttp.cadastrar({
      tipo: form.tipo,
      nome: form.nome.trim(),
      telefone: form.telefone,
      email: form.email.trim() || undefined,
    });
    telefoneEnviado.value = form.telefone;
  } catch {
    // o 409 (celular ou e-mail já cadastrado) aparece com a mensagem do backend
  } finally {
    enviando.value = false;
  }
}
</script>
