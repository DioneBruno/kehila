<template>
  <q-page class="pagina conversa column no-wrap">
    <div class="topo bg-white">
      <div class="barra row items-center no-wrap">
        <q-btn
          flat
          round
          icon="arrow_back"
          aria-label="Voltar"
          :to="{ name: 'conversas' }"
        />
        <div class="col q-ml-sm" style="min-width: 0">
          <div class="text-subtitle1 text-weight-medium ellipsis">
            {{ resumo?.outro.nome ?? "Conversa" }}
          </div>
          <div v-if="resumo" class="text-caption text-grey-7 ellipsis">
            {{ resumo.pedido.titulo }}
          </div>
        </div>
        <q-btn
          v-if="resumo && rotaPedido"
          flat
          no-caps
          dense
          color="primary"
          label="Ver pedido"
          :to="rotaPedido"
        />
      </div>
      <div v-if="podeContratar" class="q-px-md q-pb-sm">
        <q-btn
          unelevated
          no-caps
          color="positive"
          icon="handshake"
          label="Contratar este prestador"
          class="full-width"
          :loading="contratando"
          @click="contratar"
        />
      </div>
    </div>

    <div class="col q-py-md column q-gutter-y-sm">
      <div v-if="carregando" class="text-center q-pa-lg">
        <q-spinner color="primary" size="32px" />
      </div>
      <template v-else>
        <div v-if="temMais" class="text-center">
          <q-btn
            flat
            no-caps
            color="primary"
            label="Carregar anteriores"
            :loading="carregandoAnteriores"
            @click="carregarAnteriores"
          />
        </div>
        <div v-if="!mensagens.length" class="text-center text-grey-7 q-pa-md">
          Nenhuma mensagem ainda.
        </div>

        <template v-for="m in mensagens" :key="m.uuid">
          <div
            v-if="m.sistema"
            class="text-center text-caption text-grey-7 q-px-md"
          >
            {{ m.texto }}
          </div>
          <div
            v-else
            class="row"
            :class="m.minha ? 'justify-end' : 'justify-start'"
          >
            <div class="balao" :class="m.minha ? 'balao-minha' : 'balao-outro'">
              <player-audio
                v-if="m.arquivo?.midia === 'audio'"
                :arquivo-uuid="m.arquivo.uuid"
                class="q-mb-xs"
                style="min-width: 220px"
              />
              <midia-arquivo
                v-else-if="m.arquivo"
                :arquivo-uuid="m.arquivo.uuid"
                :midia="m.arquivo.midia === 'video' ? 'video' : 'foto'"
                class="q-mb-xs"
              />
              <div
                v-if="m.texto"
                style="white-space: pre-wrap; word-break: break-word"
              >
                {{ m.texto }}
              </div>
              <div class="text-caption text-grey-7 text-right">
                {{ formatarDataHora(m.criadoEm) }}
              </div>
            </div>
          </div>
        </template>
      </template>
    </div>

    <div class="rodape bg-white q-pa-sm q-pb-md">
      <div v-if="somenteLeitura" class="text-center text-grey-8 q-pa-sm">
        <q-icon name="lock" class="q-mr-xs" />{{ motivoSomenteLeitura }}
      </div>
      <template v-else>
        <gravador-audio
          v-if="gravando && limites"
          class="q-mb-sm"
          :max-segundos="limites.audioMaxSeg"
          rotulo="Gravar áudio"
          rotulo-usar="Enviar áudio"
          @pronto="enviarMidia"
        />
        <q-linear-progress
          v-if="enviandoArquivo"
          indeterminate
          color="primary"
          class="q-mb-sm"
        />
        <div class="row items-end no-wrap q-gutter-x-xs">
          <q-btn
            flat
            round
            icon="mic"
            color="primary"
            aria-label="Gravar áudio"
            :disable="!limites || enviandoArquivo"
            @click="gravando = !gravando"
          />
          <q-btn
            flat
            round
            icon="photo_camera"
            color="primary"
            aria-label="Enviar foto"
            :disable="!limites || enviandoArquivo"
            @click="abrirFoto"
          />
          <q-input
            v-model="texto"
            dense
            outlined
            autogrow
            class="col"
            placeholder="Escreva uma mensagem"
            maxlength="2000"
            @keydown.enter.exact.prevent="enviarTexto"
          />
          <q-btn
            round
            color="primary"
            icon="send"
            aria-label="Enviar"
            :disable="!texto.trim()"
            :loading="enviandoTexto"
            @click="enviarTexto"
          />
        </div>
        <captura-midia
          ref="captura"
          sem-botoes
          :limites="limites"
          :permitir-video="false"
          @pronto="enviarMidia"
        />
        <div v-if="erroMidia" class="text-negative text-caption q-mt-xs">
          {{ erroMidia }}
        </div>
      </template>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { Notify } from "quasar";
