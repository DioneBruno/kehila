<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Pedidos</p>
        <p class="text-caption text-grey-6 q-ma-none">Pedidos de serviço feitos pelos clientes</p>
      </div>
    </div>

    <q-card flat bordered class="q-mb-md">
      <q-card-section class="filter-bar">
        <div class="col-12 col-sm-3">
          <q-select v-model="status" dense outlined clearable emit-value map-options label="Status" :options="statusOpcoes" />
        </div>
        <filtro-categoria-servico
          v-model:categoria="categoria"
          v-model:servico="servico"
          :categorias="categoriaOpcoes"
          :servicos="servicoOpcoes"
        />
        <div class="col-12 col-sm-2">
          <q-input v-model="cidadeIbge" dense outlined clearable label="Cidade (IBGE)" debounce="400" />
        </div>
        <div class="col-6 col-sm-2">
          <q-input v-model="de" dense outlined type="date" stack-label label="De" />
        </div>
        <div class="col-6 col-sm-2">
          <q-input v-model="ate" dense outlined type="date" stack-label label="Até" />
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
      no-data-label="Nenhum pedido encontrado"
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
                <div class="table-card__title">{{ props.row.titulo }}</div>
                <div class="text-caption text-muted q-mt-xs">
                  {{ props.row.servico?.nome ?? "-" }} ({{ props.row.categoriaNome ?? "-" }}) · {{ props.row.cidade }}/{{ props.row.uf }}
                </div>
                <div class="text-caption text-muted q-mt-xs">{{ props.row.clienteNome ?? "-" }}</div>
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
import FiltroCategoriaServico from "src/components/servicos/FiltroCategoriaServico.vue";
import { useQuasar } from "quasar";
import { computed, defineComponent, onMounted, reactive, toRefs, watch } from "vue";
import { useRouter } from "vue-router";
import type { PedidoResumo, PedidoStatus } from "src/@modules/servicos/pedido.http";
import {
  PEDIDO_STATUS,
  ServicosService,
  corDe,
  formatarDataHora,
  labelDe,
  opcoesDaArvore,
  type OpcaoCategoria,
  type OpcaoServico,
} from "./servicos.service";

const COLUNAS = [
  { name: "titulo", label: "Título", field: "titulo", align: "left" as const },
  { name: "servico", label: "Serviço", field: (r: PedidoResumo) => r.servico?.nome ?? "-", align: "left" as const },
  { name: "categoria", label: "Categoria", field: "categoriaNome", align: "left" as const },
  { name: "cliente", label: "Cliente", field: "clienteNome", align: "left" as const },
  { name: "cidade", label: "Cidade", field: (r: PedidoResumo) => `${r.cidade}/${r.uf}`, align: "left" as const },
  { name: "criadoEm", label: "Criado em", field: "criadoEm", align: "left" as const, format: formatarDataHora },
  { name: "status", label: "Status", field: "status", align: "left" as const },
];

export default defineComponent({
  name: "PedidoListar",
  components: { FiltroCategoriaServico },
  setup() {
    const $q = useQuasar();
    const $router = useRouter();
    const $service = new ServicosService();
    const modoCartoes = computed(() => $q.screen.lt.md);

    const data = reactive({
      carregando: false,
      itens: [] as PedidoResumo[],
      status: null as PedidoStatus | null,
      categoria: null as string | null,
      servico: null as string | null,
      cidadeIbge: "",
      de: "",
      ate: "",
      categoriaOpcoes: [] as OpcaoCategoria[],
      servicoOpcoes: [] as OpcaoServico[],
      paginacao: { page: 1, rowsPerPage: 20, rowsNumber: 0 },
    });

    async function carregar() {
      data.carregando = true;
      const resultado = await $service.listarPedidos({
        status: data.status ?? undefined,
        categoria: data.categoria ?? undefined,
        servico: data.servico ?? undefined,
        cidadeIbge: data.cidadeIbge?.trim() || undefined,
        de: data.de || undefined,
        ate: data.ate || undefined,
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
      void $router.push({ name: "servicos.pedidos.detalhe", params: { uuid } });
    }

    watch(
      () => [data.status, data.categoria, data.servico, data.cidadeIbge, data.de, data.ate],
      () => {
        data.paginacao.page = 1;
        void carregar();
      },
    );
    onMounted(async () => {
      const opcoes = opcoesDaArvore((await $service.listarCategorias()) ?? []);
      data.categoriaOpcoes = opcoes.categorias;
      data.servicoOpcoes = opcoes.servicos;
      void carregar();
    });

    return {
      ...toRefs(data),
      colunas: COLUNAS,
      modoCartoes,
      statusOpcoes: PEDIDO_STATUS.map((s) => ({ label: s.label, value: s.value })),
      aoPaginar,
      abrir,
      corStatus: (s: PedidoStatus) => corDe(PEDIDO_STATUS, s),
      labelStatus: (s: PedidoStatus) => labelDe(PEDIDO_STATUS, s),
    };
  },
});
</script>
