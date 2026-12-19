<template>
  <div>
    <q-form
      v-if="!telefoneEnviado"
      class="column q-gutter-y-md"
      @submit.prevent="porCelular ? pedirCodigo() : entrarComSenha()"
    >
      <q-banner v-if="vindoDoPedido" rounded class="bg-blue-1 text-grey-9">
        <template #avatar><q-icon name="info" color="primary" /></template>
        Para fazer seu pedido, entre ou crie seu cadastro. É rápido.
      </q-banner>
      <template v-if="!porCelular">
        <div class="text-subtitle1">Entre com seu e-mail e senha.</div>
        <q-input
          v-model="email"
          outlined
          autofocus
          label="Seu e-mail"
          type="email"
          inputmode="email"
          autocomplete="username"
          :rules="[(v: string) => !!v?.trim() || 'Informe o e-mail']"
          lazy-rules
        />
        <q-input
          v-model="senha"
          outlined
          label="Senha"
          :type="verSenha ? 'text' : 'password'"
          autocomplete="current-password"
          :rules="[(v: string) => !!v || 'Informe a senha']"
          lazy-rules
        >
          <template #append>
            <q-icon :name="verSenha ? 'visibility_off' : 'visibility'" class="cursor-pointer" @click="verSenha = !verSenha" />
          </template>
        </q-input>
        <q-btn type="submit" color="primary" label="Entrar" class="botao-grande" no-caps unelevated :loading="enviando" />
        <q-btn flat no-caps color="primary" icon="sms" label="Entrar com código por SMS" @click="porCelular = true" />
      </template>
      <template v-else>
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
        :rules="[
          (v: string) =>
            [10, 11].includes(v?.length) || 'Informe o DDD e o número',
        ]"
        lazy-rules
      />
      <q-btn
        type="submit"
        color="primary"
        label="Receber código"
        class="botao-grande"
        no-caps
        unelevated
        :loading="enviando"
      />
        <q-btn flat no-caps color="primary" icon="mail" label="Entrar com e-mail e senha" @click="porCelular = false" />
      </template>
      <q-btn
        flat
        no-caps
        color="primary"
        label="Não tenho cadastro"
        :to="{ name: 'cadastro' }"
      />
      <template v-if="marca.googleClientId">
        <div class="row items-center q-gutter-x-sm text-grey-7">
          <q-separator class="col" />
          <div>ou</div>
          <q-separator class="col" />
        </div>
        <q-inner-loading :showing="entrandoGoogle" />
        <botao-google
          :client-id="marca.googleClientId"
          texto="continue_with"
          @credential="entrarComGoogle"
        />
      </template>
      <q-btn flat no-caps color="grey-8" icon="arrow_back" label="Ver os serviços" :to="{ name: 'vitrine' }" />
    </q-form>

    <codigo-sms
      v-else
      :telefone="telefoneEnviado"
      @voltar="telefoneEnviado = ''"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { Notify } from "quasar";
import { useRouter } from "vue-router";
import BotaoGoogle from "components/BotaoGoogle.vue";
import CodigoSms from "components/CodigoSms.vue";
import { useMarcaStore } from "src/stores/marca";
import { useSessaoStore } from "src/stores/sessao";
import { destino, irDepoisDeEntrar } from "src/@modules/sessao/destino";

const sessao = useSessaoStore();
const marca = useMarcaStore();
const router = useRouter();
const entrandoGoogle = ref(false);
const vindoDoPedido = destino.existe();

const porCelular = ref(false);
const email = ref("");
const senha = ref("");
const verSenha = ref(false);
const telefone = ref("");
const telefoneEnviado = ref("");
const enviando = ref(false);

async function entrarComGoogle(credential: string) {
  if (entrandoGoogle.value) return;
  entrandoGoogle.value = true;
  try {
    await sessao.entrarComGoogle(credential);
    await irDepoisDeEntrar(router);
  } catch (error: any) {
    // Erro do servidor (inclusive o 409 de e-mail já cadastrado) já foi mostrado pelo interceptor.
    if (!error?.isAxiosError) {
      Notify.create({
        type: "negative",
        message: error?.message || "Não foi possível entrar. Tente de novo.",
        position: "bottom",
      });
    }
  } finally {
    entrandoGoogle.value = false;
  }
}

async function entrarComSenha() {
  if (enviando.value) return;
  enviando.value = true;
  try {
    await sessao.entrarComSenha(email.value.trim().toLowerCase(), senha.value);
    await irDepoisDeEntrar(router);
  } catch (error: any) {
    // 401 "Credenciais inválidas" e demais erros do servidor já foram mostrados pelo interceptor.
    if (!error?.isAxiosError) {
      Notify.create({ type: "negative", message: error?.message || "Não foi possível entrar. Tente de novo.", position: "bottom" });
    }
  } finally {
    enviando.value = false;
  }
}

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
