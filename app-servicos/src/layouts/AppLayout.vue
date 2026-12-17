<template>
  <q-layout view="hHh lpR fFf">
    <q-page-container>
      <router-view />
    </q-page-container>

    <q-footer v-if="!$route.meta.semAbas" elevated class="bg-white text-grey-8">
      <q-tabs
        no-caps
        dense
        align="justify"
        active-color="primary"
        indicator-color="primary"
        class="text-grey-7"
      >
        <q-route-tab v-for="aba in abas" :key="aba.nome" :to="{ name: aba.nome }" :icon="aba.icone" :label="aba.rotulo" :exact="aba.nome === 'inicio'" />
      </q-tabs>
    </q-footer>
  </q-layout>
</template>

<script setup lang="ts">
const abas = [
  { nome: "inicio", rotulo: "Início", icone: "home" },
  { nome: "pedidos", rotulo: "Pedidos", icone: "assignment" },
  { nome: "conversas", rotulo: "Conversas", icone: "chat" },
  { nome: "perfil", rotulo: "Perfil", icone: "person" },
];
</script>
