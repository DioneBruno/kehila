<template>
  <q-page class="pagina">
    <div class="row items-center q-mb-md">
      <div class="text-h6 col">Meus pedidos</div>
      <q-btn
        flat
        color="primary"
        unelevated
        no-caps
        icon="add"
        label="Novo"
        :to="{ name: 'pedido-novo' }"
      />
    </div>

    <div v-if="carregando" class="text-center q-pa-lg">
      <q-spinner color="primary" size="32px" />
    </div>

    <div v-else-if="!pedidos.length" class="text-center text-grey-7 q-pa-lg">
      <div class="q-mb-md">Você ainda não fez nenhum pedido.</div>
      <q-btn
        color="primary"
        unelevated
        no-caps
        label="Pedir um serviço"
        class="botao-grande"
        :to="{ name: 'pedido-novo' }"
      />
    </div>

    <q-list v-else separator bordered class="bg-white rounded-borders">
      <q-item
        v-for="p in pedidos"
        :key="p.uuid"
        clickable
        :to="{ name: 'pedido', params: { uuid: p.uuid } }"
      >
        <q-item-section>
          <q-item-label class="text-weight-medium">{{ p.titulo }}</q-item-label>
          <q-item-label caption
            >{{ p.categoriaNome }} › {{ p.servicoNome }} ·
            {{ [p.bairro, p.cidade].filter(Boolean).join(", ") }}<template v-if="p.trajeto">
              · {{ formatarKm(p.trajeto.distanciaKm) }}</template
            ></q-item-label
          >
          <q-item-label caption>
            {{ textoConversas(p) }}
          </q-item-label>
        </q-item-section>
        <q-item-section side>
          <q-chip
            dense
            :color="statusPedido(p.status).cor"
            text-color="white"
            :label="statusPedido(p.status).texto"
          />
          <q-badge
            v-if="p.naoLidas"
            color="negative"
            rounded
            :label="`${p.naoLidas} nova${p.naoLidas > 1 ? 's' : ''}`"
          />
        </q-item-section>
      </q-item>
    </q-list>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import type { PedidoResumo } from "src/@modules/servicos/pedido.http";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { statusPedido } from "src/@modules/servicos/status";
import { formatarKm } from "src/@modules/servicos/localizacao";

const pedidos = ref<PedidoResumo[]>([]);
const carregando = ref(true);

async function carregar() {
  try {
    pedidos.value = await pedidoHttp.meus(!carregando.value);
  } catch {
    // o erro já foi mostrado (ou é uma atualização em segundo plano)
  } finally {
    carregando.value = false;
  }
}

function textoConversas(p: PedidoResumo) {
  if (p.status !== "aberto") return p.quando ?? "";
  if (!p.conversasQtd) return "Aguardando interessados";
  return `${p.conversasQtd} ${p.conversasQtd === 1 ? "prestador interessado" : "prestadores interessados"}`;
}

onMounted(carregar);
aoVivo(
  ["pedido:atualizado", "conversa:atualizada", "mensagem:nova"],
  () => void carregar(),
);
</script>
