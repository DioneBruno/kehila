<template>
  <q-page class="vitrine-categoria">
    <q-btn flat dense no-caps color="primary" icon="arrow_back" label="Voltar" class="q-mb-md" @click="voltar" />

    <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>
    <div v-else-if="erro" class="text-center q-pa-lg">
      <div class="text-grey-7 q-mb-sm">Não foi possível carregar os serviços.</div>
      <q-btn flat no-caps color="primary" label="Tentar de novo" @click="carregar" />
    </div>
    <div v-else-if="!categoria" class="text-center q-pa-lg">
      <q-icon name="search_off" size="44px" color="grey-6" />
      <div class="text-subtitle1 text-weight-medium q-mt-sm">Categoria não encontrada</div>
      <div class="text-body2 text-grey-7 q-mb-md">Ela pode ter saído do ar. Veja as outras categorias.</div>
      <q-btn outline no-caps color="primary" label="Ver todas as categorias" :to="{ name: 'vitrine' }" />
    </div>
    <template v-else>
      <div class="row items-center no-wrap q-gutter-x-md q-mb-lg">
        <q-avatar v-if="categoria.imagemUrl" size="64px" rounded class="capa">
          <img :src="categoria.imagemUrl" :alt="categoria.nome" />
        </q-avatar>
        <q-avatar v-else size="64px" rounded class="capa sem-imagem">
          <q-icon :name="categoria.icone || 'build'" size="36px" color="primary" />
        </q-avatar>
        <div class="col">
          <div class="text-h5 text-weight-bold">{{ categoria.nome }}</div>
          <div class="text-body2 text-grey-8">Toque no serviço que você precisa.</div>
        </div>
      </div>

      <section v-for="g in categoria.grupos" :key="g.uuid" class="grupo q-mb-lg">
        <div class="row items-center no-wrap text-subtitle1 text-weight-bold q-mb-sm">
          <q-icon :name="g.icone || categoria.icone || 'build'" color="primary" size="22px" class="q-mr-sm" />
          {{ g.nome }}
        </div>
        <div class="chips">
          <q-chip
            v-for="s in g.servicos"
            :key="s.uuid"
            clickable
            outline
            color="primary"
            size="md"
            class="servico"
            :icon="s.icone || g.icone || categoria.icone || 'build'"
            :aria-label="`Pedir ${s.nome}`"
            @click="pedirServico(router, s.uuid)"
          >
            {{ s.nome }}
          </q-chip>
        </div>
      </section>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { categoriaHttp } from "src/@modules/servicos/categoria.http";
import type { CategoriaPublica } from "src/@modules/servicos/categoria.http";
import { pedirServico } from "src/@modules/servicos/pedirServico";
import { destino } from "src/@modules/sessao/destino";

const props = defineProps<{ categoriaUuid: string }>();

const router = useRouter();
const categorias = ref<CategoriaPublica[]>([]);
const carregando = ref(true);
const erro = ref(false);

const categoria = computed(() => categorias.value.find((c) => c.uuid === props.categoriaUuid) ?? null);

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

/** Veio da vitrine: volta para ela; abriu o link direto: vai para a vitrine. */
function voltar() {
  if (window.history.state?.back) router.back();
  else void router.push({ name: "vitrine" });
}

onMounted(() => {
  destino.limpar();
  void carregar();
});
</script>

<style scoped>
.vitrine-categoria {
  max-width: 900px;
  margin: 0 auto;
  padding: 12px 16px 40px;
}
.capa {
  overflow: hidden;
  border-radius: 14px;
}
.sem-imagem {
  background: color-mix(in srgb, var(--q-primary) 10%, white);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.servico {
  margin: 0;
  font-size: 15px;
  padding: 18px 14px;
  border-radius: 20px;
}
</style>
