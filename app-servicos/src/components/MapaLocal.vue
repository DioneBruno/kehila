<template>
  <q-dialog v-model="aberto" :maximized="$q.screen.lt.sm" @show="montar" @hide="desmontar">
    <q-card class="column no-wrap mapa-card">
      <q-card-section class="row items-center q-pb-sm">
        <div class="text-h6 col">Local do serviço</div>
        <q-btn flat round dense icon="close" @click="cancelar" />
      </q-card-section>
      <q-card-section class="q-pt-none text-body2 text-grey-8">Toque no mapa para marcar o local. Você pode arrastar o marcador para ajustar.</q-card-section>

      <div class="col relative-position mapa-area">
        <div ref="elemento" class="absolute-full" />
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
        <div class="col text-caption text-grey-8">{{ ponto ? formatarCoordenadas(ponto) : "Nenhum local marcado" }}</div>
        <q-btn flat no-caps color="primary" label="Cancelar" @click="cancelar" />
        <q-btn unelevated no-caps color="primary" label="Confirmar local" :disable="!ponto" @click="confirmar" />
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, shallowRef } from "vue";
import { Notify, useQuasar } from "quasar";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import iconUrl from "leaflet/dist/images/marker-icon.png";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";
import { arredondar, formatarCoordenadas, localizacaoDoAparelho, type Coordenadas } from "src/@modules/servicos/localizacao";

const $q = useQuasar();

// Sem um ponto inicial, o mapa abre no Brasil inteiro.
const CENTRO_BRASIL: L.LatLngTuple = [-14.235, -51.9253];
const ZOOM_BRASIL = 4;
const ZOOM_PONTO = 17;

const icone = L.icon({ iconUrl, iconRetinaUrl, shadowUrl, iconSize: [25, 41], iconAnchor: [12, 41], shadowSize: [41, 41] });

const aberto = ref(false);
const localizando = ref(false);
const elemento = ref<HTMLElement | null>(null);
const ponto = ref<Coordenadas | null>(null);
const mapa = shallowRef<L.Map | null>(null);
const marcador = shallowRef<L.Marker | null>(null);
let resolver: ((c: Coordenadas | null) => void) | null = null;

/** Abre o mapa no ponto informado (se houver); resolve com o local confirmado ou null se a pessoa desistiu. */
function abrir(inicial: Coordenadas | null): Promise<Coordenadas | null> {
  ponto.value = inicial;
  aberto.value = true;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

function marcar(latlng: L.LatLng) {
  ponto.value = { latitude: arredondar(latlng.lat), longitude: arredondar(latlng.lng) };
  if (marcador.value) {
    marcador.value.setLatLng(latlng);
    return;
  }
  if (!mapa.value) return;
  const m = L.marker(latlng, { icon: icone, draggable: true }).addTo(mapa.value);
  m.on("dragend", () => marcar(m.getLatLng()));
  marcador.value = m;
}

function montar() {
  if (!elemento.value) return;
  const inicial = ponto.value;
  const m = L.map(elemento.value, { zoomControl: true }).setView(inicial ? [inicial.latitude, inicial.longitude] : CENTRO_BRASIL, inicial ? ZOOM_PONTO : ZOOM_BRASIL);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(m);
  m.on("click", (e: L.LeafletMouseEvent) => marcar(e.latlng));
  mapa.value = m;
  if (inicial) marcar(L.latLng(inicial.latitude, inicial.longitude));
  // O diálogo anima a abertura: recalcula o tamanho depois que ele assenta.
  setTimeout(() => m.invalidateSize(), 50);
}

function desmontar() {
  mapa.value?.remove();
  mapa.value = null;
  marcador.value = null;
  // Fechou sem confirmar (esc, toque fora): conta como desistência.
  resolver?.(null);
  resolver = null;
}

async function irParaMinhaLocalizacao() {
  localizando.value = true;
  try {
    const c = await localizacaoDoAparelho();
    const latlng = L.latLng(c.latitude, c.longitude);
    mapa.value?.setView(latlng, ZOOM_PONTO);
    marcar(latlng);
  } catch (e: any) {
    Notify.create({ type: "negative", message: e?.message || "Não foi possível obter sua localização.", position: "bottom" });
  } finally {
    localizando.value = false;
  }
}

function confirmar() {
  resolver?.(ponto.value);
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
</style>
