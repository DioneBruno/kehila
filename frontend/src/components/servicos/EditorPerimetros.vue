<template>
  <div class="column no-wrap editor-perimetros">
    <div class="row items-center q-gutter-sm q-mb-sm">
      <template v-if="!desenho">
        <q-btn unelevated no-caps color="primary" icon="draw" label="Novo perímetro" @click="iniciarDesenho" />
        <q-btn
          v-if="selecionado !== null"
          flat
          no-caps
          color="negative"
          icon="delete"
          :label="`Excluir perímetro ${selecionado + 1}`"
          @click="excluirSelecionado"
        />
        <div class="text-caption text-grey-7">Clique num perímetro para selecioná-lo.</div>
      </template>
      <template v-else>
        <q-btn unelevated no-caps color="positive" icon="check" label="Concluir perímetro" :disable="desenho.length < 3" @click="concluirDesenho" />
        <q-btn flat no-caps color="primary" icon="undo" label="Desfazer ponto" :disable="!desenho.length" @click="desfazerPonto" />
        <q-btn flat no-caps color="grey-8" icon="close" label="Cancelar" @click="cancelarDesenho" />
        <div class="text-caption text-grey-8">Clique no mapa para marcar os pontos do contorno ({{ desenho.length }} marcados; mínimo 3).</div>
      </template>
    </div>

    <div class="col relative-position mapa-borda">
      <div ref="elemento" class="absolute-full" />
    </div>

    <div class="row q-gutter-xs q-mt-sm">
      <q-chip
        v-for="(p, i) in modelValue"
        :key="i"
        clickable
        :outline="selecionado !== i"
        color="primary"
        :text-color="selecionado === i ? 'white' : 'primary'"
        icon="pentagon"
        :label="`Perímetro ${i + 1} · ${p.length} pontos`"
        @click="selecionar(i, true)"
      />
      <div v-if="!modelValue.length" class="text-caption text-grey-7">Nenhum perímetro desenhado.</div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from "vue";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Poligono, Ponto } from "src/@modules/servicos/cidade.http";

const CENTRO_BRASIL: L.LatLngTuple = [-14.235, -51.9253];
const ZOOM_BRASIL = 4;
const COR = "#1976d2";
const COR_SELECIONADO = "#e65100";

const seis = (n: number) => Math.round(n * 1e6) / 1e6;
const latLng = (p: Ponto): L.LatLngTuple => [p.latitude, p.longitude];

