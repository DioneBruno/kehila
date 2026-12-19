<template>
  <q-page class="pagina">
    <div class="row items-center q-mb-sm">
      <q-btn flat round icon="arrow_back" aria-label="Voltar" :to="{ name: 'inicio' }" />
      <div class="text-h6 col ellipsis">Pedido</div>
    </div>

    <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>

    <template v-else-if="pedido">
      <q-card flat bordered class="q-mb-md">
        <q-card-section>
          <div class="text-subtitle1 text-weight-bold">{{ pedido.titulo }}</div>
          <div class="text-caption text-grey-7">{{ pedido.categoria }} › {{ pedido.servico }} · pedido em {{ formatarData(pedido.criadoEm) }}</div>
          <div v-if="pedido.quando" class="q-mt-sm"><q-icon name="schedule" class="q-mr-xs" />{{ pedido.quando }}</div>
          <div class="q-mt-xs"><q-icon name="place" class="q-mr-xs" />{{ [pedido.bairro, `${pedido.cidade} - ${pedido.uf}`].filter(Boolean).join(", ") }}</div>
          <div v-if="pedido.descricao" class="q-mt-md" style="white-space: pre-wrap">{{ pedido.descricao }}</div>
        </q-card-section>

        <q-card-section v-if="audios.length || visuais.length" class="column q-gutter-y-sm">
          <player-audio v-for="a in audios" :key="a.uuid" :arquivo-uuid="a.uuid" />
          <div v-if="visuais.length" class="row q-col-gutter-sm">
            <div v-for="a in visuais" :key="a.uuid" class="col-6">
              <midia-arquivo :arquivo-uuid="a.uuid" :midia="a.midia === 'video' ? 'video' : 'foto'" />
            </div>
          </div>
        </q-card-section>
      </q-card>

      <q-banner v-if="pedido.jaConversando" rounded class="bg-green-1 q-mb-md">
        Você já mostrou interesse neste pedido. Continue a conversa com o cliente.
        <template #action><q-btn flat no-caps color="primary" label="Ver conversas" :to="{ name: 'conversas' }" /></template>
      </q-banner>

      <q-form v-else class="column q-gutter-y-md" @submit.prevent="enviar">
        <div class="text-subtitle1">Tenho interesse</div>
        <q-input
          v-model="texto"
          outlined
          type="textarea"
          autogrow
          label="Sua mensagem para o cliente"
          hint="Conte como você pode ajudar e quando pode ir."
          maxlength="2000"
          counter
          :rules="[(v: string) => !!v?.trim() || 'Escreva uma mensagem']"
          lazy-rules
        />
        <q-btn type="submit" color="primary" unelevated no-caps icon="send" label="Enviar interesse" class="botao-grande" :loading="enviando" />
      </q-form>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { Notify } from "quasar";
import { useRouter } from "vue-router";
import MidiaArquivo from "components/MidiaArquivo.vue";
import PlayerAudio from "components/PlayerAudio.vue";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { formatarData } from "src/@modules/servicos/formatar";
import { mensagemDoErro, prestadorHttp } from "src/@modules/servicos/prestador.http";
import type { PedidoParaMimDetalhe } from "src/@modules/servicos/prestador.http";

const props = defineProps<{ uuid: string }>();
const router = useRouter();

const pedido = ref<PedidoParaMimDetalhe | null>(null);
const carregando = ref(true);
const texto = ref("");
const enviando = ref(false);

const audios = computed(() => pedido.value?.arquivos.filter((a) => a.midia === "audio") ?? []);
const visuais = computed(() => pedido.value?.arquivos.filter((a) => a.midia !== "audio") ?? []);

/** Pedido que sumiu (cancelado, contratado, expirado ou ainda não liberado): avisa e volta para a lista. */
async function indisponivel() {
  Notify.create({ type: "warning", message: "Este pedido não está mais disponível", position: "bottom" });
  await router.replace({ name: "inicio" });
}

/** 401 já foi tratado pelo interceptor (renovou a sessão ou levou ao login). */
function ehSessao(e: any): boolean {
  return e?.response?.status === 401;
}

function ehIndisponivel(e: any): boolean {
  const status = e?.response?.status;
  return status === 404 || status === 409;
}

async function carregar() {
  try {
    pedido.value = await prestadorHttp.pedido(props.uuid);
  } catch (e: any) {
    if (ehIndisponivel(e)) await indisponivel();
    else if (carregando.value && !ehSessao(e)) Notify.create({ type: "negative", message: mensagemDoErro(e), position: "bottom" });
  } finally {
    carregando.value = false;
  }
}

async function enviar() {
  const mensagem = texto.value.trim();
  if (!mensagem) return;
  enviando.value = true;
  try {
    const { conversaUuid } = await prestadorHttp.interesse(props.uuid, mensagem);
    await router.replace({ name: "conversa", params: { uuid: conversaUuid } });
  } catch (e: any) {
    if (ehIndisponivel(e)) await indisponivel();
    else if (!ehSessao(e)) Notify.create({ type: "negative", message: mensagemDoErro(e), position: "bottom" });
  } finally {
    enviando.value = false;
  }
}

onMounted(carregar);
aoVivo(["pedido:atualizado"], (evento, dados) => {
  if (evento === "pedido:atualizado" && dados?.pedidoUuid !== props.uuid) return;
  void carregar();
});
</script>
