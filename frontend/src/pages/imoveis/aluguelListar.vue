<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Aluguéis</p>
        <p class="text-caption text-grey-6 q-ma-none">Lançamentos, baixas e inadimplência</p>
      </div>
      <div class="col-auto">
        <q-btn
          unelevated
          color="primary"
          icon="playlist_add"
          label="Gerar lançamentos do mês"
          @click="gerarAberto = true"
        />
      </div>
    </div>

    <q-tabs v-model="aba" dense align="left" class="text-grey-7" active-color="primary">
      <q-tab name="lancamentos" label="Lançamentos" no-caps />
      <q-tab name="atrasados" label="Em atraso por inquilino" no-caps />
    </q-tabs>
    <q-separator class="q-mb-md" />

    <q-tab-panels v-model="aba" animated keep-alive class="bg-transparent">
      <q-tab-panel name="lancamentos" class="q-pa-none">
        <div v-if="chips.length" class="row q-gutter-xs q-mb-sm">
          <q-chip
            v-for="c in chips"
            :key="c.chave"
            removable
            color="primary"
            text-color="white"
            :label="c.label"
            @remove="removerFiltro(c.chave)"
          />
        </div>

        <q-card flat bordered class="q-mb-md">
          <q-card-section class="row q-col-gutter-sm">
            <div class="col-12 col-sm-6 col-md-3">
              <q-input
                v-model="filtro.competencia"
                label="Competência"
                mask="####-##"
                placeholder="AAAA-MM"
                :rules="[(v) => !v || /^\d{4}-(0[1-9]|1[0-2])$/.test(v) || 'Use AAAA-MM']"
                hide-bottom-space
                dense
                outlined
                stack-label
                clearable
              />
            </div>
            <div class="col-12 col-sm-6 col-md-3">
              <q-select
                v-model="filtro.situacao"
                label="Situação"
                dense
                outlined
                clearable
                emit-value
                map-options
                :options="situacoes"
              />
            </div>
            <div class="col-12 col-sm-6 col-md-3">
              <q-select
                v-model="filtro.inquilinoUuid"
                label="Inquilino"
                dense
                outlined
                clearable
                use-input
                input-debounce="300"
                emit-value
                map-options
                :options="inquilinos.opcoes.value"
                @filter="inquilinos.filtrar"
              />
            </div>
            <div class="col-12 col-sm-6 col-md-3">
              <q-select
                v-model="filtro.imovelUuid"
                label="Imóvel"
                dense
                outlined
                clearable
                use-input
                input-debounce="300"
                emit-value
                map-options
                :options="imoveis.opcoes.value"
                @filter="imoveis.filtrar"
              />
            </div>
          </q-card-section>
        </q-card>

        <div class="row q-col-gutter-sm q-mb-md">
          <div class="col-12 col-sm-4">
            <q-card flat bordered>
              <q-card-section class="q-py-sm">
                <div class="text-caption text-grey-6">Valor dos lançamentos</div>
                <div class="text-subtitle1 text-weight-bold">{{ formatarMoeda(totalValor) }}</div>
              </q-card-section>
            </q-card>
          </div>
          <div class="col-6 col-sm-4">
            <q-card flat bordered>
              <q-card-section class="q-py-sm">
                <div class="text-caption text-grey-6">Em aberto (atualizado)</div>
                <div class="text-subtitle1 text-weight-bold">
                  {{ formatarMoeda(totalAtualizadoEmAberto) }}
                </div>
              </q-card-section>
            </q-card>
          </div>
          <div class="col-6 col-sm-4">
            <q-card flat bordered>
              <q-card-section class="q-py-sm">
                <div class="text-caption text-grey-6">Pago</div>
                <div class="text-subtitle1 text-weight-bold">{{ formatarMoeda(totalPago) }}</div>
              </q-card-section>
            </q-card>
          </div>
        </div>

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
          no-data-label="Nenhum lançamento encontrado"
          loading-label="Carregando..."
          rows-per-page-label="Por página"
          @request="aoPaginar"
        >
          <template v-slot:body-cell-situacao="props">
            <q-td :props="props">
              <q-badge
                :color="corAluguelSituacao(props.row.situacao)"
                :label="textoSituacao(props.row)"
              >
                <q-tooltip v-if="textoPagamento(props.row)">{{
                  textoPagamento(props.row)
                }}</q-tooltip>
              </q-badge>
              <q-badge v-if="seloFinanceiro(props.row)" outline color="primary" class="q-ml-xs">
                {{ seloFinanceiro(props.row) }}
              </q-badge>
            </q-td>
          </template>

          <template v-slot:body-cell-acoes="props">
            <q-td :props="props" auto-width>
              <q-btn
                v-if="props.row.situacao !== 'pago'"
                flat
                dense
                no-caps
                color="primary"
                label="Baixa"
                @click="baixaAlvo = props.row"
              />
              <aluguel-financeiro-acoes compacto :aluguel="props.row" @alterado="recarregar" />
              <q-btn
                v-if="props.row.situacao !== 'pago'"
                flat
                dense
                round
                color="grey-8"
                icon="edit"
                title="Editar"
                @click="editarAlvo = props.row"
              />
              <q-btn
                v-if="props.row.situacao === 'pago' && !props.row.pagoPeloFinanceiro"
                flat
                dense
                no-caps
                color="grey-8"
                icon="undo"
                label="Desfazer baixa"
                @click="desfazerBaixa(props.row)"
              />
              <q-btn
                v-if="ehAdmin && props.row.situacao !== 'pago' && !financeiroAtivo(props.row)"
                flat
                dense
                round
                color="negative"
                icon="delete"
                title="Excluir"
                @click="excluir(props.row)"
              />
            </q-td>
          </template>

          <template v-slot:item="props">
            <div class="col-12 col-sm-6 q-pa-xs">
              <q-card flat bordered class="table-card">
                <q-card-section>
                  <div class="table-card__title">
                    {{ props.row.inquilinoNome }} · {{ props.row.imovelIdentificacao }}
                  </div>
                  <div class="text-caption text-muted q-mt-xs">
                    {{ labelCompetencia(props.row.competencia) }} · vence
                    {{ formatarData(props.row.vencimento) }}
                  </div>
                  <div class="text-caption text-muted q-mt-xs">
                    {{ formatarMoeda(props.row.valor) }}
                    <template v-if="props.row.situacao !== 'pago'">
                      · atualizado {{ formatarMoeda(props.row.valorAtualizado) }}
                    </template>
                  </div>
                  <div class="row q-gutter-xs q-mt-sm">
                    <q-badge
                      :color="corAluguelSituacao(props.row.situacao)"
                      :label="textoSituacao(props.row)"
                    />
                    <q-badge
                      v-if="seloFinanceiro(props.row)"
                      outline
                      color="primary"
                      :label="seloFinanceiro(props.row)"
                    />
                  </div>
                  <div v-if="textoPagamento(props.row)" class="text-caption text-grey-7 q-mt-xs">
                    {{ textoPagamento(props.row) }}
                  </div>
                </q-card-section>
                <q-card-actions>
                  <q-btn
                    v-if="props.row.situacao !== 'pago'"
                    flat
                    dense
                    no-caps
                    color="primary"
                    label="Baixa"
                    @click="baixaAlvo = props.row"
                  />
                  <q-btn
                    v-if="props.row.situacao !== 'pago'"
                    flat
                    dense
                    no-caps
                    color="grey-8"
                    label="Editar"
                    @click="editarAlvo = props.row"
                  />
                  <q-btn
                    v-if="props.row.situacao === 'pago' && !props.row.pagoPeloFinanceiro"
                    flat
                    dense
                    no-caps
                    color="grey-8"
                    label="Desfazer baixa"
                    @click="desfazerBaixa(props.row)"
                  />
                  <aluguel-financeiro-acoes :aluguel="props.row" @alterado="recarregar" />
                  <q-btn
                    v-if="ehAdmin && props.row.situacao !== 'pago' && !financeiroAtivo(props.row)"
                    flat
                    dense
                    no-caps
                    color="negative"
                    label="Excluir"
                    @click="excluir(props.row)"
                  />
                </q-card-actions>
              </q-card>
            </div>
          </template>
        </q-table>
      </q-tab-panel>

      <q-tab-panel name="atrasados" class="q-pa-none">
        <q-table
          flat
          bordered
          :rows="atrasados"
          :columns="colunasAtrasados"
          row-key="inquilinoUuid"
          :loading="carregandoAtrasados"
          :pagination="{ rowsPerPage: 0 }"
          hide-pagination
          no-data-label="Nenhum inquilino em atraso"
          loading-label="Carregando..."
          class="cursor-pointer"
          @row-click="(_evt, row) => verLancamentosAtrasados(row.inquilinoUuid)"
        />
      </q-tab-panel>
    </q-tab-panels>

    <aluguel-baixa-dialog
      v-if="baixaAlvo"
      :model-value="true"
      :aluguel="baixaAlvo"
      @update:model-value="baixaAlvo = null"
      @pago="recarregar"
    />
    <aluguel-editar-dialog
      v-if="editarAlvo"
      :model-value="true"
      :aluguel="editarAlvo"
      @update:model-value="editarAlvo = null"
      @salvo="recarregar"
    />
    <aluguel-gerar-dialog v-model="gerarAberto" @gerado="recarregar" />
  </q-page>
