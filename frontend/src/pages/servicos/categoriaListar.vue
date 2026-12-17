<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Categorias</p>
        <p class="text-caption text-grey-6 q-ma-none">Tipos de serviço oferecidos no app</p>
      </div>
      <div class="col-auto">
        <q-btn unelevated color="primary" icon="add" label="Nova categoria" @click="abrirDialogo(null)" />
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
      no-data-label="Nenhuma categoria cadastrada"
      loading-label="Carregando..."
    >
      <template v-slot:body-cell-icone="props">
        <q-td :props="props"><q-icon v-if="props.row.icone" :name="props.row.icone" size="sm" /></q-td>
      </template>
      <template v-slot:body-cell-ativa="props">
        <q-td :props="props">
          <q-badge :color="props.row.ativa ? 'positive' : 'grey-6'" :label="props.row.ativa ? 'Ativa' : 'Inativa'" />
        </q-td>
      </template>
      <template v-slot:body-cell-acoes="props">
        <q-td :props="props" auto-width>
          <q-btn flat dense round icon="edit" @click="abrirDialogo(props.row)" />
          <q-btn v-if="ehAdmin" flat dense round color="negative" icon="delete" @click="excluir(props.row.uuid)" />
        </q-td>
      </template>
    </q-table>

    <q-dialog v-model="dialogo" persistent>
      <q-card style="width: 440px; max-width: 95vw">
        <q-form greedy @submit.prevent="salvar">
          <q-card-section>
            <p class="text-h6 q-ma-none">{{ editando ? "Editar categoria" : "Nova categoria" }}</p>
          </q-card-section>
          <q-card-section class="q-gutter-md">
            <q-input v-model="form.nome" label="Nome *" filled :rules="[(v) => !!v?.trim() || 'O nome é obrigatório']" lazy-rules no-error-icon />
            <q-input v-model="form.icone" label="Ícone" filled hint="Nome do ícone Material, ex.: plumbing">
              <template v-if="form.icone" v-slot:append><q-icon :name="form.icone" /></template>
            </q-input>
            <q-input v-model.number="form.ordem" label="Ordem" type="number" filled />
            <q-toggle v-model="form.ativa" label="Ativa" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" color="grey-7" @click="dialogo = false" />
            <q-btn unelevated no-caps type="submit" label="Salvar" color="primary" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script lang="ts">
import { defineComponent, onMounted, reactive, toRefs } from "vue";
import TokenDecode from "src/@modules/auth/tokenDecode";
import type { Categoria } from "src/@modules/servicos/categoria.http";
import { ServicosService } from "./servicos.service";

const COLUNAS = [
  { name: "icone", label: "", field: "icone", align: "left" as const },
  { name: "nome", label: "Nome", field: "nome", align: "left" as const },
  { name: "ordem", label: "Ordem", field: "ordem", align: "left" as const },
  { name: "ativa", label: "Situação", field: "ativa", align: "left" as const },
  { name: "acoes", label: "", field: "uuid", align: "right" as const },
];

export default defineComponent({
  name: "CategoriaListar",
  setup() {
    const $service = new ServicosService();
    // O DELETE do backend é só para admin.
    const ehAdmin = TokenDecode.execute()?.user?.position === "admin";

    const data = reactive({
      carregando: false,
      itens: [] as Categoria[],
      dialogo: false,
      editando: null as string | null,
      form: { nome: "", icone: "", ordem: 0, ativa: true },
    });

    async function carregar() {
      data.carregando = true;
      data.itens = (await $service.listarCategorias()) ?? [];
      data.carregando = false;
    }

    function abrirDialogo(categoria: Categoria | null) {
      data.editando = categoria?.uuid ?? null;
      data.form = {
        nome: categoria?.nome ?? "",
        icone: categoria?.icone ?? "",
        ordem: categoria?.ordem ?? data.itens.length,
        ativa: categoria?.ativa ?? true,
      };
      data.dialogo = true;
    }

    async function salvar() {
      const ok = await $service.salvarCategoria(data.editando, {
        nome: data.form.nome.trim(),
        icone: data.form.icone?.trim() || null,
        ordem: Number(data.form.ordem) || 0,
        ativa: data.form.ativa,
      });
      if (ok) {
        data.dialogo = false;
        await carregar();
      }
    }

    async function excluir(uuid: string) {
      if (await $service.excluirCategoria(uuid)) await carregar();
    }

    onMounted(() => void carregar());

    return { ...toRefs(data), colunas: COLUNAS, ehAdmin, abrirDialogo, salvar, excluir };
  },
});
</script>
