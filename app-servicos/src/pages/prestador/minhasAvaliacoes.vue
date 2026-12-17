<template>
  <q-page class="pagina">
    <div class="row items-center q-mb-md">
      <q-btn flat round icon="arrow_back" aria-label="Voltar" :to="{ name: 'perfil' }" />
      <div class="text-h6">Minhas avaliações</div>
    </div>

    <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>

    <template v-else>
      <q-card flat bordered class="q-mb-md">
        <q-card-section class="row items-center">
          <q-icon name="star" color="amber-8" size="36px" class="q-mr-sm" />
          <div>
            <div class="text-h5">{{ formatarNota(notaMedia) }}</div>
            <div class="text-grey-7">{{ total }} {{ total === 1 ? "avaliação" : "avaliações" }}</div>
          </div>
        </q-card-section>
      </q-card>

      <div v-if="!avaliacoes.length" class="text-center text-grey-7 q-pa-lg">Você ainda não recebeu avaliações.</div>

      <q-list v-else separator bordered class="bg-white rounded-borders">
        <q-item v-for="a in avaliacoes" :key="a.uuid">
          <q-item-section>
            <q-item-label>
              <q-rating :model-value="a.nota" readonly size="18px" color="amber-8" icon="star_border" icon-selected="star" />
              <span class="text-caption text-grey-7 q-ml-sm">{{ formatarData(a.criadaEm) }}</span>
            </q-item-label>
            <q-item-label v-if="a.pedidoTitulo" caption>{{ a.pedidoTitulo }}</q-item-label>
            <q-item-label v-if="a.comentarioOculto" class="text-grey-7 text-italic">Comentário ocultado pela empresa</q-item-label>
            <q-item-label v-else-if="a.comentario" style="white-space: pre-wrap; word-break: break-word">{{ a.comentario }}</q-item-label>
          </q-item-section>
        </q-item>
      </q-list>

      <div v-if="avaliacoes.length < total" class="text-center q-mt-md">
        <q-btn flat no-caps color="primary" label="Ver mais" :loading="carregandoMais" @click="carregarMais" />
      </div>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { formatarData, formatarNota } from "src/@modules/servicos/formatar";
import { prestadorHttp } from "src/@modules/servicos/prestador.http";
import type { AvaliacaoRecebida } from "src/@modules/servicos/prestador.http";

const avaliacoes = ref<AvaliacaoRecebida[]>([]);
const total = ref(0);
const notaMedia = ref<number | null>(null);
const pagina = ref(1);
const carregando = ref(true);
const carregandoMais = ref(false);

async function carregarMais() {
  carregandoMais.value = true;
  try {
    const r = await prestadorHttp.avaliacoes(pagina.value + 1);
    pagina.value += 1;
    avaliacoes.value.push(...r.data);
    total.value = r.meta.total;
  } catch {
    // o erro já foi mostrado
  } finally {
    carregandoMais.value = false;
  }
}

onMounted(async () => {
  try {
    const r = await prestadorHttp.avaliacoes(1);
    avaliacoes.value = r.data;
    total.value = r.meta.total;
    notaMedia.value = r.meta.notaMedia;
  } catch {
    // o erro já foi mostrado
  } finally {
    carregando.value = false;
  }
});
</script>
