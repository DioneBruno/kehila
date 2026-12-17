<template>
  <q-card flat bordered class="q-mb-md">
    <q-card-section class="row items-center no-wrap">
      <q-avatar size="56px" color="grey-3" text-color="grey-8" class="q-mr-md">
        <img v-if="interessado.fotoUrl" :src="interessado.fotoUrl" alt="" />
        <q-icon v-else name="person" />
      </q-avatar>
      <div class="col">
        <div class="text-subtitle1 text-weight-medium">{{ interessado.nome }}</div>
        <div class="row items-center text-grey-8">
          <q-icon name="star" color="amber-8" size="18px" class="q-mr-xs" />
          <span>{{ formatarNota(interessado.notaMedia) }}</span>
          <span v-if="interessado.avaliacoesQtd" class="q-ml-xs text-grey-7">
            ({{ interessado.avaliacoesQtd }} {{ interessado.avaliacoesQtd === 1 ? "avaliação" : "avaliações" }})
          </span>
        </div>
        <q-chip v-if="contratado" dense color="positive" text-color="white" icon="check" label="Contratado" class="q-ml-none" />
      </div>
    </q-card-section>
    <q-card-actions v-if="$slots.default" class="q-px-md q-pb-md">
      <slot />
    </q-card-actions>
  </q-card>
</template>

<script setup lang="ts">
import type { Interessado } from "src/@modules/servicos/pedido.http";
import { formatarNota } from "src/@modules/servicos/formatar";

defineProps<{ interessado: Interessado; contratado?: boolean }>();
</script>
