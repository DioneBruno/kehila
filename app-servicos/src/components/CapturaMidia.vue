<template>
  <div class="column q-gutter-y-sm">
    <div v-if="!semBotoes" class="row q-col-gutter-sm">
      <div v-if="permitirFoto" class="col-12 col-sm">
        <q-btn outline color="primary" no-caps icon="photo_camera" label="Tirar foto" class="full-width botao-grande" :disable="desativadoFoto || ocupado" @click="cameraFoto?.click()" />
      </div>
      <div v-if="permitirFoto" class="col-12 col-sm">
        <q-btn outline color="primary" no-caps icon="photo_library" label="Foto da galeria" class="full-width botao-grande" :disable="desativadoFoto || ocupado" @click="galeriaFoto?.click()" />
      </div>
      <div v-if="permitirVideo" class="col-12 col-sm">
        <q-btn outline color="primary" no-caps icon="videocam" label="Vídeo" class="full-width botao-grande" :disable="desativadoVideo || ocupado" @click="entradaVideo?.click()" />
      </div>
    </div>

    <input ref="cameraFoto" type="file" accept="image/*" capture="environment" hidden @change="aoEscolher($event, 'foto')" />
    <input ref="galeriaFoto" type="file" accept="image/*" hidden @change="aoEscolher($event, 'foto')" />
    <input ref="entradaVideo" type="file" accept="video/*" hidden @change="aoEscolher($event, 'video')" />

    <q-linear-progress v-if="ocupado" indeterminate color="primary" />
    <div v-if="erro" class="text-negative text-caption">{{ erro }}</div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { Limites } from "src/@modules/http/servicos.http";
import type { MidiaPendente } from "src/@modules/servicos/arquivo.http";
import { duracaoDoVideo, mimeBase, novaMidia, redimensionarFoto } from "src/@modules/servicos/midia";

const props = withDefaults(
  defineProps<{
    /** Limites do backend (`layout.limites`); sem eles, nada é aceito. */
    limites: Limites | null;
    permitirFoto?: boolean;
    permitirVideo?: boolean;
    desativadoFoto?: boolean;
    desativadoVideo?: boolean;
    /** Sem os botões próprios: quem usa abre o seletor por `abrirCameraFoto()` e só aproveita o tratamento e as mensagens de erro. */
    semBotoes?: boolean;
  }>(),
  { permitirFoto: true, permitirVideo: true, desativadoFoto: false, desativadoVideo: false, semBotoes: false },
);
const emit = defineEmits<{ pronto: [midia: MidiaPendente] }>();

const MIMES_VIDEO = ["video/mp4", "video/webm", "video/quicktime"];

const cameraFoto = ref<HTMLInputElement | null>(null);
const galeriaFoto = ref<HTMLInputElement | null>(null);
const entradaVideo = ref<HTMLInputElement | null>(null);
const ocupado = ref(false);
const erro = ref("");

defineExpose({ abrirCameraFoto: () => cameraFoto.value?.click() });

async function aoEscolher(evento: Event, tipo: "foto" | "video") {
  const entrada = evento.target as HTMLInputElement;
  const arquivo = entrada.files?.[0];
  entrada.value = ""; // permite escolher o mesmo arquivo de novo
  if (!arquivo) return;
  erro.value = "";
  if (!props.limites) {
    erro.value = "Não foi possível carregar as regras de envio. Tente de novo em instantes.";
    return;
  }
  ocupado.value = true;
  try {
    emit("pronto", tipo === "foto" ? await prepararFoto(arquivo, props.limites) : await prepararVideo(arquivo, props.limites));
  } catch (e: any) {
    erro.value = e?.message || "Não foi possível usar este arquivo.";
  } finally {
    ocupado.value = false;
  }
}

async function prepararFoto(arquivo: File, limites: Limites): Promise<MidiaPendente> {
  const blob = await redimensionarFoto(arquivo);
  if (blob.size > limites.fotoMaxMb * 1024 * 1024) throw new Error(`A foto pode ter no máximo ${limites.fotoMaxMb} MB.`);
  return novaMidia({ midia: "foto", blob, mime: "image/jpeg", duracao: null });
}

async function prepararVideo(arquivo: File, limites: Limites): Promise<MidiaPendente> {
  const duracao = await duracaoDoVideo(arquivo);
  if (duracao > limites.videoMaxSeg) throw new Error(`O vídeo pode ter no máximo ${limites.videoMaxSeg} segundos.`);
  if (arquivo.size > limites.videoMaxMb * 1024 * 1024) throw new Error(`O vídeo pode ter no máximo ${limites.videoMaxMb} MB.`);
  const mime = mimeBase(arquivo.type);
  // Mesma lista e mesma mensagem do backend (arquivos.service).
  if (!MIMES_VIDEO.includes(mime)) throw new Error("Formato não aceito");
  return novaMidia({ midia: "video", blob: arquivo, mime, duracao: Math.ceil(duracao) });
}
</script>
