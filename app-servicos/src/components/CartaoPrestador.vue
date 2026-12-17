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

    <q-card-section v-if="interessado.descricao" class="q-pt-none" style="white-space: pre-wrap">{{ interessado.descricao }}</q-card-section>

    <q-card-section v-if="interessado.portfolioUuids.length" class="q-pt-none">
      <div class="text-caption text-grey-7 q-mb-xs">Trabalhos anteriores</div>
      <div class="row q-col-gutter-xs">
        <div v-for="foto in interessado.portfolioUuids" :key="foto" class="col-4">
          <midia-arquivo :arquivo-uuid="foto" midia="foto" />
        </div>
      </div>
    </q-card-section>

    <q-card-section v-if="interessado.comentarios.length" class="q-pt-none">
      <div class="text-caption text-grey-7 q-mb-xs">O que os clientes disseram</div>
      <div v-for="(c, i) in interessado.comentarios" :key="i" class="q-mb-sm">
        <div class="row items-center text-caption text-grey-8">
          <q-icon name="star" color="amber-8" size="14px" class="q-mr-xs" />{{ c.nota }} · {{ formatarData(c.criadaEm) }}
        </div>
        <div style="white-space: pre-wrap; word-break: break-word">{{ c.comentario }}</div>
      </div>
    </q-card-section>

    <q-card-actions v-if="$slots.default" class="q-px-md q-pb-md">
      <slot />
    </q-card-actions>
  </q-card>
</template>

<script setup lang="ts">
import MidiaArquivo from "components/MidiaArquivo.vue";
import type { Interessado } from "src/@modules/servicos/pedido.http";
import { formatarData, formatarNota } from "src/@modules/servicos/formatar";

defineProps<{ interessado: Interessado; contratado?: boolean }>();
</script>