export default defineComponent({
  name: "EditorPerimetros",
  props: {
    modelValue: { type: Array as PropType<Poligono[]>, required: true },
    /** "Cidade, UF": sem perímetros, o mapa tenta centralizar nela (OpenStreetMap). */
    cidade: { type: String, default: "" },
  },
  emits: ["update:modelValue"],
  setup(props, { emit }) {
    const elemento = ref<HTMLElement | null>(null);
    const mapa = shallowRef<L.Map | null>(null);
    const camadaPoligonos = shallowRef<L.LayerGroup | null>(null);
    const camadaDesenho = shallowRef<L.LayerGroup | null>(null);
    const desenho = ref<Ponto[] | null>(null);
    const selecionado = ref<number | null>(null);
    let observador: ResizeObserver | null = null;

    function desenharPoligonos() {
      const camada = camadaPoligonos.value;
      if (!camada) return;
      camada.clearLayers();
      props.modelValue.forEach((poligono, i) => {
        const cor = selecionado.value === i ? COR_SELECIONADO : COR;
        const forma = L.polygon(poligono.map(latLng), { color: cor, weight: 2, fillOpacity: 0.2 });
        forma.bindTooltip(`Perímetro ${i + 1}`);
        // Durante o desenho, o clique no polígono deve marcar ponto (não selecionar).
        forma.on("click", (e: L.LeafletMouseEvent) => {
          if (desenho.value) return;
          L.DomEvent.stopPropagation(e);
          selecionar(i, false);
        });
        camada.addLayer(forma);
      });
    }

    function desenharRascunho() {
      const camada = camadaDesenho.value;
      if (!camada) return;
      camada.clearLayers();
      const pontos = desenho.value;
      if (!pontos?.length) return;
      if (pontos.length >= 3) camada.addLayer(L.polygon(pontos.map(latLng), { color: COR_SELECIONADO, weight: 2, dashArray: "6 4", fillOpacity: 0.1 }));
      else camada.addLayer(L.polyline(pontos.map(latLng), { color: COR_SELECIONADO, weight: 2, dashArray: "6 4" }));
      pontos.forEach((p) => camada.addLayer(L.circleMarker(latLng(p), { radius: 5, color: COR_SELECIONADO, fillColor: "#fff", fillOpacity: 1, weight: 2 })));
    }

    function enquadrar() {
      const m = mapa.value;
      if (!m) return;
      const pontos = props.modelValue.flat();
      if (pontos.length) m.fitBounds(L.latLngBounds(pontos.map(latLng)), { padding: [24, 24] });
    }

    async function centralizarNaCidade() {
      const m = mapa.value;
      if (!m || props.modelValue.length || !props.cidade) return;
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(props.cidade)}`;
        const [achado] = (await (await fetch(url, { headers: { Accept: "application/json" } })).json()) as { lat: string; lon: string }[];
        if (achado && !props.modelValue.length) m.setView([Number(achado.lat), Number(achado.lon)], 12);
      } catch {
        // Só ajuda a posicionar: sem resposta, a pessoa navega até a cidade.
      }
    }

    function selecionar(i: number, enquadrarNele: boolean) {
      selecionado.value = selecionado.value === i ? null : i;
      desenharPoligonos();
      const poligono = props.modelValue[i];
      if (enquadrarNele && selecionado.value !== null && poligono) mapa.value?.fitBounds(L.latLngBounds(poligono.map(latLng)), { padding: [24, 24] });
    }

    function iniciarDesenho() {
      selecionado.value = null;
      desenho.value = [];
      desenharPoligonos();
      desenharRascunho();
    }

    function desfazerPonto() {
      desenho.value?.pop();
      desenharRascunho();
    }

    function cancelarDesenho() {
      desenho.value = null;
      desenharRascunho();
    }

    function concluirDesenho() {
      if (!desenho.value || desenho.value.length < 3) return;
      emit("update:modelValue", [...props.modelValue, desenho.value]);
      desenho.value = null;
      desenharRascunho();
    }

    function excluirSelecionado() {
      if (selecionado.value === null) return;
      const i = selecionado.value;
      selecionado.value = null;
      emit(
        "update:modelValue",
        props.modelValue.filter((_, k) => k !== i),
      );
    }

    onMounted(() => {
      if (!elemento.value) return;
      const m = L.map(elemento.value).setView(CENTRO_BRASIL, ZOOM_BRASIL);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(m);
      camadaPoligonos.value = L.layerGroup().addTo(m);
      camadaDesenho.value = L.layerGroup().addTo(m);
      m.on("click", (e: L.LeafletMouseEvent) => {
        if (!desenho.value) return;
        const c = e.latlng.wrap();
        desenho.value.push({ latitude: seis(c.lat), longitude: seis(c.lng) });
        desenharRascunho();
      });
      mapa.value = m;
      // Dentro de diálogo o tamanho muda depois de montar: o Leaflet precisa recalcular.
      observador = new ResizeObserver(() => m.invalidateSize());
      observador.observe(elemento.value);
      desenharPoligonos();
      enquadrar();
      void centralizarNaCidade();
    });

    onBeforeUnmount(() => {
      observador?.disconnect();
      mapa.value?.remove();
    });

    watch(
      () => props.modelValue,
      () => {
        if (selecionado.value !== null && selecionado.value >= props.modelValue.length) selecionado.value = null;
        desenharPoligonos();
      },
      { deep: true },
    );
    watch(
      () => props.cidade,
      () => void centralizarNaCidade(),
    );

    return { elemento, desenho, selecionado, iniciarDesenho, desfazerPonto, cancelarDesenho, concluirDesenho, excluirSelecionado, selecionar };
  },
});
</script>

<style scoped>
.editor-perimetros {
  height: 100%;
}
.mapa-borda {
  min-height: 320px;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 4px;
  overflow: hidden;
}
</style>
