<template>
  <div class="busca-servicos">
    <q-input
      v-model="termo"
      outlined
      clearable
      bg-color="white"
      color="primary"
      class="campo"
      input-class="text-body1"
      placeholder="Ex.: geladeira, pintura, diarista…"
      aria-label="Buscar serviço"
      autocomplete="off"
      enterkeyhint="search"
      hint="Descreva o que precisa ser feito"
    >
      <template #prepend><q-icon name="search" color="primary" /></template>
    </q-input>

    <template v-if="buscando">
      <q-card v-if="resultados.length" flat bordered class="resultados q-mt-sm">
        <q-list separator>
          <q-item
            v-for="r in resultados"
            :key="r.servicoUuid"
            clickable
            v-ripple
            @click="emit('escolher', r.servicoUuid)"
          >
            <q-item-section avatar>
              <q-icon :name="r.icone" color="primary" />
            </q-item-section>
            <q-item-section>
              <q-item-label class="text-body1 text-weight-medium">{{
                r.servicoNome
              }}</q-item-label>
              <q-item-label caption>{{ r.caminho }}</q-item-label>
            </q-item-section>
            <q-item-section side
              ><q-icon name="chevron_right" color="primary"
            /></q-item-section>
          </q-item>
        </q-list>
      </q-card>
      <div v-else class="text-grey-7 q-pa-md">
        Nenhum serviço encontrado para "{{ termo?.trim() }}".
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  buscarServicos,
  normalizarBusca,
} from "src/@modules/servicos/buscaServicos";
import type { CategoriaPublica } from "src/@modules/servicos/categoria.http";

const props = defineProps<{ arvore: CategoriaPublica[] }>();
const emit = defineEmits<{
  escolher: [servicoUuid: string];
  /** Avisa quando a lista de resultados aparece/some (a vitrine esconde a grade enquanto busca). */
  buscando: [ativo: boolean];
}>();

const termo = ref<string | null>("");

/** A busca só começa com 2 letras; antes disso a tela mostra o que estiver embaixo do campo. */
const buscando = computed(() => normalizarBusca(termo.value ?? "").length >= 2);
const resultados = computed(() =>
  buscarServicos(props.arvore, termo.value ?? ""),
);

watch(buscando, (ativo) => emit("buscando", ativo));
</script>

<style scoped>
.campo :deep(.q-field__control) {
  height: 60px;
  border-radius: 14px;
}
.campo :deep(.q-field__control:before) {
  border-color: var(--q-primary);
  border-width: 2px;
}
.resultados {
  border-radius: 12px;
  max-height: 60vh;
  overflow-y: auto;
}
</style>
