<template>
  <q-card flat bordered>
    <q-card-section>
      <div class="row items-center q-mb-sm">
        <p class="text-subtitle1 text-weight-bold q-ma-none col">Documentos</p>
        <q-btn
          unelevated
          dense
          no-caps
          color="primary"
          icon="add"
          label="Novo documento"
          @click="incluirAberto = true"
        />
      </div>
      <p v-if="!documentos.length" class="text-grey-6 q-ma-none">Nenhum documento cadastrado.</p>
      <q-list v-else separator dense>
        <q-item v-for="d in documentos" :key="d.uuid">
          <q-item-section>
            <q-item-label>{{ d.nome }}</q-item-label>
            <q-item-label caption>
              {{ d.validade ? `validade ${formatarData(d.validade)}` : "sem validade" }}
            </q-item-label>
          </q-item-section>
          <q-item-section side>
            <q-badge :color="corSituacaoDocumento(d.situacao)" :label="textoSituacaoDocumento(d)" />
          </q-item-section>
          <q-item-section side>
            <div class="row no-wrap">
              <q-btn flat dense no-caps color="primary" label="Abrir" @click="abrir(d)" />
              <q-btn
                flat
                dense
                no-caps
                color="primary"
                label="Nova versão"
                @click="novaVersao = d"
              />
              <q-btn
                flat
                dense
                no-caps
                color="grey-8"
                label="Detalhe"
                @click="detalheUuid = d.uuid"
              />
            </div>
          </q-item-section>
        </q-item>
      </q-list>
      <q-btn
        v-if="total > documentos.length"
        flat
        dense
        no-caps
        color="primary"
        class="q-mt-sm"
        :label="`Ver todos (${total})`"
        :to="{ name: 'imoveis.documentos', query: queryTodos }"
      />
    </q-card-section>

    <documento-incluir-dialog
      v-model="incluirAberto"
      :imovel-uuid="imovelUuid"
      :pessoa-uuid="pessoaUuid"
      :contrato-uuid="contratoUuid"
      @incluido="carregar"
    />
    <documento-versao-dialog
      v-if="novaVersao"
      :model-value="true"
      :documento="novaVersao"
      @update:model-value="novaVersao = null"
      @enviado="carregar"
    />
    <documento-detalhe-dialog
      v-if="detalheUuid"
      :model-value="true"
      :uuid="detalheUuid"
      @update:model-value="detalheUuid = null"
      @alterado="carregar"
      @excluido="carregar"
    />
  </q-card>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, ref, watch } from "vue";
import type { Documento } from "src/@modules/imoveis/documento.http";
import DocumentoDetalheDialog from "src/pages/imoveis/documentoDetalheDialog.vue";
import DocumentoIncluirDialog from "src/pages/imoveis/documentoIncluirDialog.vue";
import DocumentoVersaoDialog from "src/pages/imoveis/documentoVersaoDialog.vue";
import {
  ImoveisService,
  corSituacaoDocumento,
  formatarData,
  textoSituacaoDocumento,
} from "src/pages/imoveis/imoveis.service";

const LIMITE = 20;

export default defineComponent({
  name: "DocumentosDoVinculo",
  components: { DocumentoIncluirDialog, DocumentoVersaoDialog, DocumentoDetalheDialog },
  props: {
    imovelUuid: { type: String, default: undefined },
    pessoaUuid: { type: String, default: undefined },
    contratoUuid: { type: String, default: undefined },
  },
  setup(props) {
    const $service = new ImoveisService();
    const documentos = ref<Documento[]>([]);
    const total = ref(0);
    const incluirAberto = ref(false);
    const novaVersao = ref<Documento | null>(null);
    const detalheUuid = ref<string | null>(null);

    const queryTodos = computed(() => {
      const query: Record<string, string> = {};
      if (props.imovelUuid) query.imovelUuid = props.imovelUuid;
      else if (props.pessoaUuid) query.pessoaUuid = props.pessoaUuid;
      else if (props.contratoUuid) query.contratoUuid = props.contratoUuid;
      return query;
    });

    async function carregar() {
      if (!props.imovelUuid && !props.pessoaUuid && !props.contratoUuid) return;
      const r = await $service.listarDocumentos({
        imovelUuid: props.imovelUuid,
        pessoaUuid: props.imovelUuid ? undefined : props.pessoaUuid,
        contratoUuid: props.imovelUuid || props.pessoaUuid ? undefined : props.contratoUuid,
        pagina: 1,
        porPagina: LIMITE,
      });
      if (r) {
        documentos.value = r.itens;
        total.value = r.total;
      }
    }

    function abrir(doc: Documento) {
      void $service.abrirVersaoDocumento(doc.uuid, doc.versaoAtualUuid);
    }

    watch(
      () => [props.imovelUuid, props.pessoaUuid, props.contratoUuid],
      () => void carregar(),
    );
    onMounted(() => void carregar());

    return {
      documentos,
      total,
      incluirAberto,
      novaVersao,
      detalheUuid,
      queryTodos,
      carregar,
      abrir,
      corSituacaoDocumento,
      textoSituacaoDocumento,
      formatarData,
    };
  },
});
</script>
