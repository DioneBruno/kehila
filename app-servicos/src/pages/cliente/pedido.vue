<template>
  <q-page class="pagina">
    <div class="row items-center q-mb-sm">
      <q-btn flat round icon="arrow_back" aria-label="Voltar" :to="{ name: 'pedidos' }" />
      <div class="text-h6 col ellipsis">Pedido</div>
    </div>

    <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>
    <div v-else-if="!detalhe" class="text-center text-grey-7 q-pa-lg">Pedido não encontrado.</div>

    <template v-else>
      <q-card flat bordered class="q-mb-md">
        <q-card-section>
          <div class="row items-start no-wrap">
            <div class="col">
              <div class="text-subtitle1 text-weight-bold">{{ detalhe.pedido.titulo }}</div>
              <div class="text-caption text-grey-7">{{ detalhe.pedido.categoriaNome }} › {{ detalhe.pedido.servicoNome }} · pedido em {{ formatarData(detalhe.pedido.criadoEm) }}</div>
            </div>
            <q-chip dense :color="situacao.cor" text-color="white" :label="situacao.texto" />
          </div>
          <div v-if="detalhe.pedido.quando" class="q-mt-sm"><q-icon name="schedule" class="q-mr-xs" />{{ detalhe.pedido.quando }}</div>
          <div class="q-mt-xs"><q-icon name="place" class="q-mr-xs" />{{ detalhe.pedido.trajeto ? "Partida: " : "" }}{{ enderecoTexto }}</div>
          <a v-if="pontoNoMapa" :href="linkMapaCoordenadas(pontoNoMapa)" target="_blank" rel="noopener" class="block q-mt-xs text-primary">
            <q-icon name="map" class="q-mr-xs" />{{ detalhe.pedido.trajeto ? "Ver a partida no mapa" : "Ver o local no mapa" }}
          </a>
          <trajeto-pedido v-if="detalhe.pedido.trajeto" :trajeto="detalhe.pedido.trajeto" :partida="pontoNoMapa" class="q-mt-xs" />
          <div v-if="detalhe.pedido.descricao" class="q-mt-md" style="white-space: pre-wrap">{{ detalhe.pedido.descricao }}</div>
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

      <!-- Contato liberado depois da contratação -->
      <q-card v-if="contato" flat bordered class="q-mb-md bg-green-1">
        <q-card-section>
          <div class="text-subtitle1 text-weight-medium">{{ contato.nome }}</div>
          <div v-if="contato.telefone" class="text-grey-8 q-mb-sm">{{ formatarTelefone(contato.telefone) }}</div>
          <a v-if="contato.email" :href="`mailto:${contato.email}`" class="block text-primary q-mb-sm"><q-icon name="mail" class="q-mr-xs" />{{ contato.email }}</a>
          <div v-if="contato.telefone" class="row q-gutter-x-sm">
            <q-btn color="primary" unelevated no-caps icon="call" label="Ligar" class="col botao-grande" :href="`tel:${soDigitos(contato.telefone)}`" />
            <q-btn color="positive" unelevated no-caps icon="chat" label="WhatsApp" class="col botao-grande" :href="linkWhatsapp(contato)" target="_blank" rel="noopener" />
          </div>
        </q-card-section>
      </q-card>

      <div v-if="detalhe.pedido.status === 'finalizado'" class="q-mb-md">
        <q-btn color="primary" unelevated no-caps icon="star" label="Avaliar o serviço" class="full-width botao-grande" :to="{ name: 'pedido-avaliar', params: { uuid } }" />
      </div>
      <div v-if="mostrarNaoRealizado" class="q-mb-md">
        <q-btn outline color="negative" no-caps label="O serviço não foi realizado" class="full-width botao-grande" :to="{ name: 'pedido-nao-realizado', params: { uuid } }" />
      </div>

      <div class="text-subtitle1 q-mb-sm">{{ tituloInteressados }}</div>
      <div v-if="!detalhe.interessados.length" class="text-grey-7 q-mb-md">
        {{ detalhe.pedido.status === "aberto" ? "Ainda ninguém respondeu. Avisaremos você quando alguém se interessar." : "Nenhum prestador conversou neste pedido." }}
      </div>
      <cartao-prestador v-for="i in detalhe.interessados" :key="i.prestadorUuid" :interessado="i" :contratado="i.prestadorUuid === detalhe.pedido.prestadorContratadoUuid">
        <q-btn color="primary" unelevated no-caps icon="chat" label="Conversar" :to="{ name: 'conversa', params: { uuid: i.conversaUuid } }" />
        <q-btn v-if="detalhe.pedido.status === 'aberto'" color="positive" outline no-caps icon="handshake" label="Contratar" :loading="contratando === i.prestadorUuid" @click="contratar(i)" />
      </cartao-prestador>

      <q-btn
        v-if="detalhe.pedido.status === 'aberto'"
        flat
        no-caps
        color="negative"
        label="Cancelar pedido"
        class="full-width q-mt-md"
        :loading="cancelando"
        @click="cancelar"
      />
    </template>

  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { Notify } from "quasar";
