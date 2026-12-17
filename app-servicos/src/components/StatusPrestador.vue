<template>
  <q-banner rounded :class="visual.classe" class="status-prestador">
    <template #avatar><q-icon :name="visual.icone" :color="visual.cor" /></template>
    <div class="text-subtitle1 text-weight-medium">{{ visual.titulo }}</div>
    <div>{{ visual.texto }}</div>
  </q-banner>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { PrestadorEu } from "src/@modules/http/servicos.http";

const props = defineProps<{ prestador: PrestadorEu }>();

const visual = computed(() => {
  const p = props.prestador;
  switch (p.status) {
    case "aprovado":
      return {
        titulo: "Cadastro aprovado",
        texto: `Seu plano: ${p.plano?.nome ?? "—"}`,
        icone: "verified",
        cor: "positive",
        classe: "bg-green-1",
      };
    case "recusado":
      return {
        titulo: "Cadastro recusado",
        texto: `Motivo: ${p.motivoStatus ?? "não informado"}. Corrija seus dados e salve para enviar de novo.`,
        icone: "cancel",
        cor: "negative",
        classe: "bg-red-1",
      };
    case "suspenso":
      return {
        titulo: "Cadastro suspenso",
        texto: `Motivo: ${p.motivoStatus ?? "não informado"}`,
        icone: "block",
        cor: "negative",
        classe: "bg-red-1",
      };
    default:
      return {
        titulo: "Em análise",
        texto: "Estamos conferindo seus dados. Avisaremos quando for aprovado.",
        icone: "hourglass_top",
        cor: "warning",
        classe: "bg-amber-1",
      };
  }
});
</script>
