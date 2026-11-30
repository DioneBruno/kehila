<template>
  <q-dialog :model-value="modelValue" persistent @update:model-value="fechar">
    <q-card style="width: 460px; max-width: 95vw">
      <q-form greedy @submit.prevent="salvar">
        <q-card-section>
          <p class="text-h6 q-ma-none">Nova versão</p>
          <p class="text-caption text-grey-6 q-ma-none">{{ documento.nome }}</p>
        </q-card-section>

        <q-card-section class="q-gutter-md">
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
          <q-input v-model="validade" label="Validade" type="date" filled stack-label clearable />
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
import { defineComponent, ref, watch, type PropType } from "vue";
import { ImoveisService } from "./imoveis.service";

export const TAMANHO_MAXIMO = 10 * 1024 * 1024;

export default defineComponent({
  name: "DocumentoVersaoDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    documento: {
      type: Object as PropType<{ uuid: string; nome: string; validade: string | null }>,
      required: true,
    },
  },
  emits: ["update:modelValue", "enviado"],
  setup(props, { emit }) {
    const $q = useQuasar();
    const $service = new ImoveisService();
    const arquivo = ref<File | null>(null);
    const validade = ref<string | null>(null);

    watch(
      () => props.modelValue,
      (aberto) => {
        if (aberto) {
          arquivo.value = null;
          validade.value = null;
        }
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
      const r = await $service.enviarVersaoDocumento(
        props.documento.uuid,
        arquivo.value,
        validade.value || null,
      );
      if (r) {
        fechar(false);
        emit("enviado");
      }
    }

    return { arquivo, validade, TAMANHO_MAXIMO, fechar, salvar, aoRejeitar };
  },
});
</script>
