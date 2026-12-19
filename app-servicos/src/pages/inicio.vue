<template>
  <pedidos-para-mim v-if="sessao.modo === 'prestador'" />
  <q-page v-else class="pagina">
    <div class="text-h6 q-mb-md">Olá, {{ primeiroNome }}!</div>

    <q-btn
      color="primary"
      unelevated
      no-caps
      icon="add_circle"
      label="Pedir um serviço"
      class="full-width botao-grande text-h6 q-mb-lg"
      style="min-height: 72px"
      :to="{ name: 'pedido-novo' }"
    />

    <div class="row items-center q-mb-sm">
      <div class="text-subtitle1 col">Pedidos abertos</div>
      <q-btn
        flat
        no-caps
        color="primary"
        label="Ver todos"
        :to="{ name: 'pedidos' }"
      />
    </div>

    <div v-if="carregando" class="text-center q-pa-md">
      <q-spinner color="primary" size="28px" />
    </div>
    <div v-else-if="!abertos.length" class="text-grey-7">
      Nenhum pedido aberto no momento.
    </div>
    <q-list v-else separator bordered class="bg-white rounded-borders">
      <q-item
        v-for="p in abertos"
        :key="p.uuid"
        clickable
        :to="{ name: 'pedido', params: { uuid: p.uuid } }"
      >
        <q-item-section>
          <q-item-label class="text-weight-medium">{{ p.titulo }}</q-item-label>
          <q-item-label caption>
            {{
              p.conversasQtd
                ? `${p.conversasQtd} ${p.conversasQtd === 1 ? "interessado" : "interessados"}`
                : "Aguardando interessados"
            }}
          </q-item-label>
        </q-item-section>
        <q-item-section side>
          <q-badge
            v-if="p.naoLidas"
            color="negative"
            rounded
            :label="p.naoLidas"
          />
          <q-icon v-else name="chevron_right" />
        </q-item-section>
      </q-item>
    </q-list>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import PedidosParaMim from "pages/prestador/pedidosParaMim.vue";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import type { PedidoResumo } from "src/@modules/servicos/pedido.http";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { useSessaoStore } from "src/stores/sessao";

const sessao = useSessaoStore();
const pedidos = ref<PedidoResumo[]>([]);
const carregando = ref(true);

const primeiroNome = computed(() => sessao.pessoa?.nome.split(" ")[0] ?? "");
const abertos = computed(() =>
  pedidos.value.filter((p) => p.status === "aberto").slice(0, 5),
);

async function carregar() {
  try {
    pedidos.value = await pedidoHttp.meus(!carregando.value);
  } catch {
    // o erro já foi mostrado
  } finally {
    carregando.value = false;
  }
}

onMounted(carregar);
aoVivo(
  ["pedido:atualizado", "conversa:atualizada", "mensagem:nova"],
  () => void carregar(),
);
</script>
