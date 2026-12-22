<template>
  <div class="trajeto">
    <div>
      <q-icon name="route" class="q-mr-xs" />Aproximadamente
      {{ formatarKm(trajeto.distanciaKm) }}
    </div>
    <div v-if="!compacto" class="q-mt-xs">
      <q-icon name="flag" class="q-mr-xs" />Chegada:
      {{
        trajeto.destino.cidade
          ? `${trajeto.destino.cidade} - ${trajeto.destino.uf}`
          : "fora das cidades atendidas"
      }}
    </div>
    <template v-if="chegada && !compacto">
      <a
        :href="linkMapaCoordenadas(chegada)"
        target="_blank"
        rel="noopener"
        class="block q-mt-xs text-primary"
      >
        <q-icon name="map" class="q-mr-xs" />Ver a chegada no mapa
      </a>
      <a
        v-if="partida"
        :href="linkRota(partida, chegada)"
        target="_blank"
        rel="noopener"
        class="block q-mt-xs text-primary"
      >
        <q-icon name="directions" class="q-mr-xs" />Ver a rota
      </a>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { Trajeto } from "src/@modules/servicos/pedido.http";
import {
  formatarKm,
  linkMapaCoordenadas,
  linkRota,
  type Coordenadas,
} from "src/@modules/servicos/localizacao";

const props = defineProps<{
  trajeto: Trajeto;
  /** Ponto de partida (quando quem vê tem o endereço completo), para o link da rota. */
  partida?: Coordenadas | null;
  /** Só a distância, para listas. */
  compacto?: boolean;
}>();

/** Ponto exato da chegada: só vem para o cliente dono e o prestador contratado. */
const chegada = computed<Coordenadas | null>(() => {
  const d = props.trajeto.destino;
  return typeof d.latitude === "number" && typeof d.longitude === "number"
    ? { latitude: d.latitude, longitude: d.longitude }
    : null;
});
</script>