import CapturaMidia from "components/CapturaMidia.vue";
import GravadorAudio from "components/GravadorAudio.vue";
import MidiaArquivo from "components/MidiaArquivo.vue";
import PlayerAudio from "components/PlayerAudio.vue";
import { enviarArquivo } from "src/@modules/servicos/arquivo.http";
import type { MidiaPendente } from "src/@modules/servicos/arquivo.http";
import { conversaHttp } from "src/@modules/servicos/conversa.http";
import type {
  ConversaResumo,
  Mensagem,
} from "src/@modules/servicos/conversa.http";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import { confirmar } from "src/@modules/servicos/confirmar";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { formatarDataHora } from "src/@modules/servicos/formatar";
import { liberarMidia } from "src/@modules/servicos/midia";
import { socketConectado } from "src/boot/socket";
import { useMarcaStore } from "src/stores/marca";
import { useSessaoStore } from "src/stores/sessao";

const props = defineProps<{ uuid: string }>();

const marca = useMarcaStore();
const limites = computed(() => marca.limites);

const resumo = ref<ConversaResumo | null>(null);
const sessao = useSessaoStore();

/** Cliente vê o pedido dele; prestador vê o pedido aberto ou, depois de contratado, seus trabalhos. */
const rotaPedido = computed(() => {
  if (!resumo.value) return null;
  if (sessao.modo === "cliente")
    return { name: "pedido", params: { uuid: resumo.value.pedido.uuid } };
  return resumo.value.pedido.status === "aberto"
    ? { name: "prestador-pedido", params: { uuid: resumo.value.pedido.uuid } }
    : { name: "trabalhos" };
});

/** `prestadorUuid` só vem para o cliente dono do pedido. */
const podeContratar = computed(
  () =>
    !!resumo.value?.prestadorUuid &&
    resumo.value.pedido.status === "aberto" &&
    resumo.value.status === "ativa",
);
const contratando = ref(false);
const mensagens = ref<Mensagem[]>([]);
const temMais = ref(false);
const carregando = ref(true);
const carregandoAnteriores = ref(false);
const texto = ref("");
const enviandoTexto = ref(false);
const enviandoArquivo = ref(false);
const gravando = ref(false);
const erroMidia = ref("");
const captura = ref<InstanceType<typeof CapturaMidia> | null>(null);

const somenteLeitura = computed(
  () => resumo.value?.status === "somente_leitura",
);
const motivoSomenteLeitura = computed(() => {
  switch (resumo.value?.pedido.status) {
    case "cancelado":
      return "O pedido foi cancelado. Não é mais possível enviar mensagens.";
    case "expirado":
      return "O pedido expirou. Não é mais possível enviar mensagens.";
    case "contratado":
    case "finalizado":
    case "avaliado":
    case "nao_realizado":
      return "Este pedido foi fechado com outro prestador. Não é mais possível enviar mensagens.";
    default:
      return "Esta conversa foi encerrada. Não é mais possível enviar mensagens.";
  }
});

function noFim() {
  return (
    window.innerHeight + window.scrollY >=
    document.documentElement.scrollHeight - 160
  );
}

async function rolarParaOFim() {
  await nextTick();
  window.scrollTo({ top: document.documentElement.scrollHeight });
}

async function carregarResumo() {
  try {
    resumo.value =
      (await conversaHttp.listar(true)).find((c) => c.uuid === props.uuid) ??
      resumo.value;
  } catch {
    // mantém o que já tinha
  }
}

/** Busca a página mais recente e junta ao que já está na tela (as novas vão para o fim). */
async function atualizar(primeira = false) {
  try {
    const pagina = await conversaHttp.mensagens(
      props.uuid,
      undefined,
      !primeira,
    );
    const conhecidas = new Set(mensagens.value.map((m) => m.uuid));
    const novas = pagina.mensagens.filter((m) => !conhecidas.has(m.uuid));
    if (primeira) {
      mensagens.value = pagina.mensagens;
      temMais.value = pagina.temMais;
    } else if (novas.length) {
      const colar = noFim();
      mensagens.value = [...mensagens.value, ...novas];
      if (colar) await rolarParaOFim();
    }
    if (primeira || novas.some((m) => !m.minha && !m.sistema))
      void marcarLidas();
  } catch {
    // o erro já foi mostrado (ou é atualização em segundo plano)
  }
}

