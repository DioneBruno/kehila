<template>
  <div class="column q-gutter-y-sm">
    <template v-if="!gravacao">
      <q-btn
        v-if="!gravando"
        color="primary"
        outline
        no-caps
        icon="mic"
        :label="rotulo"
        class="botao-grande"
        :disable="desativado || !suportado"
        @click="iniciar"
      />
      <div v-else class="row items-center q-gutter-x-md">
        <q-btn round color="negative" icon="stop" size="lg" aria-label="Parar gravação" @click="parar" />
        <div>
          <div class="text-h6">{{ formatarSegundos(decorrido) }}</div>
          <div class="text-caption text-grey-7">Gravando... toque para parar (até {{ formatarSegundos(maxSegundos) }})</div>
        </div>
      </div>
    </template>

    <template v-else>
      <player-audio :src="gravacao.previewUrl" />
      <div class="row q-gutter-x-sm">
        <q-btn color="primary" unelevated no-caps :label="rotuloUsar" class="col botao-grande" @click="usar" />
        <q-btn flat no-caps color="primary" label="Gravar de novo" @click="descartar" />
      </div>
    </template>

    <div v-if="!suportado" class="text-negative text-caption">Seu aparelho não permite gravar áudio por aqui.</div>
    <div v-if="erro" class="text-negative text-caption">{{ erro }}</div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import PlayerAudio from "components/PlayerAudio.vue";
import type { MidiaPendente } from "src/@modules/servicos/arquivo.http";
import { formatarSegundos, liberarMidia, mimeBase, novaMidia } from "src/@modules/servicos/midia";

const props = withDefaults(
  defineProps<{
    /** Limite de duração, vindo de `layout.limites.audioMaxSeg`. */
    maxSegundos: number;
    rotulo?: string;
    rotuloUsar?: string;
    desativado?: boolean;
  }>(),
  { rotulo: "Gravar áudio", rotuloUsar: "Usar este áudio", desativado: false },
);
const emit = defineEmits<{ pronto: [midia: MidiaPendente] }>();

const MIMES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
const suportado = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

const gravando = ref(false);
const decorrido = ref(0);
const erro = ref("");
const gravacao = ref<MidiaPendente | null>(null);

let recorder: MediaRecorder | null = null;
let stream: MediaStream | null = null;
let pedacos: Blob[] = [];
let relogio: ReturnType<typeof setInterval> | null = null;
let inicio = 0;

function liberarMicrofone() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  if (relogio) clearInterval(relogio);
  relogio = null;
}

async function iniciar() {
  erro.value = "";
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    erro.value = "Permita o microfone para gravar áudio";
    return;
  }
  const mimeGravacao = MIMES.find((m) => MediaRecorder.isTypeSupported(m));
  recorder = mimeGravacao ? new MediaRecorder(stream, { mimeType: mimeGravacao }) : new MediaRecorder(stream);
  pedacos = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) pedacos.push(e.data);
  };
  recorder.onstop = finalizar;
  recorder.start();
  inicio = Date.now();
  decorrido.value = 0;
  gravando.value = true;
  relogio = setInterval(() => {
    decorrido.value = (Date.now() - inicio) / 1000;
    if (decorrido.value >= props.maxSegundos) parar();
  }, 250);
}

function parar() {
  if (recorder && recorder.state !== "inactive") recorder.stop();
}

function finalizar() {
  const segundos = Math.min((Date.now() - inicio) / 1000, props.maxSegundos);
  const mime = mimeBase(recorder?.mimeType || pedacos[0]?.type || "audio/webm");
  liberarMicrofone();
  gravando.value = false;
  recorder = null;
  if (!pedacos.length) {
    erro.value = "Não foi possível gravar. Tente de novo.";
    return;
  }
  const blob = new Blob(pedacos, { type: mime });
  // Descartada ao regravar ou usada; a duração vem do relógio, pois o webm gravado não traz duração.
  gravacao.value = novaMidia({ midia: "audio", blob, mime, duracao: Math.max(1, Math.ceil(segundos)) });
}

function usar() {
  if (!gravacao.value) return;
  emit("pronto", gravacao.value);
  gravacao.value = null; // quem recebeu passa a cuidar do arquivo e do endereço de prévia
}

function descartar() {
  if (gravacao.value) liberarMidia(gravacao.value);
  gravacao.value = null;
}

onBeforeUnmount(() => {
  if (recorder && recorder.state !== "inactive") {
    recorder.onstop = null;
    recorder.stop();
  }
  liberarMicrofone();
  descartar();
});
</script>
