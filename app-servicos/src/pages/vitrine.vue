<template>
  <q-page class="vitrine">
    <div class="text-h5 text-weight-bold q-mb-xs">
      Que serviço você precisa?
    </div>
    <div class="text-body1 text-grey-8 q-mb-md">
      Busque ou escolha uma categoria, conte o que precisa e receba o contato de
      profissionais da sua cidade.
    </div>

    <div v-if="carregando" class="text-center q-pa-lg">
      <q-spinner color="primary" size="32px" />
    </div>
    <div v-else-if="erro" class="text-center q-pa-lg">
      <div class="text-grey-7 q-mb-sm">
        Não foi possível carregar os serviços.
      </div>
      <q-btn
        flat
        no-caps
        color="primary"
        label="Tentar de novo"
        @click="carregar"
      />
    </div>
    <div v-else-if="!categorias.length" class="text-grey-7 q-pa-md">
      Nenhum serviço disponível no momento.
    </div>
    <template v-else>
      <busca-servicos
        :arvore="categorias"
        class="q-mb-lg"
        @escolher="pedir"
        @buscando="buscando = $event"
      />

      <template v-if="!buscando">
        <div class="text-subtitle1 text-weight-bold q-mb-sm">Categorias</div>
        <div class="row q-col-gutter-sm">
          <div v-for="c in categorias" :key="c.uuid" class="col-6 col-sm-4">
            <q-card
              flat
              bordered
              class="categoria cursor-pointer"
              v-ripple
              tabindex="0"
              role="link"
              @click="abrir(c.uuid)"
              @keyup.enter="abrir(c.uuid)"
            >
              <q-img
                v-if="c.imagemUrl"
                :src="c.imagemUrl"
                :alt="c.nome"
                :ratio="4 / 3"
                fit="cover"
              />
              <div v-else class="sem-imagem flex flex-center">
                <q-icon
                  :name="c.icone || 'build'"
                  size="44px"
                  color="primary"
                />
              </div>
              <q-card-section class="q-py-sm">
                <div class="text-body1 text-weight-medium ellipsis-2-lines">
                  {{ c.nome }}
                </div>
                <div class="text-caption text-grey-7">{{ resumo(c) }}</div>
              </q-card-section>
            </q-card>
          </div>
        </div>
      </template>
    </template>

    <q-card flat bordered class="q-mt-xl q-pa-md bg-white">
      <div class="row items-center no-wrap q-gutter-x-md">
        <q-icon name="handyman" size="36px" color="primary" />
        <div class="col">
          <div class="text-subtitle1 text-weight-medium">
            Você presta algum desses serviços?
          </div>
          <div class="text-body2 text-grey-8">
            Cadastre-se e receba pedidos de clientes da sua região.
          </div>
        </div>
      </div>
      <q-btn
        outline
        no-caps
        color="primary"
        label="Quero trabalhar"
        class="full-width q-mt-md"
        @click="queroTrabalhar"
      />
    </q-card>

    <q-page-sticky position="bottom" :offset="[0, 16]" expand class="q-px-md">
      <!-- <q-btn unelevated no-caps color="primary" icon="add_circle" label="Pedir um serviço" class="botao-grande botao-pedir shadow-3" @click="pedir()" /> -->
    </q-page-sticky>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import BuscaServicos from "components/BuscaServicos.vue";
import { useCatalogoStore } from "src/stores/catalogo";
import type { CategoriaPublica } from "src/@modules/servicos/categoria.http";
import { destino } from "src/@modules/sessao/destino";
import { pedirServico } from "src/@modules/servicos/pedirServico";

const router = useRouter();
const catalogo = useCatalogoStore();
const categorias = computed(() => catalogo.categorias);
// Já tem a árvore guardada: mostra na hora (a store confere a versão atual por trás).
const carregando = ref(!catalogo.arvore);
const erro = ref(false);
const buscando = ref(false);

async function carregar() {
  carregando.value = !catalogo.arvore;
  erro.value = false;
  try {
    await catalogo.garantir();
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

function resumo(c: CategoriaPublica) {
  const total = c.grupos.reduce((soma, g) => soma + g.servicos.length, 0);
  return total === 1 ? "1 serviço" : `${total} serviços`;
}

function pedir(servicoUuid?: string) {
  pedirServico(router, servicoUuid);
}

function abrir(categoriaUuid: string) {
  void router.push({ name: "vitrine-categoria", params: { categoriaUuid } });
}

function queroTrabalhar() {
  destino.definir(router.resolve({ name: "queroTrabalhar" }).fullPath);
  void router.push({ name: "cadastro" });
}

onMounted(() => {
  // Voltou para a vitrine: o pedido que tinha começado ficou para trás.
  destino.limpar();
  void carregar();
});
</script>

<style scoped>
.vitrine {
  max-width: 900px;
  margin: 0 auto;
  padding: 20px 16px 104px;
}
.categoria {
  height: 100%;
  overflow: hidden;
  border-radius: 12px;
  transition:
    box-shadow 0.15s,
    transform 0.15s;
}
.categoria:hover,
.categoria:focus-visible {
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
  transform: translateY(-1px);
}
.sem-imagem {
  aspect-ratio: 4 / 3;
  background: color-mix(in srgb, var(--q-primary) 10%, white);
}
.botao-pedir {
  width: 100%;
  max-width: 528px;
}
</style>