async function marcarLidas() {
  try {
    await conversaHttp.lidas(props.uuid);
  } catch {
    // tenta de novo na próxima mensagem
  }
}

async function carregarAnteriores() {
  const primeira = mensagens.value[0];
  if (!primeira) return;
  carregandoAnteriores.value = true;
  try {
    const pagina = await conversaHttp.mensagens(props.uuid, primeira.uuid);
    mensagens.value = [...pagina.mensagens, ...mensagens.value];
    temMais.value = pagina.temMais;
  } catch {
    // o erro já foi mostrado
  } finally {
    carregandoAnteriores.value = false;
  }
}

async function enviarTexto() {
  const corpo = texto.value.trim();
  if (!corpo || enviandoTexto.value) return;
  enviandoTexto.value = true;
  try {
    await conversaHttp.enviar(props.uuid, { texto: corpo });
    texto.value = "";
    await atualizar();
    await rolarParaOFim();
  } catch {
    // o erro já foi mostrado; o texto continua no campo
    void carregarResumo();
  } finally {
    enviandoTexto.value = false;
  }
}

async function contratar() {
  const conversa = resumo.value;
  if (!conversa?.prestadorUuid || contratando.value) return;
  contratando.value = true;
  try {
    const confirmado = await confirmar(
      "Contratar este prestador?",
      `Você vai fechar com ${conversa.outro.nome}. As outras conversas serão encerradas e vocês poderão ver o contato um do outro.`,
      "Contratar",
    );
    if (!confirmado) return;
    await pedidoHttp.contratar(conversa.pedido.uuid, conversa.prestadorUuid);
    // Já reflete na tela, mesmo que a atualização abaixo falhe.
    conversa.pedido.status = "contratado";
    Notify.create({
      type: "positive",
      message: "Prestador contratado! Veja o contato em “Ver pedido”.",
      position: "bottom",
    });
    await Promise.all([carregarResumo(), atualizar()]);
  } catch {
    // o erro já foi mostrado; o pedido pode ter mudado de situação
    void carregarResumo();
  } finally {
    contratando.value = false;
  }
}

function abrirFoto() {
  captura.value?.abrirCameraFoto();
}

async function enviarMidia(midia: MidiaPendente) {
  erroMidia.value = "";
  gravando.value = false;
  enviandoArquivo.value = true;
  try {
    const arquivoUuid = await enviarArquivo(midia, "mensagem", props.uuid);
    await conversaHttp.enviar(props.uuid, { arquivoUuid });
    await atualizar();
    await rolarParaOFim();
  } catch (e: any) {
    if (!e?.isAxiosError)
      erroMidia.value = e?.message || "Não foi possível enviar o arquivo.";
    void carregarResumo();
  } finally {
    liberarMidia(midia);
    enviandoArquivo.value = false;
  }
}

// Polling de 10 s só enquanto o socket estiver desconectado; ao reconectar, atualiza uma vez.
let relogio: ReturnType<typeof setInterval> | null = null;
function pararPolling() {
  if (relogio) clearInterval(relogio);
  relogio = null;
}
function iniciarPolling() {
  pararPolling();
  relogio = setInterval(() => {
    void atualizar();
    void carregarResumo();
  }, 10_000);
}
watch(socketConectado, (conectado) => {
  if (conectado) {
    pararPolling();
    void atualizar(); // pode ter perdido algo enquanto estava fora
  } else {
    iniciarPolling();
  }
});

aoVivo(
  ["mensagem:nova", "conversa:atualizada", "pedido:atualizado"],
  (evento, dados) => {
    if (evento === "pedido:atualizado") return void carregarResumo();
    if (dados?.conversaUuid !== props.uuid) return;
    void atualizar();
    void carregarResumo();
  },
);

onMounted(async () => {
  void marca.garantirLimites();
  if (!socketConectado.value) iniciarPolling();
  await Promise.all([carregarResumo(), atualizar(true)]);
  carregando.value = false;
  await rolarParaOFim();
});

onUnmounted(pararPolling);
</script>

<style scoped>
.conversa {
  padding: 0;
}
.topo {
  position: sticky;
  top: 0;
  z-index: 2;
  border-bottom: 1px solid #e0e0e0;
}
.barra {
  padding: 4px 8px;
}
.rodape {
  position: sticky;
  bottom: 0;
  z-index: 2;
  border-top: 1px solid #e0e0e0;
}
.balao {
  max-width: 82%;
  padding: 8px 10px;
  border-radius: 12px;
  margin: 0 12px;
}
.balao-minha {
  background: #dcf1e0;
}
.balao-outro {
  background: #fff;
  border: 1px solid #e0e0e0;
}
</style>