import CartaoPrestador from "components/CartaoPrestador.vue";
import TrajetoPedido from "components/TrajetoPedido.vue";
import MidiaArquivo from "components/MidiaArquivo.vue";
import PlayerAudio from "components/PlayerAudio.vue";
import { useSessaoStore } from "src/stores/sessao";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import type { Contato, Interessado, PedidoDetalhe } from "src/@modules/servicos/pedido.http";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { confirmar } from "src/@modules/servicos/confirmar";
import { formatarData, formatarTelefone, linkWhatsapp, soDigitos } from "src/@modules/servicos/formatar";
import { linkMapaCoordenadas, type Coordenadas } from "src/@modules/servicos/localizacao";
import { podeInformarNaoRealizado, statusPedido } from "src/@modules/servicos/status";

const props = defineProps<{ uuid: string }>();

const sessao = useSessaoStore();
const detalhe = ref<PedidoDetalhe | null>(null);
const contato = ref<Contato | null>(null);
const carregando = ref(true);
const contratando = ref("");
const cancelando = ref(false);

const situacao = computed(() => statusPedido(detalhe.value?.pedido.status ?? ""));
const audios = computed(() => detalhe.value?.arquivos.filter((a) => a.midia === "audio") ?? []);
const visuais = computed(() => detalhe.value?.arquivos.filter((a) => a.midia !== "audio") ?? []);
const mostrarNaoRealizado = computed(() => !!detalhe.value && podeInformarNaoRealizado(detalhe.value.pedido.status, detalhe.value.pedido.contratadoEm));
const tituloInteressados = computed(() => (detalhe.value?.pedido.status === "aberto" ? "Prestadores interessados" : "Prestadores que conversaram"));
const pontoNoMapa = computed<Coordenadas | null>(() => {
  const e = detalhe.value?.pedido.endereco;
  return e && e.latitude !== null && e.longitude !== null ? { latitude: e.latitude, longitude: e.longitude } : null;
});
const enderecoTexto = computed(() => {
  const e = detalhe.value?.pedido.endereco;
  if (!e) return "";
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  return [rua, e.complemento, e.bairro, `${e.cidade} - ${e.uf}`].filter(Boolean).join(" · ");
});

const COM_CONTATO = ["contratado", "finalizado", "avaliado", "nao_realizado"];

async function carregar() {
  try {
    detalhe.value = await pedidoHttp.detalhe(props.uuid, !carregando.value);
    if (COM_CONTATO.includes(detalhe.value.pedido.status) && !contato.value) {
      contato.value = await pedidoHttp.contato(props.uuid).catch(() => null);
    }
  } catch {
    // o erro já foi mostrado; sem detalhe a tela mostra "não encontrado"
  } finally {
    carregando.value = false;
  }
}

async function contratar(i: Interessado) {
  if (!(await confirmar("Contratar este prestador?", `Você vai fechar com ${i.nome}. As outras conversas serão encerradas e vocês poderão ver o contato um do outro.`, "Contratar"))) return;
  contratando.value = i.prestadorUuid;
  try {
    await pedidoHttp.contratar(props.uuid, i.prestadorUuid);
    Notify.create({ type: "positive", message: "Prestador contratado!", position: "bottom" });
    await carregar();
  } catch {
    // o erro já foi mostrado
  } finally {
    contratando.value = "";
  }
}

async function cancelar() {
  if (!(await confirmar("Cancelar o pedido?", "Os prestadores que conversaram serão avisados. Isso não pode ser desfeito.", "Cancelar pedido", "Manter pedido"))) return;
  cancelando.value = true;
  try {
    await pedidoHttp.cancelar(props.uuid);
    await carregar();
  } catch {
    // o erro já foi mostrado
  } finally {
    cancelando.value = false;
  }
}

onMounted(carregar);
aoVivo(["pedido:atualizado", "conversa:atualizada", "mensagem:nova"], (evento, dados) => {
  if (evento === "pedido:atualizado" && dados?.pedidoUuid !== props.uuid) return;
  void carregar();
});
</script>
