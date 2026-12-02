<template>
  <q-dialog :model-value="modelValue" persistent @update:model-value="fechar">
    <q-card style="width: 520px; max-width: 95vw">
      <q-form greedy @submit.prevent="salvar">
        <q-card-section>
          <p class="text-h6 q-ma-none">Novo documento</p>
        </q-card-section>

        <q-card-section class="q-gutter-md">
          <template v-if="!donoFixo">
            <q-btn-toggle
              v-model="form.donoTipo"
              unelevated
              no-caps
              toggle-color="primary"
              :options="[
                { label: 'Imóvel', value: 'imovel' },
                { label: 'Pessoa', value: 'pessoa' },
                { label: 'Contrato', value: 'contrato' },
              ]"
            />
            <q-select
              v-if="form.donoTipo === 'imovel'"
              v-model="form.imovelUuid"
              label="Imóvel *"
              filled
              use-input
              input-debounce="300"
              emit-value
              map-options
              :options="imoveis.opcoes.value"
              :rules="[(v) => !!v || 'Selecione o imóvel']"
              lazy-rules
              no-error-icon
              @filter="imoveis.filtrar"
            />
            <q-select
              v-else-if="form.donoTipo === 'contrato'"
              v-model="form.contratoUuid"
              label="Contrato *"
              filled
              use-input
              input-debounce="300"
              emit-value
              map-options
              :options="contratos.opcoes.value"
              :rules="[(v) => !!v || 'Selecione o contrato']"
              lazy-rules
              no-error-icon
              @filter="contratos.filtrar"
            />
            <q-select
              v-else
              v-model="form.pessoaUuid"
              label="Pessoa *"
              filled
              use-input
              input-debounce="300"
              emit-value
              map-options
              :options="pessoas.opcoes.value"
              :rules="[(v) => !!v || 'Selecione a pessoa']"
              lazy-rules
              no-error-icon
              @filter="pessoas.filtrar"
            />
          </template>

          <q-select
            v-model="form.nome"
            label="Nome do documento *"
            filled
            use-input
            hide-selected
            fill-input
            new-value-mode="add-unique"
            input-debounce="0"
            :options="nomesFiltrados"
            :rules="[(v) => !!(v && String(v).trim()) || 'Informe o nome']"
            lazy-rules
            no-error-icon
            @filter="filtrarNomes"
            @input-value="(v: string) => (form.nome = v)"
          />
          <q-input
            v-model="form.validade"
            label="Validade"
            type="date"
            filled
            stack-label
            clearable
          />
          <q-input v-model="form.observacoes" label="Observações" type="textarea" autogrow filled />
          <q-file
            v-model="arquivo"
            label="Arquivo *"
            filled
            accept=".pdf,.png,.jpg,.jpeg"
            :max-file-size="TAMANHO_MAXIMO"
            hint="PDF, PNG ou JPG, até 10 MB"
            :rules="[(v) => !!v || 'Selecione o arquivo']"
            lazy-rules
            no-error-icon
            @rejected="aoRejeitar"
          >
            <template v-slot:prepend><q-icon name="attach_file" /></template>
          </q-file>
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" color="grey-7" @click="fechar(false)" />
          <q-btn unelevated no-caps type="submit" label="Enviar" color="primary" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { useQuasar } from "quasar";
import { computed, defineComponent, reactive, ref, watch } from "vue";
import { criarBusca } from "./contratoForm.vue";
import { TAMANHO_MAXIMO } from "./documentoVersaoDialog.vue";
import { ImoveisService, rotuloContrato } from "./imoveis.service";

