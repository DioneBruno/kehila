<template>
  <pedidos-para-mim v-if="sessao.modo === 'prestador'" />
  <q-page v-else class="pagina">
    <div class="text-h6 q-mb-md">Olá, {{ primeiroNome }}!</div>

    <div v-if="categorias.length" class="categorias q-mb-lg">
      <router-link
        v-for="c in categorias"
        :key="c.uuid"
        :to="{ name: 'pedido-novo', query: { categoria: c.uuid } }"
        class="categoria"
      >
        <div class="categoria-imagem">
          <q-img
            v-if="c.imagemUrl"
            :src="c.imagemUrl"
            :alt="c.nome"
            :ratio="1"
            fit="cover"
          />
          <q-icon
            v-else
            :name="c.icone || 'build'"
            size="36px"
            color="primary"
          />
        </div>
        <div class="categoria-nome text-caption" style="margin-top: 5px">
          {{ c.nome }}
        </div>
      </router-link>
    </div>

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
import { categoriaHttp } from "src/@modules/servicos/categoria.http";
import type { CategoriaPublica } from "src/@modules/servicos/categoria.http";
import { useSessaoStore } from "src/stores/sessao";

const sessao = useSessaoStore();
const categorias = ref<CategoriaPublica[]>([]);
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

async function carregarCategorias() {
  try {
    categorias.value = (await categoriaHttp.listar()).filter(
      (c) => c.mostrarNoInicio !== false,
    );
  } catch {
    // sem categorias, a faixa simplesmente não aparece
  }
}

onMounted(() => {
  void carregar();
  if (sessao.modo !== "prestador") void carregarCategorias();
});
aoVivo(
  ["pedido:atualizado", "conversa:atualizada", "mensagem:nova"],
  () => void carregar(),
);
</script>

<style scoped>
/* Faixa de categorias com rolagem lateral; vai até as bordas da tela, sem barra de rolagem. */
.categorias {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  margin-left: -16px;
  margin-right: -16px;
  padding: 5px 16px 4px 10px;
  scroll-padding-left: 10px; /* sem isto o scroll-snap encosta o item na borda */
}
.categorias::-webkit-scrollbar {
  display: none;
}
.categoria {
  flex: 0 0 auto;
  width: 65px;
  scroll-snap-align: start;
  text-align: center;
  text-decoration: none;
  color: inherit;
}
.categoria-imagem {
  width: 60px;
  height: 60px;
  border-radius: 40%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--q-primary) 10%, white);
  transition: transform 0.15s;
}
.categoria:active .categoria-imagem {
  transform: scale(0.95);
}
.categoria-imagem .q-img {
  width: 100%;
  height: 100%;
}
.categoria-nome {
  font-size: 9px;
  line-height: 1.3;
  overflow-wrap: break-word;
}
</style>
