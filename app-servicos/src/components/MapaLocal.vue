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

      <q-card-section class="q-pt-none">
        <q-btn
          outline
          no-caps
          color="primary"
          icon="home"
          label="Informar endereço"
          class="full-width"
          :disable="!mapa"
          @click="informarEndereco"
        />
        <div v-if="endereco" class="text-body2 q-mt-sm">
          <q-icon name="place" class="q-mr-xs" />{{ textoEndereco(endereco) }}
        </div>
      </q-card-section>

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
          @click="irParaMinhaLocalizacao()"
        >
          <q-tooltip>Usar minha localização</q-tooltip>
        </q-btn>
      </div>

      <q-card-section class="row items-center q-gutter-sm">
        <q-space />
        <!-- <div class="col text-caption text-grey-8">{{ centro ? formatarCoordenadas(centro) : "" }}</div> -->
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
      <endereco-trajeto ref="dialogoEndereco" />
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, shallowRef } from "vue";
import { Notify, useQuasar } from "quasar";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import EnderecoTrajeto from "components/EnderecoTrajeto.vue";
import {
  textoEndereco,
  type EnderecoDigitado,
  type LocalEscolhido,
} from "src/@modules/servicos/geocodificar";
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
  /** Bolinha azul de "você está aqui", separada do pino (que marca o local escolhido). */
  marcarVoceEstaAqui(c: Coordenadas): void;
  remover(): void;
}

const aberto = ref(false);
const titulo = ref("Local do serviço");
const localizando = ref(false);
const elemento = ref<HTMLElement | null>(null);
const inicial = ref<Coordenadas | null>(null);
/** Centro atual do mapa (onde está a ponta do pino), atualizado enquanto o mapa se move. */
const centro = ref<Coordenadas | null>(null);
const mapa = shallowRef<MapaMontado | null>(null);
let resolver: ((l: LocalEscolhido | null) => void) | null = null;
const dialogoEndereco = ref<InstanceType<typeof EnderecoTrajeto> | null>(null);
/** Endereço digitado do ponto que está no mapa. */
const endereco = ref<EnderecoDigitado | null>(null);
/** Com o que o formulário de endereço começa quando ainda não há um digitado aqui. */
let enderecoInicial: Partial<EnderecoDigitado> | null = null;
/** Cada ida a um lugar ganha um número: a localização que chega depois de outra ida é descartada. */
let deslocamento = 0;
/** Cada abertura ganha um número: um carregamento que termina depois de fechar (ou reabrir) é descartado. */
let montagem = 0;
let pararAvisoChave: (() => void) | null = null;

/** Abre o mapa no ponto informado ou, sem ele, na localização atual do aparelho; resolve com o local ao confirmar ou null se a pessoa desistiu. */
function abrir(
  ponto: Coordenadas | null,
  rotulo = "Local do serviço",
  opcoes: {
    /** Endereço que já levou ao ponto informado. */
    endereco?: EnderecoDigitado | null;
    /** Sugestão para o formulário de endereço. */
    inicial?: Partial<EnderecoDigitado> | null;
  } = {},
): Promise<LocalEscolhido | null> {
  endereco.value = opcoes.endereco ?? null;
  enderecoInicial = opcoes.inicial ?? null;
  inicial.value = ponto;
  titulo.value = rotulo;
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
  const m = L.map(el, { zoomControl: true }).setView(
    [inicio.latitude, inicio.longitude],
    p ? ZOOM_PONTO : ZOOM_BRASIL,
  );
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(m);
  m.on("move", atualizarCentro);
  // O diálogo anima a abertura: recalcula o tamanho depois que ele assenta, mantendo o centro pedido.
  setTimeout(() => {
    m.invalidateSize();
    if (p)
      m.setView([p.latitude, p.longitude], m.getZoom(), { animate: false });
    atualizarCentro();
  }, 50);
  let voceEstaAqui: L.CircleMarker | null = null;
  return {
    centro() {
      const c = m.getCenter().wrap();
      return { latitude: arredondar(c.lat), longitude: arredondar(c.lng) };
    },
    irPara(c, zoom = ZOOM_PONTO) {
      m.setView([c.latitude, c.longitude], zoom);
    },
    marcarVoceEstaAqui(c) {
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
    },
    remover() {
      m.remove();
      el.remove();
    },
  };
}

