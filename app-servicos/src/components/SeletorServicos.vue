<template>
  <div class="seletor-servicos">
    <div class="row items-center q-mb-sm">
      <div class="col text-body2" :class="marcados.length ? 'text-primary text-weight-medium' : 'text-grey-7'">{{ contador }}</div>
    </div>
    <div v-if="noLimite" class="text-caption text-orange-9 q-mb-sm">{{ MSG_MAX_SERVICOS }}</div>

    <div v-if="!arvore.length" class="text-grey-7">Nenhum serviço disponível no momento.</div>
    <q-list v-else bordered separator class="bg-white rounded-borders">
      <q-expansion-item v-for="c in arvore" :key="c.uuid" group="seletor-servicos-categorias">
        <template #header>
          <q-item-section side @click.stop @keydown.stop @keyup.stop>
            <q-checkbox
              :model-value="estadoCaixa(servicosDaCategoria(c), marcados)"
              :toggle-indeterminate="false"
              :aria-label="`Marcar todos os serviços de ${c.nome}`"
              @update:model-value="alternarGrupoOuCategoria(servicosDaCategoria(c))"
            />
          </q-item-section>
          <q-item-section>
            <q-item-label class="text-weight-medium">{{ c.nome }}</q-item-label>
            <q-item-label caption>{{ resumo(servicosDaCategoria(c)) }}</q-item-label>
          </q-item-section>
        </template>

        <div class="q-pl-md q-pb-sm">
          <div v-for="g in c.grupos" :key="g.uuid" class="q-mt-xs">
            <q-checkbox
              :model-value="estadoCaixa(servicosDoGrupo(g), marcados)"
              :toggle-indeterminate="false"
              :label="g.nome"
              class="text-weight-medium"
              @update:model-value="alternarGrupoOuCategoria(servicosDoGrupo(g))"
            />
            <div class="column q-pl-lg">
              <q-checkbox
                v-for="s in g.servicos"
                :key="s.uuid"
                dense
                class="q-py-xs"
                :model-value="marcadosSet.has(s.uuid)"
                :label="s.nome"
                :disable="noLimite && !marcadosSet.has(s.uuid)"
                @update:model-value="alternarUm(s.uuid)"
              />
            </div>
          </div>
        </div>
      </q-expansion-item>
    </q-list>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Notify } from "quasar";
import type { CategoriaPublica } from "src/@modules/servicos/categoria.http";
import {
  MAX_SERVICOS,
  MSG_MAX_SERVICOS,
  alternarServico,
  alternarTodos,
  contarMarcados,
  estadoCaixa,
  servicosDaArvore,
  servicosDaCategoria,
  servicosDoGrupo,
} from "src/@modules/servicos/selecaoServicos";

const props = defineProps<{ arvore: CategoriaPublica[] }>();
/** Uuids dos serviços marcados. */
const modelo = defineModel<string[]>({ required: true });

// Só conta e devolve o que está na árvore (visível). O que o perfil tem de oculto fica com o backend.
const naArvore = computed(() => new Set(servicosDaArvore(props.arvore)));
const marcados = computed(() => modelo.value.filter((u) => naArvore.value.has(u)));
const marcadosSet = computed(() => new Set(marcados.value));
const noLimite = computed(() => marcados.value.length >= MAX_SERVICOS);

const contador = computed(() => {
  const n = marcados.value.length;
  return n === 1 ? "1 serviço escolhido" : `${n} serviços escolhidos`;
});

function resumo(uuids: string[]) {
  const n = contarMarcados(uuids, marcados.value);
  return n ? `${n} de ${uuids.length} escolhidos` : `${uuids.length} ${uuids.length === 1 ? "serviço" : "serviços"}`;
}

function aplicar(r: { marcados: string[]; passou: boolean }) {
  if (r.passou) Notify.create({ type: "warning", message: MSG_MAX_SERVICOS, position: "bottom" });
  else modelo.value = r.marcados;
}

function alternarGrupoOuCategoria(uuids: string[]) {
  aplicar(alternarTodos(marcados.value, uuids));
}

function alternarUm(uuid: string) {
  aplicar(alternarServico(marcados.value, uuid));
}
</script>