</template>

<script lang="ts">
import { useQuasar } from "quasar";
import { computed, defineComponent, onMounted, reactive, toRefs, watch } from "vue";
import { useRoute } from "vue-router";
import TokenDecode from "src/@modules/auth/tokenDecode";
import type {
  Aluguel,
  AluguelSituacao,
  AtrasadoPorInquilino,
} from "src/@modules/imoveis/aluguel.http";
import AluguelBaixaDialog from "./aluguelBaixaDialog.vue";
import AluguelEditarDialog from "./aluguelEditarDialog.vue";
import AluguelFinanceiroAcoes from "./aluguelFinanceiroAcoes.vue";
import AluguelGerarDialog from "./aluguelGerarDialog.vue";
import { criarBusca } from "./contratoForm.vue";
import {
  ALUGUEL_SITUACOES,
  ImoveisService,
  corAluguelSituacao,
  financeiroAtivo,
  formatarData,
  formatarMoeda,
  labelAluguelSituacao,
  labelCompetencia,
  seloFinanceiro,
  textoPagamento,
} from "./imoveis.service";

const COLUNAS = [
  {
    name: "vencimento",
    label: "Venc.",
    field: (row: Aluguel) => formatarData(row.vencimento),
    align: "left" as const,
  },
  {
    name: "competencia",
    label: "Comp.",
    field: (row: Aluguel) => labelCompetencia(row.competencia),
    align: "left" as const,
  },
  { name: "inquilino", label: "Inquilino", field: "inquilinoNome", align: "left" as const },
  { name: "imovel", label: "Imóvel", field: "imovelIdentificacao", align: "left" as const },
  {
    name: "valor",
    label: "Valor",
    field: (row: Aluguel) => formatarMoeda(row.valor),
    align: "right" as const,
  },
  {
    name: "atualizado",
    label: "Atualizado",
    field: (row: Aluguel) => (row.situacao === "pago" ? "-" : formatarMoeda(row.valorAtualizado)),
    align: "right" as const,
  },
  { name: "situacao", label: "Situação", field: "situacao", align: "left" as const },
  { name: "acoes", label: "", field: "uuid", align: "right" as const },
];

