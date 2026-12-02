<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Documentos</p>
        <p class="text-caption text-grey-6 q-ma-none">
          Documentos dos imóveis, das pessoas e dos contratos
        </p>
      </div>
      <div class="col-auto">
        <q-btn
          unelevated
          color="primary"
          icon="add"
          label="Novo documento"
          @click="incluirAberto = true"
        />
      </div>
    </div>

    <q-card flat bordered class="q-mb-md">
      <q-card-section class="row q-col-gutter-sm">
        <div class="col-12 col-sm-6 col-md-3">
          <q-input
            v-model="filtro.busca"
            dense
            outlined
            placeholder="Buscar documento..."
            clearable
            debounce="400"
          >
            <template v-slot:prepend><q-icon name="search" /></template>
          </q-input>
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <q-select
            v-model="filtro.proprietarioUuid"
            label="Proprietário"
            dense
            outlined
            clearable
            use-input
            input-debounce="300"
            emit-value
            map-options
            :options="proprietarios.opcoes.value"
            @filter="proprietarios.filtrar"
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
        <div class="col-12 col-sm-6 col-md-3">
          <q-select
            v-model="filtro.pessoaUuid"
            label="Pessoa"
            dense
            outlined
            clearable
            use-input
            input-debounce="300"
            emit-value
            map-options
            :options="pessoas.opcoes.value"
            @filter="pessoas.filtrar"
          />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <q-select
            v-model="filtro.contratoUuid"
            label="Contrato"
            dense
            outlined
            clearable
            use-input
            input-debounce="300"
            emit-value
            map-options
            :options="contratos.opcoes.value"
            @filter="contratos.filtrar"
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
      </q-card-section>
      <q-card-section v-if="chips.length" class="q-pt-none">
        <q-chip
          v-for="c in chips"
          :key="c.chave"
          removable
          dense
          color="primary"
          text-color="white"
          @remove="filtro[c.chave] = null"
        >
          {{ c.rotulo }}
        </q-chip>
      </q-card-section>
    </q-card>

    <div class="row q-col-gutter-sm q-mb-md">
      <div class="col-12 col-sm-4">
        <q-card
          flat
          bordered
          v-ripple
          class="cursor-pointer"
          :style="filtro.situacao === 'vencido' ? 'outline: 2px solid var(--q-primary)' : undefined"
          @click="filtro.situacao = 'vencido'"
        >
          <q-card-section class="q-py-sm">
            <div class="text-caption text-grey-6">Vencidos</div>
            <div class="text-subtitle1 text-weight-bold" :class="{ 'text-negative': vencidos > 0 }">
              {{ vencidos }}
            </div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-6 col-sm-4">
        <q-card
          flat
          bordered
          v-ripple
          class="cursor-pointer"
          :style="
            filtro.situacao === 'vence_em_breve' ? 'outline: 2px solid var(--q-primary)' : undefined
          "
          @click="filtro.situacao = 'vence_em_breve'"
        >
          <q-card-section class="q-py-sm">
            <div class="text-caption text-grey-6">Vencem em 30 dias</div>
            <div class="text-subtitle1 text-weight-bold">{{ vencendo }}</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-6 col-sm-4">
        <q-card
          flat
          bordered
          v-ripple
          class="cursor-pointer"
          :style="!filtro.situacao ? 'outline: 2px solid var(--q-primary)' : undefined"
          @click="filtro.situacao = null"
        >
          <q-card-section class="q-py-sm">
            <div class="text-caption text-grey-6">Total</div>
            <div class="text-subtitle1 text-weight-bold">{{ totalGeral }}</div>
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
      no-data-label="Nenhum documento encontrado"
      loading-label="Carregando..."
      rows-per-page-label="Por página"
      @request="aoPaginar"
    >
      <template v-slot:body-cell-situacao="props">
        <q-td :props="props">
          <q-badge
            :color="corSituacaoDocumento(props.row.situacao)"
            :label="textoSituacaoDocumento(props.row)"
          />
        </q-td>
      </template>

      <template v-slot:body-cell-acoes="props">
        <q-td :props="props" auto-width>
          <q-btn flat dense no-caps color="primary" label="Abrir" @click="abrir(props.row)" />
          <q-btn
            flat
            dense
            no-caps
            color="primary"
            label="Nova versão"
            @click="novaVersao = props.row"
          />
          <q-btn
            flat
            dense
            no-caps
            color="grey-8"
            label="Detalhe"
            @click="detalheUuid = props.row.uuid"
          />
        </q-td>
      </template>

      <template v-slot:item="props">
        <div class="col-12 col-sm-6 q-pa-xs">
          <q-card flat bordered class="table-card">
            <q-card-section>
              <div class="table-card__title">{{ props.row.nome }}</div>
              <div class="text-caption text-muted q-mt-xs">{{ donoDocumento(props.row) }}</div>
              <div class="text-caption text-muted q-mt-xs">
                Validade: {{ props.row.validade ? formatarData(props.row.validade) : "-" }}
              </div>
              <div class="row q-gutter-xs q-mt-sm">
                <q-badge
                  :color="corSituacaoDocumento(props.row.situacao)"
                  :label="textoSituacaoDocumento(props.row)"
                />
              </div>
            </q-card-section>
            <q-card-actions>
              <q-btn flat dense no-caps color="primary" label="Abrir" @click="abrir(props.row)" />
              <q-btn
                flat
                dense
                no-caps
                color="primary"
                label="Nova versão"
                @click="novaVersao = props.row"
              />
              <q-btn
                flat
                dense
                no-caps
                color="grey-8"
                label="Detalhe"
                @click="detalheUuid = props.row.uuid"
              />
            </q-card-actions>
          </q-card>
        </div>
      </template>
    </q-table>

    <documento-incluir-dialog v-model="incluirAberto" @incluido="recarregar" />
    <documento-versao-dialog
      v-if="novaVersao"
      :model-value="true"
      :documento="novaVersao"
      @update:model-value="novaVersao = null"
      @enviado="recarregar"
    />
    <documento-detalhe-dialog
      v-if="detalheUuid"
      :model-value="true"
      :uuid="detalheUuid"
      @update:model-value="detalheUuid = null"
      @alterado="recarregar"
      @excluido="recarregar"
    />
  </q-page>
