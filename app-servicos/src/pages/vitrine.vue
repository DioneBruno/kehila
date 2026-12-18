<template>
  <q-page class="vitrine">
    <div class="text-h5 text-weight-bold q-mb-xs">Que serviço você precisa?</div>
    <div class="text-body1 text-grey-8 q-mb-md">
      Veja o que dá para pedir. Escolha um serviço, conte o que precisa e receba o contato de profissionais da sua cidade.
    </div>

    <q-input
      v-if="categorias.length > 6"
      v-model="busca"
      outlined
      dense
      clearable
      bg-color="white"
      placeholder="Buscar serviço"
      class="q-mb-md"
    >
      <template #prepend><q-icon name="search" /></template>
    </q-input>

    <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>
    <div v-else-if="erro" class="text-center q-pa-lg">
      <div class="text-grey-7 q-mb-sm">Não foi possível carregar os serviços.</div>
      <q-btn flat no-caps color="primary" label="Tentar de novo" @click="carregar" />
    </div>
    <div v-else-if="!categorias.length" class="text-grey-7 q-pa-md">Nenhum serviço disponível no momento.</div>
    <div v-else-if="!filtradas.length" class="text-grey-7 q-pa-md">Nenhum serviço encontrado para "{{ busca }}".</div>
    <div v-else class="row q-col-gutter-sm">
      <div v-for="c in filtradas" :key="c.uuid" class="col-6 col-sm-4">
        <q-card flat bordered class="categoria cursor-pointer" v-ripple tabindex="0" role="button" @click="pedir(c)" @keyup.enter="pedir(c)">
          <q-img v-if="c.imagemUrl" :src="c.imagemUrl" :alt="c.nome" :ratio="4 / 3" fit="cover" />
          <div v-else class="sem-imagem flex flex-center bg-grey-2">
            <q-icon :name="c.icone || 'build'" size="44px" color="primary" />
          </div>
          <q-card-section class="q-py-sm">
            <div class="text-body1 text-weight-medium ellipsis-2-lines">{{ c.nome }}</div>
            <div class="text-caption text-primary">Pedir este serviço</div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <q-card flat bordered class="q-mt-xl q-pa-md bg-white">
      <div class="row items-center no-wrap q-gutter-x-md">
        <q-icon name="handyman" size="36px" color="primary" />
        <div class="col">
          <div class="text-subtitle1 text-weight-medium">Você presta algum desses serviços?</div>
          <div class="text-body2 text-grey-8">Cadastre-se e receba pedidos de clientes da sua região.</div>
        </div>
      </div>
      <q-btn outline no-caps color="primary" label="Quero trabalhar" class="full-width q-mt-md" @click="queroTrabalhar" />
    </q-card>

    <q-page-sticky position="bottom" :offset="[0, 16]" expand class="q-px-md">
      <q-btn unelevated no-caps color="primary" icon="add_circle" label="Pedir um serviço" class="botao-grande botao-pedir shadow-3" @click="pedir()" />
    </q-page-sticky>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { categoriaHttp } from "src/@modules/servicos/categoria.http";
import type { Categoria } from "src/@modules/servicos/categoria.http";
import { destino } from "src/@modules/sessao/destino";

const router = useRouter();
const categorias = ref<Categoria[]>([]);
const carregando = ref(true);
const erro = ref(false);
const busca = ref("");

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const filtradas = computed(() => {
  const termo = normalizar(busca.value?.trim() ?? "");
  return termo ? categorias.value.filter((c) => normalizar(c.nome).includes(termo)) : categorias.value;
});

async function carregar() {
  carregando.value = true;
  erro.value = false;
  try {
    categorias.value = await categoriaHttp.listar();
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

/** Para pedir é preciso conta: guarda o pedido (com a categoria, se escolheu uma) e manda entrar. */
function pedir(c?: Categoria) {
  const caminho = router.resolve({ name: "pedido-novo", query: c ? { categoria: c.uuid } : {} }).fullPath;
  destino.definir(caminho);
  void router.push({ name: "entrar" });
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
  transition: box-shadow 0.15s;
}
.categoria:hover,
.categoria:focus-visible {
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
}
.sem-imagem {
  aspect-ratio: 4 / 3;
}
.botao-pedir {
  width: 100%;
  max-width: 528px;
}
</style>