const COLUNAS_ATRASADOS = [
  { name: "inquilino", label: "Inquilino", field: "inquilinoNome", align: "left" as const },
  {
    name: "imoveis",
    label: "Imóveis",
    field: (row: AtrasadoPorInquilino) => row.imoveis.join(", "),
    align: "left" as const,
  },
  { name: "quantidade", label: "Lançamentos", field: "quantidade", align: "right" as const },
  {
    name: "somaValor",
    label: "Valor",
    field: (row: AtrasadoPorInquilino) => formatarMoeda(row.somaValor),
    align: "right" as const,
  },
  {
    name: "somaAtualizado",
    label: "Atualizado",
    field: (row: AtrasadoPorInquilino) => formatarMoeda(row.somaAtualizado),
    align: "right" as const,
  },
  {
    name: "maisAntigo",
    label: "Mais antigo",
    field: (row: AtrasadoPorInquilino) => formatarData(row.vencimentoMaisAntigo),
    align: "left" as const,
  },
];

const texto = (v: unknown) => (typeof v === "string" && v ? v : null);

export default defineComponent({
  name: "AluguelListar",
  components: {
    AluguelBaixaDialog,
    AluguelEditarDialog,
    AluguelFinanceiroAcoes,
    AluguelGerarDialog,
  },
  setup() {
    const $q = useQuasar();
    const $route = useRoute();
    const $service = new ImoveisService();
    const modoCartoes = computed(() => $q.screen.lt.md);
    // O DELETE do backend é só para admin.
    const ehAdmin = TokenDecode.execute()?.user?.position === "admin";

    // Painel, contrato e inquilino linkam aqui com filtros na query string.
    const q = $route.query;
    const filtro = reactive({
      competencia: null as string | null,
      situacao: texto(q.situacao) as AluguelSituacao | null,
      contratoUuid: texto(q.contratoUuid),
      inquilinoUuid: texto(q.inquilinoUuid),
      imovelUuid: null as string | null,
    });

    const data = reactive({
      aba: "lancamentos",
      carregando: false,
      itens: [] as Aluguel[],
      totalValor: 0,
      totalPago: 0,
      totalAtualizadoEmAberto: 0,
      paginacao: { page: 1, rowsPerPage: 20, rowsNumber: 0 },
      atrasados: [] as AtrasadoPorInquilino[],
      carregandoAtrasados: false,
      baixaAlvo: null as Aluguel | null,
      editarAlvo: null as Aluguel | null,
      gerarAberto: false,
    });

    // Rótulos do que veio pela URL (só existem os uuids) até o usuário buscar de novo.
    const inquilinoAtual = reactive({ nome: "" });
    const contratoAtual = reactive({ numero: "" });
    const imovelAtual = reactive({ nome: "" });
    // Filtros que vieram pela URL ganham um chip removível.
    const daUrl = reactive({
      situacao: !!filtro.situacao,
      contratoUuid: !!filtro.contratoUuid,
      inquilinoUuid: !!filtro.inquilinoUuid,
    });

    const inquilinos = criarBusca(
      async (busca) => {
        const r = await $service.listarPessoas({
          papel: "inquilino",
          busca: busca || undefined,
          porPagina: 30,
        });
        return (r?.itens ?? []).map((p) => ({ value: p.uuid, label: p.nome }));
      },
      () =>
        filtro.inquilinoUuid ? { value: filtro.inquilinoUuid, label: inquilinoAtual.nome } : null,
    );
    const imoveis = criarBusca(
      async (busca) => {
        const r = await $service.listarImoveis({ busca: busca || undefined, porPagina: 30 });
        return (r?.itens ?? []).map((i) => ({ value: i.uuid, label: i.identificacao }));
      },
      () => (filtro.imovelUuid ? { value: filtro.imovelUuid, label: imovelAtual.nome } : null),
    );

    const chips = computed(() => {
      const lista: { chave: "situacao" | "contratoUuid" | "inquilinoUuid"; label: string }[] = [];
      if (daUrl.situacao && filtro.situacao)
        lista.push({
          chave: "situacao",
          label: `Situação: ${labelAluguelSituacao(filtro.situacao)}`,
        });
      if (daUrl.contratoUuid && filtro.contratoUuid)
        lista.push({
          chave: "contratoUuid",
          label: `Contrato: ${contratoAtual.numero || "..."}`,
        });
      if (daUrl.inquilinoUuid && filtro.inquilinoUuid)
        lista.push({
          chave: "inquilinoUuid",
          label: `Inquilino: ${inquilinoAtual.nome || "..."}`,
        });
      return lista;
    });

    function removerFiltro(chave: "situacao" | "contratoUuid" | "inquilinoUuid") {
      filtro[chave] = null;
      daUrl[chave] = false;
    }

    async function carregar() {
      data.carregando = true;
      const resultado = await $service.listarAlugueis({
        competencia: filtro.competencia || undefined,
        situacao: filtro.situacao || undefined,
        contratoUuid: filtro.contratoUuid || undefined,
        inquilinoUuid: filtro.inquilinoUuid || undefined,
        imovelUuid: filtro.imovelUuid || undefined,
        pagina: data.paginacao.page,
        porPagina: data.paginacao.rowsPerPage,
      });
      if (resultado) {
        data.itens = resultado.itens;
        data.totalValor = resultado.meta?.totalValor ?? 0;
        data.totalPago = resultado.meta?.totalPago ?? 0;
        data.totalAtualizadoEmAberto = resultado.meta?.totalAtualizadoEmAberto ?? 0;
        data.paginacao.rowsNumber = resultado.total;
      }
      data.carregando = false;
    }

    async function carregarAtrasados() {
      data.carregandoAtrasados = true;
      const resultado = await $service.listarAlugueisAtrasados();
      if (resultado) data.atrasados = resultado;
      data.carregandoAtrasados = false;
    }

    function recarregar() {
      void carregar();
      void carregarAtrasados();
    }

    function aoPaginar(props: { pagination: { page: number; rowsPerPage: number } }) {
      data.paginacao.page = props.pagination.page;
      data.paginacao.rowsPerPage = props.pagination.rowsPerPage;
      void carregar();
    }

    function verLancamentosAtrasados(inquilinoUuid: string) {
      inquilinoAtual.nome =
        data.atrasados.find((a) => a.inquilinoUuid === inquilinoUuid)?.inquilinoNome ?? "";
      filtro.inquilinoUuid = inquilinoUuid;
      filtro.situacao = "atrasado";
      inquilinos.garantirAtual();
      data.aba = "lancamentos";
    }

    async function desfazerBaixa(a: Aluguel) {
      if (await $service.desfazerPagamentoAluguel(a.uuid)) recarregar();
    }

    async function excluir(a: Aluguel) {
      if (await $service.deletarAluguel(a.uuid)) recarregar();
    }

    function textoSituacao(a: Aluguel) {
      if (a.situacao === "atrasado") return `Atrasado ${a.diasAtraso}d`;
      if (a.situacao === "pago") return `Pago ${formatarData(a.pagoEm).slice(0, 5)}`;
      return labelAluguelSituacao(a.situacao);
    }

    watch(filtro, () => {
      // Competência pela metade (ainda digitando) não consulta.
      if (filtro.competencia && !/^\d{4}-(0[1-9]|1[0-2])$/.test(filtro.competencia)) return;
      data.paginacao.page = 1;
      void carregar();
    });

    onMounted(() => {
      recarregar();
      if (filtro.inquilinoUuid) {
        void $service.buscarPessoa(filtro.inquilinoUuid).then((p) => {
          inquilinoAtual.nome = p?.nome ?? "";
          inquilinos.garantirAtual();
        });
      }
      if (filtro.contratoUuid) {
        void $service.buscarContrato(filtro.contratoUuid).then((c) => {
          contratoAtual.numero = c?.numero ?? "";
        });
      }
    });

    return {
      ...toRefs(data),
      filtro,
      chips,
      colunas: COLUNAS,
      colunasAtrasados: COLUNAS_ATRASADOS,
      situacoes: ALUGUEL_SITUACOES.map((s) => ({ label: s.label, value: s.value })),
      inquilinos,
      imoveis,
      modoCartoes,
      ehAdmin,
      aoPaginar,
      recarregar,
      removerFiltro,
      verLancamentosAtrasados,
      desfazerBaixa,
      excluir,
      textoSituacao,
      textoPagamento,
      seloFinanceiro,
      financeiroAtivo,
      corAluguelSituacao,
      labelCompetencia,
      formatarData,
      formatarMoeda,
    };
  },
});
</script>
