<template>
  <q-page class="pagina">
    <div class="text-h6 q-mb-md">Meus trabalhos</div>

    <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>
    <div v-else-if="!trabalhos.length" class="text-center text-grey-7 q-pa-lg">
      Nenhum trabalho ainda. Quando um cliente contratar você, ele aparece aqui, com o contato e o endereço.
    </div>

    <template v-else>
      <q-card v-for="t in trabalhos" :key="t.uuid" flat bordered class="q-mb-md">
        <q-card-section>
          <div class="row items-start no-wrap">
            <div class="col">
              <div class="text-subtitle1 text-weight-bold">{{ t.titulo }}</div>
              <div class="text-caption text-grey-7">{{ t.categoria }} › {{ t.servico }} · contratado em {{ t.contratadoEm ? formatarData(t.contratadoEm) : "—" }}</div>
            </div>
            <q-chip dense :color="statusPedido(t.status).cor" text-color="white" :label="rotuloStatus(t.status)" />
          </div>
          <div v-if="t.quando" class="q-mt-sm"><q-icon name="schedule" class="q-mr-xs" />{{ t.quando }}</div>
          <div v-if="t.descricao" class="q-mt-sm" style="white-space: pre-wrap">{{ t.descricao }}</div>
        </q-card-section>

        <q-card-section v-if="t.status === 'contratado'" class="q-pt-none">
          <div class="text-subtitle2">{{ t.cliente.nome }}</div>
          <div v-if="t.cliente.telefone" class="text-grey-8 q-mb-sm">{{ formatarTelefone(t.cliente.telefone) }}</div>
          <a v-if="t.cliente.email" :href="`mailto:${t.cliente.email}`" class="block text-primary q-mb-sm"><q-icon name="mail" class="q-mr-xs" />{{ t.cliente.email }}</a>
          <div v-if="t.cliente.telefone" class="row q-gutter-x-sm q-mb-md">
            <q-btn color="primary" unelevated no-caps icon="call" label="Ligar" class="col botao-grande" :href="`tel:${soDigitos(t.cliente.telefone)}`" />
            <q-btn
              color="positive"
              unelevated
              no-caps
              icon="chat"
              label="WhatsApp"
              class="col botao-grande"
              :href="linkWhatsapp({ telefone: t.cliente.telefone })"
              target="_blank"
              rel="noopener"
            />
          </div>
          <div class="text-caption text-grey-7">{{ t.trajeto ? "Partida" : "Endereço" }}</div>
          <a :href="linkMapa(t.endereco)" target="_blank" rel="noopener" class="text-primary">
            <q-icon name="place" class="q-mr-xs" />{{ enderecoCompleto(t.endereco) }}
          </a>
          <trajeto-pedido v-if="t.trajeto" :trajeto="t.trajeto" :partida="pontoDe(t)" class="q-mt-xs" />
        </q-card-section>

        <q-card-actions v-if="t.status === 'contratado'" class="q-px-md q-pb-md">
          <q-btn color="primary" unelevated no-caps icon="done_all" label="Finalizei o serviço" class="full-width botao-grande" :loading="finalizando === t.uuid" @click="finalizar(t)" />
        </q-card-actions>
      </q-card>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { Notify } from "quasar";
import TrajetoPedido from "components/TrajetoPedido.vue";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { confirmar } from "src/@modules/servicos/confirmar";
import { formatarData, formatarTelefone, linkWhatsapp, soDigitos } from "src/@modules/servicos/formatar";
import { enderecoCompleto, linkMapa, prestadorHttp } from "src/@modules/servicos/prestador.http";
import type { Trabalho } from "src/@modules/servicos/prestador.http";
import { statusPedido } from "src/@modules/servicos/status";
import type { Coordenadas } from "src/@modules/servicos/localizacao";

function pontoDe(t: Trabalho): Coordenadas | null {
  const e = t.endereco;
  return e.latitude !== null && e.longitude !== null ? { latitude: e.latitude, longitude: e.longitude } : null;
}

const trabalhos = ref<Trabalho[]>([]);
const carregando = ref(true);
const finalizando = ref("");

function rotuloStatus(status: string): string {
  if (status === "contratado") return "Em andamento";
  if (status === "finalizado" || status === "avaliado") return "Finalizado";
  return statusPedido(status).texto;
}

async function carregar() {
  try {
    // O telefone do cliente já vem na lista; o link do WhatsApp é montado a partir dele.
    trabalhos.value = await prestadorHttp.trabalhos(!carregando.value);
  } catch {
    // o erro já foi mostrado
  } finally {
    carregando.value = false;
  }
}

async function finalizar(t: Trabalho) {
  if (!(await confirmar("Finalizar o serviço?", "O cliente será avisado para avaliar o seu trabalho. Isso não pode ser desfeito.", "Finalizar", "Voltar"))) return;
  finalizando.value = t.uuid;
  try {
    await prestadorHttp.finalizar(t.uuid);
    Notify.create({ type: "positive", message: "Serviço finalizado.", position: "bottom" });
    await carregar();
  } catch {
    // o erro já foi mostrado
  } finally {
    finalizando.value = "";
  }
}

onMounted(carregar);
aoVivo(["pedido:atualizado"], () => void carregar());
</script>
