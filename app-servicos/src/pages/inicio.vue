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

    <busca-servicos
      v-if="catalogo.categorias.length"
      :arvore="catalogo.categorias"
      class="q-mb-lg"
      @escolher="pedirServico"
      @buscando="buscando = $event"
    />

    <section v-for="g in buscando ? [] : gruposInicio" :key="g.uuid" class="grupo q-mb-lg">
      <div class="row items-center no-wrap q-mb-sm">
        <q-avatar v-if="g.imagemUrl" size="28px" rounded class="q-mr-sm">
          <img :src="g.imagemUrl" :alt="g.nome" />
        </q-avatar>
        <q-icon
          v-else
          :name="g.icone || 'grid_view'"
          size="22px"
          color="primary"
          class="q-mr-sm"
        />
        <div class="text-subtitle1 text-weight-bold col ellipsis">
          {{ g.nome }}
        </div>
      </div>
      <div class="servicos">
        <router-link
          v-for="s in g.servicos"
          :key="s.uuid"
          :to="{ name: 'pedido-novo', query: { servico: s.uuid } }"
          class="servico"
          :aria-label="`Pedir ${s.nome}`"
        >
          <div class="servico-imagem">
            <q-img
              v-if="s.imagemUrl"
              :src="s.imagemUrl"
              :alt="s.nome"
              fit="cover"
            />
            <q-icon v-else :name="s.icone" size="34px" color="primary" />
          </div>
          <div class="categoria-nome text-caption" style="margin-top: 5px">
            {{ s.nome }}
          </div>
        </router-link>
      </div>
    </section>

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
import { useRouter } from "vue-router";
import PedidosParaMim from "pages/prestador/pedidosParaMim.vue";
import BuscaServicos from "components/BuscaServicos.vue";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import type { PedidoResumo } from "src/@modules/servicos/pedido.http";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { useSessaoStore } from "src/stores/sessao";
import { useCatalogoStore } from "src/stores/catalogo";

type ServicoInicio = {
  uuid: string;
  nome: string;
  icone: string;
  imagemUrl: string | null;
};
type GrupoInicio = {
  uuid: string;
  nome: string;
  /** Do grupo ou, sem um próprio, da categoria; null usa o ícone padrão no template. */
  icone: string | null;
  imagemUrl: string | null;
  servicos: ServicoInicio[];
};

const router = useRouter();
const sessao = useSessaoStore();
/** Com a busca ativa, as listas de grupos dão lugar aos resultados (como no novo pedido). */
const buscando = ref(false);

function pedirServico(servicoUuid: string) {
  void router.push({ name: "pedido-novo", query: { servico: servicoUuid } });
}
const catalogo = useCatalogoStore();
const categorias = computed(() =>
  catalogo.categorias.filter((c) => c.mostrarNoInicio !== false),
);
/**
 * Listas do início: cada grupo marcado no painel ("Mostrar no início"), na ordem da árvore, com os seus serviços
 * marcados. Sem ícone próprio, usa o do pai (serviço → grupo → categoria). Grupo sem serviço marcado não aparece.
 */
const gruposInicio = computed<GrupoInicio[]>(() =>
  catalogo.categorias.flatMap((c) =>
    c.grupos
      .filter((g) => g.mostrarNoInicio)
      .map((g) => {
        const iconeGrupo = g.icone || c.icone;
        return {
          uuid: g.uuid,
          nome: g.nome,
          icone: iconeGrupo,
          imagemUrl: g.imagemUrl ?? null,
          servicos: g.servicos
            .filter((s) => s.mostrarNoInicio !== false)
            .map((s) => ({
              uuid: s.uuid,
              nome: s.nome,
              icone: s.icone || "build",
              imagemUrl: s.imagemUrl ?? null,
            })),
        };
      })
      .filter((g) => g.servicos.length > 0),
  ),
);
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
    await catalogo.garantir();
  } catch {
    // sem catálogo, a faixa de categorias e as listas de grupos simplesmente não aparecem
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

/* Lista de um grupo: cartões de serviço com rolagem lateral, até as bordas da tela, como a faixa de categorias. */
.servicos {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  margin-left: -16px;
  margin-right: -16px;
  padding: 2px 16px 4px;
  scroll-padding-left: 16px;
}
.servicos::-webkit-scrollbar {
  display: none;
}
.servico {
  flex: 0 0 auto;
  width: 112px;
  scroll-snap-align: start;
  text-decoration: none;
  color: inherit;
}
.servico-imagem {
  width: 112px;
  height: 84px;
  border-radius: 14px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--q-primary) 10%, white);
  transition: transform 0.15s;
}
.servico:active .servico-imagem {
  transform: scale(0.96);
}
.servico-imagem .q-img {
  width: 100%;
  height: 100%;
}
.servico-nome {
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.25;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
