<template>
  <q-dialog :model-value="modelValue" persistent @update:model-value="fechar">
    <q-card style="width: 400px; max-width: 95vw">
      <q-form greedy @submit.prevent="gerar">
        <q-card-section>
          <p class="text-h6 q-ma-none">Gerar lançamentos</p>
          <p class="text-caption text-grey-6 q-ma-none">
            Cria os aluguéis dos contratos vigentes que vencem no mês escolhido.
          </p>
        </q-card-section>

        <q-card-section class="q-gutter-md">
          <q-input
            v-model="mes"
            label="Mês de vencimento *"
            mask="####-##"
            placeholder="AAAA-MM"
            filled
            stack-label
            :rules="[(v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v) || 'Informe o mês como AAAA-MM']"
            lazy-rules
            no-error-icon
          />
          <q-banner v-if="resultado" rounded class="bg-grey-2 text-grey-9">
            {{ resultado.criados }} criado(s), {{ resultado.existentes }} já existiam
          </q-banner>
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat no-caps :label="resultado ? 'Fechar' : 'Cancelar'" color="grey-7" @click="fechar(false)" />
          <q-btn
            v-if="!resultado"
            unelevated
            no-caps
            type="submit"
            label="Gerar"
            color="primary"
          />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { defineComponent, ref, watch } from "vue";
import { hoje } from "./contaForm.vue";
import { ImoveisService } from "./imoveis.service";

export default defineComponent({
  name: "AluguelGerarDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    /** Mês de vencimento inicial (AAAA-MM); padrão: mês atual. */
    mesVencimento: { type: String, default: "" },
  },
  emits: ["update:modelValue", "gerado"],
  setup(props, { emit }) {
    const $service = new ImoveisService();
    const mes = ref("");
    const resultado = ref<{ criados: number; existentes: number } | null>(null);

    watch(
      () => props.modelValue,
      (aberto) => {
        if (!aberto) return;
        mes.value = props.mesVencimento.slice(0, 7) || hoje().slice(0, 7);
        resultado.value = null;
      },
      { immediate: true },
    );

    function fechar(valor: boolean) {
      emit("update:modelValue", valor);
    }

    async function gerar() {
      const r = await $service.gerarAlugueis(mes.value);
      if (r) {
        resultado.value = r;
        emit("gerado", r);
      }
    }

    return { mes, resultado, fechar, gerar };
  },
});
</script>
