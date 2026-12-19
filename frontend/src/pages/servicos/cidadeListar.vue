<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Cidades</p>
        <p class="text-caption text-grey-6 q-ma-none">
          Cidades atendidas e seus perímetros: o pedido com local marcado no mapa vai para os prestadores da cidade cujo perímetro contém o ponto
        </p>
      </div>
      <div class="col-auto">
        <q-btn unelevated color="primary" icon="add" label="Nova cidade" @click="abrirDialogo(null)" />
      </div>
    </div>

    <q-table
      flat
      bordered
      :rows="itens"
      :columns="colunas"
      row-key="uuid"
      :loading="carregando"
      :rows-per-page-options="[0]"
      hide-pagination
      no-data-label="Nenhuma cidade cadastrada"
      loading-label="Carregando..."
    >
      <template v-slot:body-cell-perimetros="props">
        <q-td :props="props">
          <q-badge :color="props.row.poligonos.length ? 'primary' : 'warning'" :label="rotuloPerimetros(props.row.poligonos.length)" />
        </q-td>
      </template>
      <template v-slot:body-cell-acoes="props">
        <q-td :props="props" auto-width>
          <q-btn flat dense round icon="edit" @click="abrirDialogo(props.row)" />
          <q-btn v-if="ehAdmin" flat dense round color="negative" icon="delete" @click="excluir(props.row.uuid)" />
        </q-td>
      </template>
    </q-table>

    <q-dialog v-model="dialogo" persistent maximized>
      <q-card class="column no-wrap">
        <q-card-section class="row items-center q-pb-none">
          <p class="text-h6 q-ma-none col">{{ editando ? "Editar cidade" : "Nova cidade" }}</p>
          <q-btn flat round dense icon="close" @click="dialogo = false" />
        </q-card-section>
        <q-card-section class="q-pb-none">
          <q-select
            v-model="municipio"
            filled
            use-input
            hide-selected
            fill-input
            input-debounce="300"
            label="Cidade *"
            :options="opcoes"
            :option-label="(m) => (m ? `${m.nome} - ${m.uf}` : '')"
            option-value="ibge"
            style="max-width: 420px"
            @filter="filtrarMunicipios"
          >
            <template #no-option>
              <q-item>
                <q-item-section class="text-grey">Digite ao menos 2 letras do nome</q-item-section>
              </q-item>
            </template>
          </q-select>
        </q-card-section>
        <q-card-section class="col">
          <editor-perimetros v-model="poligonos" :cidade="municipio ? `${municipio.nome}, ${municipio.uf}` : ''" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" color="grey-7" @click="dialogo = false" />
          <q-btn unelevated no-caps label="Salvar" color="primary" :disable="!municipio" @click="salvar" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script lang="ts">
import { defineComponent, onMounted, reactive, toRefs } from "vue";
import TokenDecode from "src/@modules/auth/tokenDecode";
import type { CidadeAtendida, Municipio, Poligono } from "src/@modules/servicos/cidade.http";
import EditorPerimetros from "src/components/servicos/EditorPerimetros.vue";
import { ServicosService } from "./servicos.service";

const COLUNAS = [
  { name: "cidade", label: "Cidade", field: "nome", align: "left" as const },
  { name: "uf", label: "UF", field: "uf", align: "left" as const },
  { name: "perimetros", label: "Perímetros", field: (r: CidadeAtendida) => r.poligonos.length, align: "left" as const },
  { name: "acoes", label: "", field: "uuid", align: "right" as const },
];

export default defineComponent({
  name: "CidadeListar",
  components: { EditorPerimetros },
  setup() {
    const $service = new ServicosService();
    // O DELETE do backend é só para admin.
    const ehAdmin = TokenDecode.execute()?.user?.position === "admin";

    const data = reactive({
      carregando: false,
      itens: [] as CidadeAtendida[],
      dialogo: false,
      editando: null as string | null,
      municipio: null as Municipio | null,
      opcoes: [] as Municipio[],
      poligonos: [] as Poligono[],
    });

    async function carregar() {
      data.carregando = true;
      data.itens = (await $service.listarCidades()) ?? [];
      data.carregando = false;
    }

    function abrirDialogo(cidade: CidadeAtendida | null) {
      data.editando = cidade?.uuid ?? null;
      data.municipio = cidade ? { ibge: cidade.ibge, nome: cidade.nome, uf: cidade.uf } : null;
      data.opcoes = data.municipio ? [data.municipio] : [];
      // Cópia: cancelar não deve mexer na lista.
      data.poligonos = cidade ? cidade.poligonos.map((p) => p.map((pt) => ({ ...pt }))) : [];
      data.dialogo = true;
    }

    function filtrarMunicipios(texto: string, update: (fn: () => void) => void, abort: () => void) {
      if (texto.trim().length < 2) {
        abort();
        return;
      }
      void $service.buscarMunicipios(texto).then((lista) => update(() => (data.opcoes = lista)));
    }

    async function salvar() {
      if (!data.municipio) return;
      const ok = await $service.salvarCidade(data.editando, { cidadeIbge: data.municipio.ibge, poligonos: data.poligonos });
      if (ok) {
        data.dialogo = false;
        await carregar();
      }
    }

    async function excluir(uuid: string) {
      if (await $service.excluirCidade(uuid)) await carregar();
    }

    const rotuloPerimetros = (n: number) => (n === 0 ? "Sem perímetro" : n === 1 ? "1 perímetro" : `${n} perímetros`);

    onMounted(() => void carregar());

    return { ...toRefs(data), colunas: COLUNAS, ehAdmin, abrirDialogo, filtrarMunicipios, salvar, excluir, rotuloPerimetros };
  },
});
</script>
