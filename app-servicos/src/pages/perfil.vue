<template>
  <q-page class="pagina">
    <div class="text-h6">Perfil</div>
    <div v-if="sessao.pessoa" class="q-my-md">
      <div class="text-subtitle1">{{ sessao.pessoa.nome }}</div>
      <div class="text-grey-7">{{ sessao.pessoa.telefone }}</div>
    </div>
    <q-btn outline color="negative" label="Sair" class="botao-grande full-width" no-caps :loading="saindo" @click="sair" />
  </q-page>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useSessaoStore } from "src/stores/sessao";

const sessao = useSessaoStore();
const router = useRouter();
const saindo = ref(false);

async function sair() {
  saindo.value = true;
  await sessao.sair();
  await router.replace({ name: "entrar" });
}
</script>
