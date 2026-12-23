<template>
  <q-page class="pagina">
    <div class="text-h6 q-mb-md">Pedidos para mim</div>

    <template v-if="!sessao.prestador">
      <div class="text-grey-8 q-mb-md">Você ainda não enviou seu perfil de prestador.</div>
      <q-btn color="primary" unelevated no-caps label="Quero oferecer serviços" class="botao-grande full-width" :to="{ name: 'queroTrabalhar' }" />
    </template>

    <template v-else-if="sessao.prestador.status !== 'aprovado'">
      <status-prestador :prestador="sessao.prestador" class="q-mb-md" />
      <div class="text-grey-8 q-mb-md">
        {{ explicacao }}
      </div>
      <q-btn outline color="primary" no-caps label="Ver meu perfil" class="botao-grande full-width" :to="{ name: 'queroTrabalhar' }" />
    </template>

    <template v-else>
      <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>
      <div v-else-if="!pedidos.length" class="text-center text-grey-7 q-pa-lg">
        Nenhum pedido para você agora. Quando chegar um pedido na sua área, ele aparece aqui.
      </div>
      <q-list v-else separator bordered class="bg-white rounded-borders">
        <q-item v-for="p in pedidos" :key="p.uuid" clickable :to="{ name: 'prestador-pedido', params: { uuid: p.uuid } }">
          <q-item-section>
            <q-item-label class="text-weight-medium">{{ p.titulo }}</q-item-label>
            <q-item-label caption>{{ p.categoria }} › {{ p.servico }} · {{ [p.bairro, p.cidade].filter(Boolean).join(", ") }}</q-item-label>
            <q-item-label v-if="p.trajeto" caption>
              <q-icon name="route" class="q-mr-xs" />{{ formatarKm(p.trajeto.distanciaKm) }} até {{ p.trajeto.destino.cidade ?? "fora da área" }}
            </q-item-label>
            <q-item-label caption>
              <span v-if="p.quando">{{ p.quando }} · </span>{{ formatarDataHora(p.criadoEm) }}
              <q-icon v-if="p.midias.fotos" name="photo_camera" class="q-ml-sm" /><span v-if="p.midias.fotos"> {{ p.midias.fotos }}</span>
              <q-icon v-if="p.midias.videos" name="videocam" class="q-ml-sm" /><span v-if="p.midias.videos"> {{ p.midias.videos }}</span>
              <q-icon v-if="p.midias.audios" name="mic" class="q-ml-sm" /><span v-if="p.midias.audios"> {{ p.midias.audios }}</span>
            </q-item-label>
          </q-item-section>
          <q-item-section side>
            <q-chip v-if="p.jaConversando" dense color="positive" text-color="white" label="Você já respondeu" />
            <q-icon v-else name="chevron_right" />
          </q-item-section>
        </q-item>
      </q-list>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import StatusPrestador from "components/StatusPrestador.vue";
import { aoVivo, RECONECTOU } from "src/@modules/servicos/aoVivo";
import { formatarDataHora } from "src/@modules/servicos/formatar";
import { formatarKm } from "src/@modules/servicos/localizacao";
import { prestadorHttp } from "src/@modules/servicos/prestador.http";
import type { PedidoParaMim } from "src/@modules/servicos/prestador.http";
import { useSessaoStore } from "src/stores/sessao";

const sessao = useSessaoStore();
const pedidos = ref<PedidoParaMim[]>([]);
const carregando = ref(true);

const explicacao = computed(() => {
  switch (sessao.prestador?.status) {
    case "recusado":
      return "Enquanto o cadastro não for aprovado, você não recebe pedidos. Corrija seus dados e envie de novo.";
    case "suspenso":
      return "Enquanto o cadastro estiver suspenso, você não recebe pedidos. Fale com a empresa se precisar de ajuda.";
    default:
      return "Enquanto o cadastro estiver em análise, você não recebe pedidos. Assim que for aprovado, eles aparecem aqui.";
  }
});

async function carregar() {
  if (sessao.prestador?.status !== "aprovado") return;
  try {
    pedidos.value = await prestadorHttp.pedidos(!carregando.value);
  } catch {
    // o erro já foi mostrado
  } finally {
    carregando.value = false;
  }
}

async function iniciar() {
  // O status pode ter mudado no painel desde que o app abriu.
  await sessao.carregarEu();
  await carregar();
  carregando.value = false;
}

onMounted(iniciar);
aoVivo(["pedido:liberado", "pedido:atualizado"], (evento) => void (evento === RECONECTOU ? iniciar() : carregar()));
</script>
