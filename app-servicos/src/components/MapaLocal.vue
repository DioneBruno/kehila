<template>
  <q-dialog
    full-height
    v-model="aberto"
    :maximized="$q.screen.lt.sm"
    @show="montar"
    @hide="desmontar"
  >
    <q-card class="column no-wrap mapa-card">
      <q-card-section class="row items-center q-pb-sm">
        <div class="text-h6 col">{{ titulo }}</div>
        <q-btn flat round dense icon="close" @click="cancelar" />
      </q-card-section>
      <q-card-section class="q-pt-none text-body2 text-grey-8"
        >Arraste o mapa até o pino ficar sobre o
        {{ titulo.toLowerCase() }}.</q-card-section
      >

      <div class="col relative-position mapa-area">
        <div ref="elemento" class="absolute-full" />
        <!-- Pino fixo: a ponta fica exatamente no centro do mapa; o mapa se move por baixo dele. -->
        <img :src="iconRetinaUrl" alt="" class="mapa-pino" />
        <q-btn
          round
          color="white"
          text-color="primary"
          icon="my_location"
          class="absolute-bottom-right q-ma-md mapa-botao"
          :loading="localizando"
          @click="irParaMinhaLocalizacao"
        >
          <q-tooltip>Usar minha localização</q-tooltip>
        </q-btn>
      </div>

      <q-card-section class="row items-center q-gutter-sm">
        <div class="col text-caption text-grey-8">
          {{ centro ? formatarCoordenadas(centro) : "" }}
        </div>
        <q-btn
          flat
          no-caps
          color="primary"
          label="Cancelar"
          @click="cancelar"
        />
        <q-btn
          unelevated
          no-caps
          color="primary"
          label="Confirmar local"
          :disable="!mapa"
          @click="confirmar"
        />
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, shallowRef } from "vue";
import { Notify, useQuasar } from "quasar";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import {
  arredondar,
  formatarCoordenadas,
  localizacaoDoAparelho,
  type Coordenadas,
} from "src/@modules/servicos/localizacao";

const $q = useQuasar();

// Sem um ponto inicial, o mapa abre no Brasil inteiro.
const CENTRO_BRASIL: L.LatLngTuple = [-14.235, -51.9253];
const ZOOM_BRASIL = 4;
const ZOOM_PONTO = 17;

const aberto = ref(false);
const titulo = ref("Local do serviço");
const localizando = ref(false);
const elemento = ref<HTMLElement | null>(null);
const inicial = ref<Coordenadas | null>(null);
/** Centro atual do mapa (onde está a ponta do pino), atualizado enquanto o mapa se move. */
const centro = ref<Coordenadas | null>(null);
const mapa = shallowRef<L.Map | null>(null);
/** Bolinha azul de "você está aqui", separada do pino (que marca o local escolhido). */
let voceEstaAqui: L.CircleMarker | null = null;
let resolver: ((c: Coordenadas | null) => void) | null = null;

/** Abre o mapa no ponto informado ou, sem ele, na localização atual do aparelho; resolve com o centro do mapa ao confirmar ou null se a pessoa desistiu. */
function abrir(
  ponto: Coordenadas | null,
  rotulo = "Local do serviço",
): Promise<Coordenadas | null> {
  inicial.value = ponto;
  titulo.value = rotulo;
  aberto.value = true;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

function centroDoMapa(m: L.Map): Coordenadas {
  const c = m.getCenter().wrap();
  return { latitude: arredondar(c.lat), longitude: arredondar(c.lng) };
}

function montar() {
  if (!elemento.value) return;
  const p = inicial.value;
  const m = L.map(elemento.value, { zoomControl: true }).setView(
    p ? [p.latitude, p.longitude] : CENTRO_BRASIL,
    p ? ZOOM_PONTO : ZOOM_BRASIL,
  );
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(m);
  m.on("move", () => (centro.value = centroDoMapa(m)));
  mapa.value = m;
  // O diálogo anima a abertura: recalcula o tamanho depois que ele assenta, mantendo o centro pedido.
  setTimeout(() => {
    m.invalidateSize();
    if (p)
      m.setView([p.latitude, p.longitude], m.getZoom(), { animate: false });
    centro.value = centroDoMapa(m);
  }, 50);
  // Sem ponto marcado, já abre onde a pessoa está (sem precisar tocar no botão).
  if (!p) void irParaMinhaLocalizacao();
}

function marcarVoceEstaAqui(m: L.Map, c: Coordenadas) {
  voceEstaAqui?.remove();
  voceEstaAqui = L.circleMarker([c.latitude, c.longitude], {
    radius: 8,
    color: "#ffffff",
    weight: 3,
    fillColor: "#1976d2",
    fillOpacity: 1,
  })
    .bindTooltip("Você está aqui")
    .addTo(m);
}

function desmontar() {
  mapa.value?.remove();
  mapa.value = null;
  voceEstaAqui = null;
  centro.value = null;
  // Fechou sem confirmar (esc, toque fora): conta como desistência.
  resolver?.(null);
  resolver = null;
}

async function irParaMinhaLocalizacao() {
  localizando.value = true;
  try {
    const m = mapa.value;
    const c = await localizacaoDoAparelho();
    // O mapa pode ter sido fechado enquanto o aparelho respondia.
    if (!m || m !== mapa.value) return;
    m.setView([c.latitude, c.longitude], ZOOM_PONTO);
    marcarVoceEstaAqui(m, c);
  } catch (e: any) {
    Notify.create({
      type: "negative",
      message: e?.message || "Não foi possível obter sua localização.",
      position: "bottom",
    });
  } finally {
    localizando.value = false;
  }
}

function confirmar() {
  if (!mapa.value) return;
  resolver?.(centroDoMapa(mapa.value));
  resolver = null;
  aberto.value = false;
}

function cancelar() {
  resolver?.(null);
  resolver = null;
  aberto.value = false;
}

defineExpose({ abrir });
</script>

<style scoped>
.mapa-card {
  width: 720px;
  max-width: 100vw;
  height: 80vh;
}
.mapa-area {
  min-height: 260px;
}
.mapa-botao {
  z-index: 1000;
}
/* 25x41 com a ponta no meio da base: a base fica no centro do mapa. */
.mapa-pino {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 25px;
  height: 41px;
  margin-left: -12.5px;
  margin-top: -41px;
  z-index: 1000;
  pointer-events: none;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35));
}
</style>
