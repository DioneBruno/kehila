<template>
  <q-dialog v-model="aberto" :maximized="$q.screen.lt.sm" @show="montar" @hide="desmontar">
    <q-card class="column no-wrap mapa-card">
      <q-card-section class="row items-center q-pb-sm">
        <div class="text-h6 col">Local do serviço</div>
        <q-btn flat round dense icon="close" @click="cancelar" />
      </q-card-section>
      <q-card-section class="q-pt-none text-body2 text-grey-8">Arraste o mapa até o pino ficar sobre o local do serviço.</q-card-section>

      <div class="col relative-position mapa-area">
        <div ref="elemento" class="absolute-full" />
        <q-inner-loading :showing="aberto && !mapa" />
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
        <div class="col text-caption text-grey-8">{{ centro ? formatarCoordenadas(centro) : "" }}</div>
        <q-btn flat no-caps color="primary" label="Cancelar" @click="cancelar" />
        <q-btn unelevated no-caps color="primary" label="Confirmar local" :disable="!mapa" @click="confirmar" />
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
  aoRecusarChaveGoogleMaps,
  arredondar,
  carregarGoogleMaps,
  formatarCoordenadas,
  localizacaoDoAparelho,
  type Coordenadas,
} from "src/@modules/servicos/localizacao";
import { useMarcaStore } from "src/stores/marca";

const $q = useQuasar();
const marca = useMarcaStore();

// Sem um ponto inicial, o mapa abre no Brasil inteiro.
const CENTRO_BRASIL: Coordenadas = { latitude: -14.235, longitude: -51.9253 };
const ZOOM_BRASIL = 4;
const ZOOM_PONTO = 17;

/** O que o diálogo precisa do mapa, seja o do Google (com chave) ou o do OpenStreetMap (reserva). */
interface MapaMontado {
  centro(): Coordenadas;
  irPara(c: Coordenadas, zoom?: number): void;
  remover(): void;
}

const aberto = ref(false);
const localizando = ref(false);
const elemento = ref<HTMLElement | null>(null);
const inicial = ref<Coordenadas | null>(null);
/** Centro atual do mapa (onde está a ponta do pino), atualizado enquanto o mapa se move. */
const centro = ref<Coordenadas | null>(null);
const mapa = shallowRef<MapaMontado | null>(null);
let resolver: ((c: Coordenadas | null) => void) | null = null;
/** Cada abertura ganha um número: um carregamento que termina depois de fechar (ou reabrir) é descartado. */
let montagem = 0;
let pararAvisoChave: (() => void) | null = null;

/** Abre o mapa no ponto informado (se houver); resolve com o centro do mapa ao confirmar ou null se a pessoa desistiu. */
function abrir(ponto: Coordenadas | null): Promise<Coordenadas | null> {
  inicial.value = ponto;
  aberto.value = true;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

function atualizarCentro() {
  centro.value = mapa.value?.centro() ?? null;
}

/** Cada mapa ganha um div próprio dentro da área: o Google e o Leaflet mexem no estilo do contêiner, que fica intacto. */
function novoContainer(area: HTMLElement): HTMLElement {
  const div = document.createElement("div");
  div.className = "absolute-full";
  area.replaceChildren(div);
  return div;
}

function montarLeaflet(area: HTMLElement, p: Coordenadas | null): MapaMontado {
  const el = novoContainer(area);
  const inicio = p ?? CENTRO_BRASIL;
  const m = L.map(el, { zoomControl: true }).setView([inicio.latitude, inicio.longitude], p ? ZOOM_PONTO : ZOOM_BRASIL);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(m);
  m.on("move", atualizarCentro);
  // O diálogo anima a abertura: recalcula o tamanho depois que ele assenta, mantendo o centro pedido.
  setTimeout(() => {
    m.invalidateSize();
    if (p) m.setView([p.latitude, p.longitude], m.getZoom(), { animate: false });
    atualizarCentro();
  }, 50);
  return {
    centro() {
      const c = m.getCenter().wrap();
      return { latitude: arredondar(c.lat), longitude: arredondar(c.lng) };
    },
    irPara(c, zoom = ZOOM_PONTO) {
      m.setView([c.latitude, c.longitude], zoom);
    },
    remover() {
      m.remove();
      el.remove();
    },
  };
}

async function montarGoogle(area: HTMLElement, p: Coordenadas | null, chave: string): Promise<MapaMontado> {
  const { Map, ControlPosition } = await carregarGoogleMaps(chave);
  const el = novoContainer(area);
  const inicio = p ?? CENTRO_BRASIL;
  const m = new Map(el, {
    center: { lat: inicio.latitude, lng: inicio.longitude },
    zoom: p ? ZOOM_PONTO : ZOOM_BRASIL,
    // Um dedo arrasta o mapa (no celular o padrão pediria dois), já que o pino fixo depende disso.
    gestureHandling: "greedy",
    clickableIcons: false,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    // O canto de baixo à direita é do botão "minha localização".
    zoomControlOptions: { position: ControlPosition.RIGHT_TOP },
  });
  const ouvinte = m.addListener("center_changed", atualizarCentro);
  return {
    centro() {
      const c = m.getCenter();
      if (!c) return inicio;
      // getCenter pode passar de ±180 depois de dar a volta no mapa.
      const lng = ((((c.lng() + 180) % 360) + 360) % 360) - 180;
      return { latitude: arredondar(c.lat()), longitude: arredondar(lng) };
    },
    irPara(c, zoom = ZOOM_PONTO) {
      m.setCenter({ lat: c.latitude, lng: c.longitude });
      m.setZoom(zoom);
    },
    remover() {
      ouvinte.remove();
      el.remove();
    },
  };
}

function usarLeaflet(el: HTMLElement, p: Coordenadas | null) {
  mapa.value?.remover();
  mapa.value = montarLeaflet(el, p);
  atualizarCentro();
}

async function montar() {
  const el = elemento.value;
  if (!el) return;
  const minha = ++montagem;
  const p = inicial.value;
  const chave = marca.googleMapsKey;
  if (!chave) return usarLeaflet(el, p);
  try {
    const m = await montarGoogle(el, p, chave);
    if (minha !== montagem) return m.remover();
    mapa.value?.remover();
    mapa.value = m;
    atualizarCentro();
    // Chave recusada pelo Google (domínio não autorizado, API desativada): troca pelo OpenStreetMap no mesmo ponto.
    pararAvisoChave = aoRecusarChaveGoogleMaps(() => {
      if (minha !== montagem) return;
      usarLeaflet(el, centro.value ?? p);
    });
  } catch {
    if (minha === montagem) usarLeaflet(el, p);
  }
}

function desmontar() {
  montagem++;
  pararAvisoChave?.();
  pararAvisoChave = null;
  mapa.value?.remover();
  mapa.value = null;
  centro.value = null;
  // Fechou sem confirmar (esc, toque fora): conta como desistência.
  resolver?.(null);
  resolver = null;
}

async function irParaMinhaLocalizacao() {
  localizando.value = true;
  try {
    const c = await localizacaoDoAparelho();
    mapa.value?.irPara(c);
  } catch (e: any) {
    Notify.create({ type: "negative", message: e?.message || "Não foi possível obter sua localização.", position: "bottom" });
  } finally {
    localizando.value = false;
  }
}

function confirmar() {
  if (!mapa.value) return;
  resolver?.(mapa.value.centro());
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
