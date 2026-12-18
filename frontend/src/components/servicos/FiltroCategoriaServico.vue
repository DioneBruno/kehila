<template>
  <div>
    <q-select
      :model-value="categoria"
      dense
      outlined
      clearable
      emit-value
      map-options
      label="Categoria"
      :options="categorias"
      @update:model-value="trocarCategoria"
    />
  </div>
  <div>
    <q-select
      :model-value="servico"
      dense
      outlined
      clearable
      emit-value
      map-options
      use-input
      input-debounce="0"
      label="Serviço"
      :options="servicosFiltrados"
      @filter="filtrar"
      @update:model-value="(v) => $emit('update:servico', v ?? null)"
    >
      <template v-slot:option="scope">
        <q-item v-bind="scope.itemProps">
          <q-item-section>
            <q-item-label>{{ scope.opt.label }}</q-item-label>
            <q-item-label caption>{{ scope.opt.caminho }}</q-item-label>
          </q-item-section>
        </q-item>
      </template>
      <template v-slot:no-option>
        <q-item>
          <q-item-section class="text-grey-6">Nenhum serviço</q-item-section>
        </q-item>
      </template>
    </q-select>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, ref, type PropType } from "vue";
import {
  normalizarBusca,
  type OpcaoCategoria,
  type OpcaoServico,
} from "src/pages/servicos/servicos.service";

/** Filtro de categoria + serviço (dois campos lado a lado na barra de filtros). */
export default defineComponent({
  name: "FiltroCategoriaServico",
  props: {
    categoria: { type: String as PropType<string | null>, default: null },
    servico: { type: String as PropType<string | null>, default: null },
    categorias: { type: Array as PropType<OpcaoCategoria[]>, required: true },
    servicos: { type: Array as PropType<OpcaoServico[]>, required: true },
  },
  emits: ["update:categoria", "update:servico"],
  setup(props, { emit }) {
    const busca = ref("");

    // Com categoria escolhida, só os serviços dela.
    const daCategoria = computed(() =>
      props.categoria ? props.servicos.filter((s) => s.categoria === props.categoria) : props.servicos,
    );

    const servicosFiltrados = computed(() => {
      const termo = normalizarBusca(busca.value);
      if (!termo) return daCategoria.value;
      return daCategoria.value.filter((s) => normalizarBusca(`${s.label} ${s.caminho}`).includes(termo));
    });

    function filtrar(valor: string, atualizar: (fn: () => void) => void) {
      atualizar(() => {
        busca.value = valor;
      });
    }

    function trocarCategoria(valor: string | null) {
      emit("update:categoria", valor ?? null);
      // O serviço escolhido fica só se for da categoria nova.
      const atual = props.servicos.find((s) => s.value === props.servico);
      if (valor && atual && atual.categoria !== valor) emit("update:servico", null);
    }

    return { servicosFiltrados, filtrar, trocarCategoria };
  },
});
</script>
