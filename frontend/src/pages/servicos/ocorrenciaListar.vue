<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Ocorrências</p>
        <p class="text-caption text-grey-6 q-ma-none">Serviços marcados como não realizados</p>
      </div>
    </div>

    <q-card flat bordered class="q-mb-md">
      <q-card-section class="filter-bar">
        <div class="col-12 col-sm-3">
          <q-select v-model="status" dense outlined clearable emit-value map-options label="Status" :options="statusOpcoes" />
        </div>
      </q-card-section>
    </q-card>

    <q-table
      v-model:pagination="paginacao"
      flat
      bordered
      :grid="modoCartoes"
      card-container-class="q-pt-xs table-cards"
      :rows="itens"
      :columns="colunas"
      row-key="uuid"
      :loading="carregando"
      :rows-per-page-options="[10, 20, 50]"
      no-data-label="Nenhuma ocorrência encontrada"
      loading-label="Carregando..."
      rows-per-page-label="Por página"
      class="cursor-pointer"
      @request="aoPaginar"
      @row-click="(_evt, row) => abrir(row.uuid)"
    >
      <template v-slot:body-cell-status="props">
        <q-td :props="props">
          <q-badge :color="corStatus(props.row.status)" :label="labelStatus(props.row.status)" />
        </q-td>
      </template>

      <template v-slot:item="props">
        <div class="col-12 col-sm-6 q-pa-xs">
          <q-card flat bordered v-ripple class="table-card cursor-pointer" @click="abrir(props.row.uuid)">
            <q-card-section class="row no-wrap items-start q-gutter-x-sm">
              <div class="col" style="min-width: 0">
                <div class="table-card__title">{{ props.row.pedido.titulo ?? "-" }}</div>
                <div class="text-caption text-muted q-mt-xs">
                  {{ props.row.clienteNome ?? "-" }} · {{ props.row.prestadorNome ?? "-" }}
                </div>
                <div class="row q-gutter-xs q-mt-sm">
                  <q-badge :color="corStatus(props.row.status)" :label="labelStatus(props.row.status)" />
                </div>
              </div>
              <q-icon name="chevron_right" size="sm" color="grey-5" />
            </q-card-section>
          </q-card>
        </div>
      </template>
    </q-table>
  </q-page>
</template>

<script lang="ts">
import { useQuasar } from "quasar";
import { computed, defineComponent, onMounted, reactive, toRefs, watch } from "vue";
import { useRouter } from "vue-router";
import type { OcorrenciaResumo, OcorrenciaStatus } from "src/@modules/servicos/ocorrencia.http";
import { OCORRENCIA_STATUS, ServicosService, corDe, formatarDataHora, labelDe } from "./servicos.service";

const COLUNAS = [
  { name: "pedido", label: "Pedido", field: (r: OcorrenciaResumo) => r.pedido.titulo ?? "-", align: "left" as const },
  { name: "cliente", label: "Cliente", field: "clienteNome", align: "left" as const },
  { name: "prestador", label: "Prestador", field: "prestadorNome", align: "left" as const },
  { name: "criadaEm", label: "Aberta em", field: "criadaEm", align: "left" as const, format: formatarDataHora },
  { name: "status", label: "Status", field: "status", align: "left" as const },
];

export default defineComponent({
  name: "OcorrenciaListar",
  setup() {
    const $q = useQuasar();
    const $router = useRouter();
    const $service = new ServicosService();
    const modoCartoes = computed(() => $q.screen.lt.md);

    const data = reactive({
      carregando: false,
      itens: [] as OcorrenciaResumo[],
      status: null as OcorrenciaStatus | null,
      paginacao: { page: 1, rowsPerPage: 20, rowsNumber: 0 },
    });

    async function carregar() {
      data.carregando = true;
      const resultado = await $service.listarOcorrencias({
        status: data.status ?? undefined,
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

    function abrir(uuid: string) {
      void $router.push({ name: "servicos.ocorrencias.detalhe", params: { uuid } });
    }

    watch(
      () => data.status,
      () => {
        data.paginacao.page = 1;
        void carregar();
      },
    );
    onMounted(() => void carregar());

    return {
      ...toRefs(data),
      colunas: COLUNAS,
      modoCartoes,
      statusOpcoes: OCORRENCIA_STATUS.map((s) => ({ label: s.label, value: s.value })),
      aoPaginar,
      abrir,
      corStatus: (s: OcorrenciaStatus) => corDe(OCORRENCIA_STATUS, s),
      labelStatus: (s: OcorrenciaStatus) => labelDe(OCORRENCIA_STATUS, s),
    };
  },
});
</script>
