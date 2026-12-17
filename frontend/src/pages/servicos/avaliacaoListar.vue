<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Avaliações</p>
        <p class="text-caption text-grey-6 q-ma-none">Ocultar um comentário não altera a nota</p>
      </div>
    </div>

    <q-table
      v-model:pagination="paginacao"
      flat
      bordered
      :rows="itens"
      :columns="colunas"
      row-key="uuid"
      :loading="carregando"
      :rows-per-page-options="[10, 20, 50]"
      no-data-label="Nenhuma avaliação encontrada"
      loading-label="Carregando..."
      rows-per-page-label="Por página"
      @request="aoPaginar"
    >
      <template v-slot:body-cell-nota="props">
        <q-td :props="props">
          <q-rating :model-value="props.row.nota" readonly size="1.2em" color="amber" :max="5" />
        </q-td>
      </template>
      <template v-slot:body-cell-comentario="props">
        <q-td :props="props" style="white-space: normal; min-width: 220px">
          <span v-if="!props.row.comentario" class="text-grey-6">Sem comentário</span>
          <span v-else :class="{ 'text-grey-6 text-strike': props.row.comentarioOculto }">
            {{ props.row.comentario }}
          </span>
          <q-badge v-if="props.row.comentarioOculto" color="grey-7" label="Oculto" class="q-ml-sm" />
        </q-td>
      </template>
      <template v-slot:body-cell-acoes="props">
        <q-td :props="props" auto-width>
          <q-btn
            v-if="props.row.comentario"
            flat
            dense
            no-caps
            :color="props.row.comentarioOculto ? 'primary' : 'negative'"
            :icon="props.row.comentarioOculto ? 'visibility' : 'visibility_off'"
            :label="props.row.comentarioOculto ? 'Exibir' : 'Ocultar'"
            @click="alternar(props.row)"
          />
        </q-td>
      </template>
    </q-table>
  </q-page>
</template>

<script lang="ts">
import { defineComponent, onMounted, reactive, toRefs } from "vue";
import type { Avaliacao } from "src/@modules/servicos/avaliacao.http";
import { ServicosService, formatarDataHora } from "./servicos.service";

const COLUNAS = [
  { name: "prestador", label: "Prestador", field: (r: Avaliacao) => r.prestador.nome ?? "-", align: "left" as const },
  { name: "cliente", label: "Cliente", field: "clienteNome", align: "left" as const },
  { name: "pedido", label: "Pedido", field: (r: Avaliacao) => r.pedido.titulo ?? "-", align: "left" as const },
  { name: "nota", label: "Nota", field: "nota", align: "left" as const },
  { name: "comentario", label: "Comentário", field: "comentario", align: "left" as const },
  { name: "criadaEm", label: "Data", field: "criadaEm", align: "left" as const, format: formatarDataHora },
  { name: "acoes", label: "", field: "uuid", align: "right" as const },
];

export default defineComponent({
  name: "AvaliacaoListar",
  setup() {
    const $service = new ServicosService();

    const data = reactive({
      carregando: false,
      itens: [] as Avaliacao[],
      paginacao: { page: 1, rowsPerPage: 20, rowsNumber: 0 },
    });

    async function carregar() {
      data.carregando = true;
      const resultado = await $service.listarAvaliacoes({
        pagina: data.paginacao.page,
        porPagina: data.paginacao.rowsPerPage,
      });
      if (resultado) {
        data.itens = resultado.itens;
        data.paginacao.rowsNumber = resultado.total;
      }
      data.carregando = false;
    }

    function aoPaginar(props: { pagination: { page: number; rowsPerPage: number } }) {
      data.paginacao.page = props.pagination.page;
      data.paginacao.rowsPerPage = props.pagination.rowsPerPage;
      void carregar();
    }

    async function alternar(avaliacao: Avaliacao) {
      if (await $service.alternarComentario(avaliacao.uuid, !avaliacao.comentarioOculto)) {
        avaliacao.comentarioOculto = !avaliacao.comentarioOculto;
      }
    }

    onMounted(() => void carregar());

    return { ...toRefs(data), colunas: COLUNAS, aoPaginar, alternar };
  },
});
</script>
