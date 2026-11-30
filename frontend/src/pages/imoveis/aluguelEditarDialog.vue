<template>
  <q-dialog :model-value="modelValue" persistent @update:model-value="fechar">
    <q-card style="width: 420px; max-width: 95vw">
      <q-form greedy @submit.prevent="salvar">
        <q-card-section>
          <p class="text-h6 q-ma-none">Editar lançamento</p>
          <p class="text-caption text-grey-6 q-ma-none">
            {{ aluguel.inquilinoNome }} · {{ aluguel.imovelIdentificacao }} ·
            {{ labelCompetencia(aluguel.competencia) }}
          </p>
        </q-card-section>

        <q-card-section class="q-gutter-md">
          <q-input
            v-model="form.valor"
            label="Valor (R$) *"
            type="number"
            min="0.01"
            step="0.01"
            filled
            :rules="[(v) => (v !== '' && Number(v) > 0) || 'Informe um valor maior que zero']"
            lazy-rules
            no-error-icon
          />
          <q-input
            v-model="form.vencimento"
            label="Vencimento *"
            type="date"
            filled
            stack-label
            :rules="[(v) => !!v || 'Informe o vencimento']"
            lazy-rules
            no-error-icon
          />
          <q-input v-model="form.observacoes" label="Observações" type="textarea" autogrow filled />
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" color="grey-7" @click="fechar(false)" />
          <q-btn unelevated no-caps type="submit" label="Salvar" color="primary" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { defineComponent, reactive, watch, type PropType } from "vue";
import type { Aluguel } from "src/@modules/imoveis/aluguel.http";
import { ImoveisService, labelCompetencia } from "./imoveis.service";

export default defineComponent({
  name: "AluguelEditarDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    aluguel: { type: Object as PropType<Aluguel>, required: true },
  },
  emits: ["update:modelValue", "salvo"],
  setup(props, { emit }) {
    const $service = new ImoveisService();
    const form = reactive({ valor: "", vencimento: "", observacoes: "" });

    watch(
      () => props.modelValue,
      (aberto) => {
        if (!aberto) return;
        form.valor = String(props.aluguel.valor);
        form.vencimento = props.aluguel.vencimento.slice(0, 10);
        form.observacoes = props.aluguel.observacoes ?? "";
      },
      { immediate: true },
    );

    function fechar(valor: boolean) {
      emit("update:modelValue", valor);
    }

    async function salvar() {
      const ok = await $service.alterarAluguel(props.aluguel.uuid, {
        valor: Number(form.valor),
        vencimento: form.vencimento,
        observacoes: form.observacoes.trim() || null,
      });
      if (ok) {
        fechar(false);
        emit("salvo");
      }
    }

    return { form, fechar, salvar, labelCompetencia };
  },
});
</script>
