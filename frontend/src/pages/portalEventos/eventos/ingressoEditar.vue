<template>
  <q-dialog :model-value="!!ingresso" persistent @update:model-value="$emit('fechar')">
    <q-card v-if="ingresso" style="max-width: 720px; width: 100%">
      <q-card-section class="row items-center">
        <div>
          <div class="text-h6">Editar ingresso</div>
          <div class="text-caption text-grey-7">{{ ingresso.tipoIngressoNome }}</div>
        </div>
        <q-space />
        <q-btn flat round dense icon="close" aria-label="Fechar" v-close-popup />
      </q-card-section>
      <q-separator />
      <q-card-section>
        <q-form greedy class="row q-col-gutter-md" @submit.prevent="salvar">
          <div class="col-12 col-sm-8">
            <q-input
              v-model="form.pessoaNome"
              outlined
              dense
              label="Nome completo"
              :rules="obrigatorio"
              lazy-rules
              hide-bottom-space
            />
          </div>
          <div class="col-12 col-sm-4">
            <q-input
              v-model="form.pessoaDocumento"
              outlined
              dense
              unmasked-value
              mask="###.###.###-##"
              label="CPF"
              :rules="obrigatorio"
              lazy-rules
              hide-bottom-space
            />
          </div>
          <div class="col-12 col-sm-6">
            <q-input v-model="form.pessoaEmail" outlined dense type="email" label="E-mail" />
          </div>
          <div class="col-12 col-sm-6">
            <q-input
              v-model="form.pessoaTelefone"
              outlined
              dense
              unmasked-value
              mask="(##) #####-####"
              label="Telefone"
            />
          </div>
          <div class="col-12 col-sm-4">
            <q-select
              v-model="form.pessoaPais"
              outlined
              dense
              emit-value
              map-options
              label="País"
              :options="paises"
            />
          </div>
          <div class="col-12 col-sm-3">
            <q-select v-model="form.pessoaUf" outlined dense label="UF" :options="ufs" />
          </div>
          <div class="col-12 col-sm-5">
            <q-input v-model="form.pessoaCidade" outlined dense label="Cidade" />
          </div>
          <div class="col-12 col-sm-4">
            <q-input
              v-model="form.formData.dataNascimento"
              outlined
              dense
              stack-label
              type="date"
              label="Nascimento"
            />
          </div>
          <div class="col-12 col-sm-8">
            <q-select
              v-model="form.formData.distrito"
              outlined
              dense
              label="Distrito"
              :options="distritos"
            />
          </div>
          <div class="col-12">
            <div class="text-grey-8 q-mb-xs">
              Tem alguma deficiência, necessidade específica ou restrição alimentar?
            </div>
            <q-btn-toggle
              v-model="form.formData.temDeficienciaOuRestricao"
              dense
              no-caps
              unelevated
              :options="[
                { label: 'Não', value: 'nao' },
                { label: 'Sim', value: 'sim' },
              ]"
              color="grey-3"
              text-color="grey-8"
              toggle-color="primary"
              toggle-text-color="white"
            />
          </div>
          <div v-if="form.formData.temDeficienciaOuRestricao === 'sim'" class="col-12">
            <q-input
              v-model="form.formData.deficienciaOuRestricaoDescricao"
              outlined
              dense
              autogrow
              label="Descrição"
              :rules="obrigatorio"
              lazy-rules
              hide-bottom-space
            />
          </div>
          <div class="col-12 row justify-end q-gutter-sm form-actions">
            <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
            <q-btn unelevated type="submit" label="Salvar" color="primary" />
          </div>
        </q-form>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { defineComponent, reactive, toRefs, watch } from "vue";
import { DISTRITOS, PAISES, UFS } from "../pedido/ingressoOpcoes";
import { PedidoDetalheService } from "./pedidoDetalhe.service";

const CAMPOS = [
  "pessoaNome",
  "pessoaDocumento",
  "pessoaEmail",
  "pessoaTelefone",
  "pessoaPais",
  "pessoaUf",
  "pessoaCidade",
];

export default defineComponent({
  name: "PortalEventosIngressoEditar",
  props: {
    pedidoUuid: { type: String, required: true },
    /** Ingresso em edição; null mantém o diálogo fechado. */
    ingresso: { type: Object, default: null },
  },
  emits: ["fechar", "salvo"],
  setup(props, { emit }) {
    const $service = new PedidoDetalheService();
    const data = reactive({ form: { formData: {} } as any });

    // Edita uma cópia: cancelar não altera o que está na tela.
    watch(
      () => props.ingresso,
      (ingresso) => {
        if (!ingresso) return;
        data.form = {
          ...Object.fromEntries(CAMPOS.map((campo) => [campo, ingresso[campo] ?? ""])),
          formData: { ...(ingresso.formData ?? {}) },
        };
      },
      { immediate: true },
    );

    async function salvar() {
      const salvou = await $service.editarIngresso({
        ...data.form,
        pedidoUuid: props.pedidoUuid,
        ingressoUuid: props.ingresso.uuid,
      });
      if (salvou) emit("salvo");
    }

    return {
      ...toRefs(data),
      paises: PAISES,
      ufs: UFS,
      distritos: DISTRITOS,
      obrigatorio: [(v: string) => !!v || "Obrigatório"],
      salvar,
    };
  },
});
</script>
