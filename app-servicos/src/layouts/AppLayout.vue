<template>
  <q-layout view="hHh lpR fFf">
    <q-header
      v-if="sessao.podeAlternar && !$route.meta.semAbas"
      class="bg-white text-grey-8"
      bordered
    >
      <div class="row justify-center q-pa-xs">
        <q-btn-toggle
          :model-value="sessao.modo"
          no-caps
          unelevated
          dense
          toggle-color="primary"
          color="white"
          text-color="primary"
          :options="[
            { label: 'Sou cliente', value: 'cliente' },
            { label: 'Sou prestador', value: 'prestador' },
          ]"
          @update:model-value="trocarModo"
        />
      </div>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>

    <q-footer v-if="!$route.meta.semAbas" class="bg-white text-grey-8">
      <q-tabs
        no-caps
        dense
        align="justify"
        active-color="primary"
        indicator-color="primary"
        class="text-grey-7"
      >
        <q-route-tab
          v-for="aba in abas"
          :key="aba.nome"
          :to="{ name: aba.nome }"
          :icon="aba.icone"
          :label="aba.rotulo"
          :exact="aba.nome === 'inicio'"
        />
      </q-tabs>
    </q-footer>
  </q-layout>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { useSessaoStore } from "src/stores/sessao";
import type { Modo } from "src/stores/sessao";

const sessao = useSessaoStore();
const router = useRouter();

const ABAS_CLIENTE = [
  { nome: "inicio", rotulo: "Início", icone: "home" },
  { nome: "pedidos", rotulo: "Pedidos", icone: "assignment" },
  { nome: "conversas", rotulo: "Conversas", icone: "chat" },
  { nome: "perfil", rotulo: "Perfil", icone: "person" },
];

const ABAS_PRESTADOR = [
  { nome: "inicio", rotulo: "Início", icone: "home" },
  { nome: "trabalhos", rotulo: "Trabalhos", icone: "handyman" },
  { nome: "conversas", rotulo: "Conversas", icone: "chat" },
  { nome: "perfil", rotulo: "Perfil", icone: "person" },
];

const abas = computed(() =>
  sessao.modo === "prestador" ? ABAS_PRESTADOR : ABAS_CLIENTE,
);

function trocarModo(modo: Modo) {
  sessao.definirModo(modo);
  // As telas de um modo não servem ao outro: volta para o início do modo escolhido.
  void router.push({ name: "inicio" });
}
</script>