</template>

<script lang="ts">
import { useQuasar } from "quasar";
import { computed, defineComponent, onMounted, reactive, toRefs, watch } from "vue";
import { useRoute } from "vue-router";
import type { Documento, DocumentoSituacao } from "src/@modules/imoveis/documento.http";
import { criarBusca } from "./contratoForm.vue";
import DocumentoDetalheDialog from "./documentoDetalheDialog.vue";
import DocumentoIncluirDialog from "./documentoIncluirDialog.vue";
import DocumentoVersaoDialog from "./documentoVersaoDialog.vue";
import {
  DOCUMENTO_SITUACOES,
  ImoveisService,
  corSituacaoDocumento,
  donoDocumento,
  formatarData,
  labelSituacaoDocumento,
  rotuloContrato,
  textoSituacaoDocumento,
} from "./imoveis.service";

const COLUNAS = [
  { name: "nome", label: "Documento", field: "nome", align: "left" as const },
  {
    name: "dono",
    label: "De",
    field: (row: Documento) => donoDocumento(row),
    align: "left" as const,
  },
  {
    name: "validade",
    label: "Validade",
    field: (row: Documento) => (row.validade ? formatarData(row.validade) : "-"),
    align: "left" as const,
  },
  { name: "situacao", label: "Situação", field: "situacao", align: "left" as const },
  { name: "acoes", label: "", field: "uuid", align: "right" as const },
];

const texto = (v: unknown) => (typeof v === "string" && v ? v : null);

