<template>
  <q-dialog :model-value="modelValue" persistent @update:model-value="fechar">
    <q-card style="width: 440px; max-width: 95vw">
      <q-form greedy @submit.prevent="salvar">
        <q-card-section>
          <p class="text-h6 q-ma-none">Baixa do aluguel</p>
          <p class="text-caption text-grey-6 q-ma-none">
            {{ aluguel.inquilinoNome }} · {{ aluguel.imovelIdentificacao }} ·
            {{ labelCompetencia(aluguel.competencia) }}
          </p>
        </q-card-section>

        <q-card-section class="q-gutter-md">
          <q-input
            :model-value="form.pagoEm"
            label="Pago em *"
            type="date"
            filled
            stack-label
            :max="hoje()"
            :rules="[(v) => !!v || 'A data do pagamento é obrigatória']"
            lazy-rules
            no-error-icon
            @update:model-value="aoMudarData"
          />

          <div class="row items-center">
            <div class="col text-grey-8">Aluguel</div>
            <div class="col-auto text-weight-medium">{{ formatarMoeda(aluguel.valor) }}</div>
          </div>
          <q-input
            v-model="form.multaValor"
            :label="`Multa (${aluguel.multaAtrasoPct}%) (R$)`"
            type="number"
            min="0"
            step="0.01"
            filled
            :rules="regraValor"
            lazy-rules
            no-error-icon
          />
          <q-input
            v-model="form.jurosValor"
            :label="`Juros (${diasAtraso}d) (R$)`"
            type="number"
            min="0"
            step="0.01"
            filled
            :rules="regraValor"
            lazy-rules
            no-error-icon
          />
          <q-input
            v-model="form.descontoValor"
            label="Desconto (R$)"
            type="number"
            min="0"
            step="0.01"
            filled
            :rules="regraValor"
            lazy-rules
            no-error-icon
          />

          <q-separator />
          <div class="row items-center text-subtitle1 text-weight-bold">
            <div class="col">Valor pago</div>
            <div class="col-auto">{{ formatarMoeda(total) }}</div>
          </div>

          <q-input
            v-model="form.observacoes"
            label="Observações"
            type="textarea"
            autogrow
            filled
          />
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" color="grey-7" @click="fechar(false)" />
          <q-btn
            unelevated
            no-caps
            type="submit"
            label="Confirmar baixa"
            color="primary"
            :disable="calculando || !calculoOk || total < 0"
          />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { computed, defineComponent, reactive, ref, watch, type PropType } from "vue";
import type { Aluguel } from "src/@modules/imoveis/aluguel.http";
import { hoje } from "./contaForm.vue";
import { ImoveisService, formatarMoeda, labelCompetencia } from "./imoveis.service";

const numero = (v: string) => (v === "" ? 0 : Number(v));

export default defineComponent({
  name: "AluguelBaixaDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    aluguel: { type: Object as PropType<Aluguel>, required: true },
  },
  emits: ["update:modelValue", "pago"],
  setup(props, { emit }) {
    const $service = new ImoveisService();
    const form = reactive({
      pagoEm: hoje(),
      multaValor: "0",
      jurosValor: "0",
      descontoValor: "0",
      observacoes: "",
    });
    const diasAtraso = ref(0);
    const calculando = ref(false);
    // A última consulta de multa/juros/desconto deu certo; sem isso a baixa não pode ser confirmada.
    const calculoOk = ref(false);
    // Data da última consulta: respostas de datas anteriores chegam fora de ordem e são descartadas.
    let ultimaData = "";

    const regraValor = [(v: string) => v === "" || Number(v) >= 0 || "Valor inválido"];

    const total = computed(
      () =>
        Math.round(
          (props.aluguel.valor +
            numero(form.multaValor) +
            numero(form.jurosValor) -
            numero(form.descontoValor)) *
            100,
        ) / 100,
    );

    async function calcular(data: string) {
      ultimaData = data;
      calculoOk.value = false;
      if (!data) {
        calculando.value = false;
        return;
      }
      calculando.value = true;
      const calculo = await $service.calcularBaixaAluguel(props.aluguel.uuid, data);
      if (ultimaData !== data) return;
      calculando.value = false;
      if (!calculo) return;
      calculoOk.value = true;
      form.multaValor = String(calculo.multaValor);
      form.jurosValor = String(calculo.jurosValor);
      form.descontoValor = String(calculo.descontoValor);
      diasAtraso.value = Math.max(0, calculo.diasAtraso);
    }

    function aoMudarData(valor: string | number | null) {
      form.pagoEm = valor ? String(valor) : "";
      void calcular(form.pagoEm);
    }

    // Cada abertura recomeça com hoje e os valores sugeridos para hoje.
    watch(
      () => props.modelValue,
      (aberto) => {
        if (!aberto) return;
        form.pagoEm = hoje();
        form.observacoes = "";
        form.multaValor = "0";
        form.jurosValor = "0";
        form.descontoValor = "0";
        diasAtraso.value = Math.max(0, props.aluguel.diasAtraso);
        void calcular(form.pagoEm);
      },
      { immediate: true },
    );

    function fechar(valor: boolean) {
      if (!valor) ultimaData = "";
      emit("update:modelValue", valor);
    }

    async function salvar() {
      if (calculando.value || !calculoOk.value || total.value < 0) return;
      const ok = await $service.registrarPagamentoAluguel(props.aluguel.uuid, {
        pagoEm: form.pagoEm,
        multaValor: numero(form.multaValor),
        jurosValor: numero(form.jurosValor),
        descontoValor: numero(form.descontoValor),
        observacoes: form.observacoes.trim() || null,
      });
      if (ok) {
        fechar(false);
        emit("pago");
      }
    }

    return {
      form,
      diasAtraso,
      calculando,
      calculoOk,
      total,
      regraValor,
      aoMudarData,
      fechar,
      salvar,
      hoje,
      formatarMoeda,
      labelCompetencia,
    };
  },
});
</script>