export default defineComponent({
  name: "DocumentoIncluirDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    /** Quando vier, o dono é fixo e some a escolha de imóvel/pessoa/contrato. */
    imovelUuid: { type: String, default: undefined },
    pessoaUuid: { type: String, default: undefined },
    contratoUuid: { type: String, default: undefined },
  },
  emits: ["update:modelValue", "incluido"],
  setup(props, { emit }) {
    const $q = useQuasar();
    const $service = new ImoveisService();
    const donoFixo = computed(
      () => !!props.imovelUuid || !!props.pessoaUuid || !!props.contratoUuid,
    );

    const form = reactive({
      donoTipo: "imovel",
      imovelUuid: null as string | null,
      pessoaUuid: null as string | null,
      contratoUuid: null as string | null,
      nome: "",
      validade: null as string | null,
      observacoes: "",
    });
    const arquivo = ref<File | null>(null);

    const imoveis = criarBusca(
      async (busca) => {
        const r = await $service.listarImoveis({ busca: busca || undefined, porPagina: 30 });
        return (r?.itens ?? []).map((i) => ({ value: i.uuid, label: i.identificacao }));
      },
      () => null,
    );
    // Qualquer pessoa, de qualquer papel.
    const pessoas = criarBusca(
      async (busca) => {
        const r = await $service.listarPessoas({ busca: busca || undefined, porPagina: 30 });
        return (r?.itens ?? []).map((p) => ({ value: p.uuid, label: p.nome }));
      },
      () => null,
    );

    // Qualquer status: contrato encerrado também recebe documentos.
    const contratos = criarBusca(
      async (busca) => {
        const r = await $service.listarContratos({ busca: busca || undefined, porPagina: 30 });
        return (r?.itens ?? []).map((c) => ({ value: c.uuid, label: rotuloContrato(c) }));
      },
      () => null,
    );

    const nomes = ref<string[]>([]);
    const nomesFiltrados = ref<string[]>([]);
    function filtrarNomes(texto: string, update: (fn: () => void) => void) {
      update(() => {
        const t = texto.trim().toLowerCase();
        nomesFiltrados.value = nomes.value.filter((n) => n.toLowerCase().includes(t));
      });
    }

    watch(
      () => props.modelValue,
      (aberto) => {
        if (!aberto) return;
        form.donoTipo = props.contratoUuid ? "contrato" : props.pessoaUuid ? "pessoa" : "imovel";
        form.imovelUuid = props.imovelUuid ?? null;
        form.pessoaUuid = props.pessoaUuid ?? null;
        form.contratoUuid = props.contratoUuid ?? null;
        form.nome = "";
        form.validade = null;
        form.observacoes = "";
        arquivo.value = null;
        void $service.nomesDocumentos().then((lista) => {
          nomes.value = lista ?? [];
          nomesFiltrados.value = nomes.value;
        });
      },
      { immediate: true },
    );

    watch(
      () => form.donoTipo,
      (tipo) => {
        if (donoFixo.value) return;
        if (tipo !== "imovel") form.imovelUuid = null;
        if (tipo !== "pessoa") form.pessoaUuid = null;
        if (tipo !== "contrato") form.contratoUuid = null;
      },
    );

    function fechar(valor: boolean) {
      emit("update:modelValue", valor);
    }

    function aoRejeitar() {
      $q.notify({
        type: "negative",
        message: "Arquivo inválido: use PDF, PNG ou JPG de até 10 MB",
      });
    }

    async function salvar() {
      if (!arquivo.value) return;
      const r = await $service.incluirDocumento(
        {
          nome: form.nome.trim(),
          imovelUuid: form.donoTipo === "imovel" ? form.imovelUuid : null,
          pessoaUuid: form.donoTipo === "pessoa" ? form.pessoaUuid : null,
          contratoUuid: form.donoTipo === "contrato" ? form.contratoUuid : null,
          validade: form.validade || null,
          observacoes: form.observacoes.trim() || null,
        },
        arquivo.value,
      );
      if (r) {
        fechar(false);
        emit("incluido");
      }
    }

    return {
      form,
      arquivo,
      donoFixo,
      imoveis,
      pessoas,
      contratos,
      nomesFiltrados,
      TAMANHO_MAXIMO,
      filtrarNomes,
      fechar,
      salvar,
      aoRejeitar,
    };
  },
});
</script>