export default defineComponent({
  name: "DocumentoListar",
  components: { DocumentoIncluirDialog, DocumentoVersaoDialog, DocumentoDetalheDialog },
  setup() {
    const $q = useQuasar();
    const $route = useRoute();
    const $service = new ImoveisService();
    const modoCartoes = computed(() => $q.screen.lt.md);

    // O painel linka aqui com os filtros na query string.
    const q = $route.query;
    const filtro = reactive({
      busca: texto(q.busca),
      proprietarioUuid: texto(q.proprietarioUuid),
      imovelUuid: texto(q.imovelUuid),
      pessoaUuid: texto(q.pessoaUuid),
      contratoUuid: texto(q.contratoUuid),
      situacao: texto(q.situacao) as DocumentoSituacao | null,
    });

    const data = reactive({
      carregando: false,
      itens: [] as Documento[],
      vencidos: 0,
      vencendo: 0,
      totalGeral: 0,
      paginacao: { page: 1, rowsPerPage: 20, rowsNumber: 0 },
      incluirAberto: false,
      novaVersao: null as Documento | null,
      detalheUuid: null as string | null,
    });

    // Rótulo do que veio pela URL (só existe o uuid) até o usuário buscar de novo.
    const nomesAtuais = reactive({ proprietario: "", imovel: "", pessoa: "", contrato: "" });
    const proprietarios = criarBusca(
      async (busca) => {
        const r = await $service.listarPessoas({
          papel: "proprietario",
          busca: busca || undefined,
          porPagina: 30,
        });
        return (r?.itens ?? []).map((p) => ({ value: p.uuid, label: p.nome }));
      },
      () =>
        filtro.proprietarioUuid
          ? { value: filtro.proprietarioUuid, label: nomesAtuais.proprietario }
          : null,
    );
    const imoveis = criarBusca(
      async (busca) => {
        const r = await $service.listarImoveis({ busca: busca || undefined, porPagina: 30 });
        return (r?.itens ?? []).map((i) => ({ value: i.uuid, label: i.identificacao }));
      },
      () => (filtro.imovelUuid ? { value: filtro.imovelUuid, label: nomesAtuais.imovel } : null),
    );
    const pessoas = criarBusca(
      async (busca) => {
        const r = await $service.listarPessoas({ busca: busca || undefined, porPagina: 30 });
        return (r?.itens ?? []).map((p) => ({ value: p.uuid, label: p.nome }));
      },
      () => (filtro.pessoaUuid ? { value: filtro.pessoaUuid, label: nomesAtuais.pessoa } : null),
    );

    const contratos = criarBusca(
      async (busca) => {
        const r = await $service.listarContratos({ busca: busca || undefined, porPagina: 30 });
        return (r?.itens ?? []).map((c) => ({ value: c.uuid, label: rotuloContrato(c) }));
      },
      () =>
        filtro.contratoUuid ? { value: filtro.contratoUuid, label: nomesAtuais.contrato } : null,
    );

    type ChaveChip =
      | "proprietarioUuid"
      | "imovelUuid"
      | "pessoaUuid"
      | "contratoUuid"
      | "situacao"
      | "busca";
    const chips = computed(() => {
      const lista: { chave: ChaveChip; rotulo: string }[] = [];
      if (filtro.proprietarioUuid)
        lista.push({
          chave: "proprietarioUuid",
          rotulo: `Proprietário: ${proprietarios.rotulo(filtro.proprietarioUuid)}`,
        });
      if (filtro.imovelUuid)
        lista.push({ chave: "imovelUuid", rotulo: `Imóvel: ${imoveis.rotulo(filtro.imovelUuid)}` });
      if (filtro.pessoaUuid)
        lista.push({ chave: "pessoaUuid", rotulo: `Pessoa: ${pessoas.rotulo(filtro.pessoaUuid)}` });
      if (filtro.contratoUuid)
        lista.push({
          chave: "contratoUuid",
          rotulo: `Contrato: ${contratos.rotulo(filtro.contratoUuid)}`,
        });
      if (filtro.situacao)
        lista.push({
          chave: "situacao",
          rotulo: `Situação: ${labelSituacaoDocumento(filtro.situacao)}`,
        });
      if (filtro.busca?.trim())
        lista.push({ chave: "busca", rotulo: `Busca: ${filtro.busca.trim()}` });
      return lista;
    });

    async function carregar() {
      data.carregando = true;
      const base = {
        busca: filtro.busca?.trim() || undefined,
        proprietarioUuid: filtro.proprietarioUuid || undefined,
        imovelUuid: filtro.imovelUuid || undefined,
        pessoaUuid: filtro.pessoaUuid || undefined,
        contratoUuid: filtro.contratoUuid || undefined,
      };
      // Os cards contam sem o filtro de situação (o meta da API segue a situação ativa).
      const [resultado, contagem] = await Promise.all([
        $service.listarDocumentos({
          ...base,
          situacao: filtro.situacao || undefined,
          pagina: data.paginacao.page,
          porPagina: data.paginacao.rowsPerPage,
        }),
        $service.listarDocumentos({ ...base, pagina: 1, porPagina: 1 }),
      ]);
      if (resultado) {
        data.itens = resultado.itens;
        data.paginacao.rowsNumber = resultado.total;
      }
      if (contagem) {
        data.vencidos = contagem.vencidos;
        data.vencendo = contagem.vencendo;
        data.totalGeral = contagem.total;
      }
      data.carregando = false;
    }

    function aoPaginar(props: { pagination: { page: number; rowsPerPage: number } }) {
      data.paginacao.page = props.pagination.page;
      data.paginacao.rowsPerPage = props.pagination.rowsPerPage;
      void carregar();
    }

    function abrir(doc: Documento) {
      void $service.abrirVersaoDocumento(doc.uuid, doc.versaoAtualUuid);
    }

    function recarregar() {
      void carregar();
    }

    // Seguir o link do painel/menu estando já na tela reaplica os filtros da URL.
    watch(
      () => $route.query,
      (novo) => {
        if ($route.name !== "imoveis.documentos") return;
        filtro.busca = texto(novo.busca);
        filtro.proprietarioUuid = texto(novo.proprietarioUuid);
        filtro.imovelUuid = texto(novo.imovelUuid);
        filtro.pessoaUuid = texto(novo.pessoaUuid);
        filtro.contratoUuid = texto(novo.contratoUuid);
        filtro.situacao = texto(novo.situacao) as DocumentoSituacao | null;
        carregarNomesAtuais();
      },
    );

    watch(filtro, () => {
      data.paginacao.page = 1;
      void carregar();
    });

    function carregarNomesAtuais() {
      if (filtro.proprietarioUuid) {
        void $service.buscarPessoa(filtro.proprietarioUuid).then((p) => {
          nomesAtuais.proprietario = p?.nome ?? "";
          proprietarios.garantirAtual();
        });
      }
      if (filtro.pessoaUuid) {
        void $service.buscarPessoa(filtro.pessoaUuid).then((p) => {
          nomesAtuais.pessoa = p?.nome ?? "";
          pessoas.garantirAtual();
        });
      }
      if (filtro.contratoUuid) {
        void $service.buscarContrato(filtro.contratoUuid).then((c) => {
          nomesAtuais.contrato = c ? rotuloContrato(c) : "";
          contratos.garantirAtual();
        });
      }
      if (filtro.imovelUuid) {
        void $service.buscarImovel(filtro.imovelUuid).then((i) => {
          nomesAtuais.imovel = i?.identificacao ?? "";
          imoveis.garantirAtual();
        });
      }
    }

    onMounted(() => {
      void carregar();
      carregarNomesAtuais();
    });

    return {
      ...toRefs(data),
      filtro,
      chips,
      colunas: COLUNAS,
      situacoes: DOCUMENTO_SITUACOES.map((s) => ({ label: s.label, value: s.value })),
      proprietarios,
      imoveis,
      pessoas,
      contratos,
      modoCartoes,
      aoPaginar,
      abrir,
      recarregar,
      donoDocumento,
      corSituacaoDocumento,
      textoSituacaoDocumento,
      formatarData,
    };
  },
});
</script>
