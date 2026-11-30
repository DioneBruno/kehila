<template>
  <q-dialog :model-value="modelValue" persistent @update:model-value="fechar">
    <q-card style="width: 460px; max-width: 95vw">
      <q-form greedy @submit.prevent="salvar">
        <q-card-section>
          <p class="text-h6 q-ma-none">Reajustar aluguel</p>
          <p class="text-caption text-grey-6 q-ma-none">
            {{ contrato.imovelIdentificacao ? `${contrato.imovelIdentificacao} · ` : "" }}
            Índice {{ labelIndice(contrato.indiceReajuste) }} ·
            {{ formatarMoeda(contrato.valorAluguel) }}
          </p>
        </q-card-section>

        <q-card-section class="q-gutter-md">
          <q-input
            v-model="form.percentual"
            label="Percentual (%) *"
            inputmode="decimal"
            filled
            hint="Pode ser negativo (de -20 a 100). Aceita vírgula."
            :rules="regraPercentual"
            lazy-rules
            no-error-icon
          />
          <q-input
            v-model="form.data"
            label="Data de efeito *"
            type="date"
            filled
            stack-label
            :max="ultimoDiaDoMes()"
            hint="Até o fim do mês corrente"
            :rules="[(v) => !!v || 'A data é obrigatória']"
            lazy-rules
            no-error-icon
          />
          <q-input
            v-model="form.descricao"
            label="Descrição"
            filled
            hint="Em branco: usa o texto padrão"
          />
          <div v-if="emAberto > 0" class="text-caption text-grey-8" data-test="aviso-em-aberto">
            {{ emAberto }} lançamento(s) em aberto serão atualizados
          </div>
          <div class="row items-center text-subtitle1 text-weight-bold">
            <div class="col">Valor novo</div>
            <div class="col-auto">{{ valorNovo === null ? "-" : formatarMoeda(valorNovo) }}</div>
          </div>
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" color="grey-7" @click="fechar(false)" />
          <q-btn
            unelevated
            no-caps
            type="submit"
            label="Aplicar reajuste"
            color="primary"
            :disable="valorNovo === null"
          />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { computed, defineComponent, reactive, ref, watch, type PropType } from "vue";
import type { IndiceReajuste } from "src/@modules/imoveis/contrato.http";
import { hoje } from "./contaForm.vue";
import { ImoveisService, formatarMoeda, labelIndice } from "./imoveis.service";

type ContratoReajustavel = {
  uuid: string;
  valorAluguel: number;
  indiceReajuste: IndiceReajuste;
  imovelIdentificacao?: string;
};

const PADRAO = /^-?\d{1,3}([.,]\d{1,4})?$/;

/** Percentual digitado ("5,5") como número; null se inválido ou fora de −20% a 100%. */
function lerPercentual(texto: string): number | null {
  const t = texto.trim();
  if (!PADRAO.test(t)) return null;
  const n = Number(t.replace(",", "."));
  return n >= -20 && n <= 100 ? n : null;
}

/**
 * Mesma conta do backend: valor × (1 + p/100) em aritmética inteira (centavos × percentual com 4 casas),
 * meio centavo arredondado para longe do zero (como o ROUND(numeric, 2) do Postgres).
 */
function aplicarPercentual(valor: number, percentual: number) {
  const centavos = Math.round(valor * 100);
  const escala = 1_000_000 + Math.round(percentual * 10000);
  const arredondado = Math.floor((Math.abs(centavos * escala) + 500_000) / 1_000_000);
  return (centavos < 0 ? -arredondado : arredondado) / 100;
}

function ultimoDiaDoMes() {
  const [ano, mes] = hoje().split("-").map(Number) as [number, number];
  const dia = new Date(ano, mes, 0).getDate();
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export default defineComponent({
  name: "ContratoReajusteDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    contrato: { type: Object as PropType<ContratoReajustavel>, required: true },
  },
  emits: ["update:modelValue", "reajustado"],
  setup(props, { emit }) {
    const $service = new ImoveisService();
    const form = reactive({ percentual: "", data: hoje(), descricao: "" });

    const regraPercentual = [
      (v: string) =>
        lerPercentual(v ?? "") !== null || "Informe um percentual entre -20 e 100 (ex.: 5,5)",
    ];

    const valorNovo = computed(() => {
      const p = lerPercentual(form.percentual);
      return p === null ? null : aplicarPercentual(props.contrato.valorAluguel, p);
    });

    // Competências (YYYY-MM-01) dos lançamentos ainda não pagos do contrato.
    const competenciasAbertas = ref<string[]>([]);
    const emAberto = computed(() => {
      if (!form.data) return 0;
      const mes = `${form.data.slice(0, 7)}-01`;
      return competenciasAbertas.value.filter((c) => c >= mes).length;
    });

    async function carregarAbertos() {
      competenciasAbertas.value = [];
      const uuid = props.contrato.uuid;
      const r = await $service.listarAlugueis({
        contratoUuid: uuid,
        ordem: "recentes",
        pagina: 1,
        porPagina: 100,
      });
      if (!props.modelValue || props.contrato.uuid !== uuid) return;
      competenciasAbertas.value = (r?.itens ?? [])
        .filter((a) => a.situacao !== "pago")
        .map((a) => a.competencia);
    }

    watch(
      () => props.modelValue,
      (aberto) => {
        if (!aberto) return;
        form.percentual = "";
        form.data = hoje();
        form.descricao = "";
        void carregarAbertos();
      },
      { immediate: true },
    );

    function fechar(valor: boolean) {
      emit("update:modelValue", valor);
    }

    async function salvar() {
      const percentual = lerPercentual(form.percentual);
      if (percentual === null) return;
      const r = await $service.reajustarContrato(props.contrato.uuid, {
        percentual,
        data: form.data,
        descricao: form.descricao.trim() || null,
      });
      if (r) {
        fechar(false);
        emit("reajustado", r);
      }
    }

    return {
      form,
      regraPercentual,
      valorNovo,
      emAberto,
      fechar,
      salvar,
      ultimoDiaDoMes,
      formatarMoeda,
      labelIndice,
    };
  },
});
</script>
