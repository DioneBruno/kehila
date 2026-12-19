<template>
  <div>
    <q-form class="column q-gutter-y-md" @submit.prevent="cadastrar">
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
        v-model="form.email"
        outlined
        label="Seu e-mail"
        type="email"
        inputmode="email"
        autocomplete="email"
        :rules="[
          (v: string) =>
            /^\S+@\S+\.\S+$/.test(v?.trim() ?? '') ||
            'Informe um e-mail válido',
        ]"
        lazy-rules
      />
      <q-input
        v-model="form.senha"
        outlined
        label="Crie uma senha"
        :type="verSenha ? 'text' : 'password'"
        autocomplete="new-password"
        :rules="[
          (v: string) =>
            (v?.length ?? 0) >= SENHA_MINIMO ||
            `Use pelo menos ${SENHA_MINIMO} caracteres`,
        ]"
        lazy-rules
      >
        <template #append>
          <q-icon
            :name="verSenha ? 'visibility_off' : 'visibility'"
            class="cursor-pointer"
            @click="verSenha = !verSenha"
          />
        </template>
      </q-input>
      <div class="text-caption text-grey-7">
        O celular é opcional: você pode informá-lo depois no Perfil.
      </div>

      <q-btn
        type="submit"
        color="primary"
        label="Cadastrar"
        class="botao-grande"
        no-caps
        unelevated
        :loading="enviando"
      />
      <q-btn
        flat
        no-caps
        color="primary"
        label="Já tenho cadastro"
        :to="{ name: 'entrar' }"
      />
      <q-btn
        flat
        no-caps
        color="grey-8"
        icon="arrow_back"
        label="Ver os serviços"
        :to="{ name: 'vitrine' }"
      />
    </q-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import { Notify } from "quasar";
import { useRouter } from "vue-router";
import { useSessaoStore } from "src/stores/sessao";
import { irDepoisDeEntrar } from "src/@modules/sessao/destino";

const SENHA_MINIMO = 8;

const sessao = useSessaoStore();
const router = useRouter();
const form = reactive<{
  tipo: "PF" | "PJ";
  nome: string;
  email: string;
  senha: string;
}>({ tipo: "PF", nome: "", email: "", senha: "" });
const verSenha = ref(false);
const enviando = ref(false);

// O cadastro por e-mail e senha já devolve a sessão: entra direto, sem código por SMS.
async function cadastrar() {
  if (enviando.value) return;
  enviando.value = true;
  try {
    await sessao.cadastrarComEmail({
      tipo: form.tipo,
      nome: form.nome.trim(),
      email: form.email.trim().toLowerCase(),
      senha: form.senha,
    });
    await irDepoisDeEntrar(router);
  } catch (error: any) {
    // Erros do servidor (409 de e-mail já cadastrado, 429) já aparecem com a mensagem do backend (interceptor).
    if (!error?.isAxiosError) {
      Notify.create({
        type: "negative",
        message: error?.message || "Não foi possível concluir. Tente de novo.",
        position: "bottom",
      });
    }
  } finally {
    enviando.value = false;
  }
}
</script>