async function montarGoogle(
  area: HTMLElement,
  p: Coordenadas | null,
  chave: string,
): Promise<MapaMontado> {
  const { Map, Marker, ControlPosition, SymbolPath } =
    await carregarGoogleMaps(chave);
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
  let voceEstaAqui: InstanceType<typeof Marker> | null = null;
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
    marcarVoceEstaAqui(c) {
      voceEstaAqui?.setMap(null);
      voceEstaAqui = new Marker({
        map: m,
        position: { lat: c.latitude, lng: c.longitude },
        title: "Você está aqui",
        clickable: false,
        icon: {
          path: SymbolPath.CIRCLE,
          scale: 8,
          fillColor: "#1976d2",
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 3,
        },
      });
    },
    remover() {
      ouvinte.remove();
      voceEstaAqui?.setMap(null);
      el.remove();
    },
  };
}

function usarLeaflet(el: HTMLElement, p: Coordenadas | null) {
  mapa.value?.remover();
  mapa.value = montarLeaflet(el, p);
  atualizarCentro();
}

/**
 * Sem ponto marcado, já abre onde a pessoa está (sem precisar tocar no botão).
 * Se não der (permissão negada, página sem HTTPS), fica no Brasil em silêncio: o erro só aparece ao tocar no botão.
 */
function irParaAparelhoSeSemPonto(p: Coordenadas | null) {
  if (!p) void irParaMinhaLocalizacao(false);
}

async function montar() {
  const el = elemento.value;
  if (!el) return;
  const minha = ++montagem;
  const p = inicial.value;
  const chave = marca.googleMapsKey;
  if (!chave) {
    usarLeaflet(el, p);
    return irParaAparelhoSeSemPonto(p);
  }
  try {
    const m = await montarGoogle(el, p, chave);
    if (minha !== montagem) return m.remover();
    mapa.value?.remover();
    mapa.value = m;
    atualizarCentro();
    irParaAparelhoSeSemPonto(p);
    // Chave recusada pelo Google (domínio não autorizado, API desativada): troca pelo OpenStreetMap no mesmo ponto.
    pararAvisoChave = aoRecusarChaveGoogleMaps(() => {
      if (minha !== montagem) return;
      usarLeaflet(el, centro.value ?? p);
    });
  } catch {
    if (minha !== montagem) return;
    usarLeaflet(el, p);
    irParaAparelhoSeSemPonto(p);
  }
}

function desmontar() {
  montagem++;
  deslocamento++;
  pararAvisoChave?.();
  pararAvisoChave = null;
  mapa.value?.remover();
  mapa.value = null;
  centro.value = null;
  // Fechou sem confirmar (esc, toque fora): conta como desistência.
  resolver?.(null);
  resolver = null;
}

/** Pede o endereço e leva o mapa até ele; a pessoa ainda ajusta e confirma. */
async function informarEndereco() {
  const minha = montagem;
  const achado = await dialogoEndereco.value?.abrir(
    titulo.value,
    endereco.value ?? enderecoInicial,
  );
  if (!achado || minha !== montagem || !mapa.value) return;
  deslocamento++;
  mapa.value.irPara(achado.ponto);
  atualizarCentro();
  endereco.value = achado.endereco;
}

async function irParaMinhaLocalizacao(avisarErro = true) {
  const minha = ++deslocamento;
  localizando.value = true;
  try {
    const m = mapa.value;
    const c = await localizacaoDoAparelho();
    // O mapa pode ter sido fechado (ou trocado pelo OpenStreetMap) enquanto o aparelho respondia.
    if (!m || m !== mapa.value) return;
    // Informou um endereço enquanto isso: ele é que vale.
    if (minha !== deslocamento) return;
    // O ponto passa a ser onde a pessoa está, não mais o endereço digitado.
    endereco.value = null;
    m.irPara(c);
    m.marcarVoceEstaAqui(c);
  } catch (e: any) {
    if (!avisarErro) return;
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
  resolver?.({ ponto: mapa.value.centro(), endereco: endereco.value });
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
