<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Planos</p>
        <p class="text-caption text-grey-6 q-ma-none">Planos dos prestadores e prioridade de aviso</p>
      </div>
      <div class="col-auto">
        <q-btn unelevated color="primary" icon="add" label="Novo plano" @click="abrirDialogo(null)" />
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
      no-data-label="Nenhum plano cadastrado"
      loading-label="Carregando..."
    >
      <template v-slot:body-cell-ativo="props">
        <q-td :props="props">
          <q-badge :color="props.row.ativo ? 'positive' : 'grey-6'" :label="props.row.ativo ? 'Ativo' : 'Inativo'" />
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
      <q-card style="width: 480px; max-width: 95vw">
        <q-form greedy @submit.prevent="salvar">
          <q-card-section>
            <p class="text-h6 q-ma-none">{{ editando ? "Editar plano" : "Novo plano" }}</p>
          </q-card-section>
          <q-card-section class="q-gutter-md">
            <q-input v-model="form.nome" label="Nome *" filled :rules="[(v) => !!v?.trim() || 'O nome é obrigatório']" lazy-rules no-error-icon />
            <q-input v-model.number="form.prioridade" label="Prioridade *" type="number" filled hint="Menor número recebe o aviso primeiro" />
            <q-input v-model.number="form.atrasoAvisoMinutos" label="Atraso do aviso (minutos) *" type="number" filled min="0" />
            <q-input v-model.number="form.valorMensal" label="Valor mensal (R$)" type="number" step="0.01" min="0" filled />
            <q-input v-model.number="form.diasGratis" label="Dias grátis" type="number" min="0" filled />
            <q-toggle v-model="form.ativo" label="Ativo" />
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
import type { Plano } from "src/@modules/servicos/plano.http";
import { ServicosService } from "./servicos.service";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const COLUNAS = [
  { name: "nome", label: "Nome", field: "nome", align: "left" as const },
  { name: "prioridade", label: "Prioridade", field: "prioridade", align: "left" as const },
  { name: "atraso", label: "Atraso do aviso", field: (r: Plano) => `${r.atrasoAvisoMinutos} min`, align: "left" as const },
  { name: "valor", label: "Valor mensal", field: "valorMensal", align: "left" as const, format: (v: number) => brl.format(v) },
  { name: "diasGratis", label: "Dias grátis", field: "diasGratis", align: "left" as const },
  { name: "ativo", label: "Situação", field: "ativo", align: "left" as const },
  { name: "acoes", label: "", field: "uuid", align: "right" as const },
];

export default defineComponent({
  name: "PlanoListar",
  setup() {
    const $service = new ServicosService();
    // O DELETE do backend é só para admin.
    const ehAdmin = TokenDecode.execute()?.user?.position === "admin";

    const data = reactive({
      carregando: false,
      itens: [] as Plano[],
      dialogo: false,
      editando: null as string | null,
      form: { nome: "", prioridade: 1, atrasoAvisoMinutos: 0, valorMensal: 0, diasGratis: 0, ativo: true },
    });

    async function carregar() {
      data.carregando = true;
      data.itens = (await $service.listarPlanos()) ?? [];
      data.carregando = false;
    }

    function abrirDialogo(plano: Plano | null) {
      data.editando = plano?.uuid ?? null;
      data.form = {
        nome: plano?.nome ?? "",
        prioridade: plano?.prioridade ?? data.itens.length + 1,
        atrasoAvisoMinutos: plano?.atrasoAvisoMinutos ?? 0,
        valorMensal: plano?.valorMensal ?? 0,
        diasGratis: plano?.diasGratis ?? 0,
        ativo: plano?.ativo ?? true,
      };
      data.dialogo = true;
    }

    async function salvar() {
      const ok = await $service.salvarPlano(data.editando, {
        nome: data.form.nome.trim(),
        prioridade: Number(data.form.prioridade),
        atrasoAvisoMinutos: Number(data.form.atrasoAvisoMinutos),
        valorMensal: Number(data.form.valorMensal) || 0,
        diasGratis: Number(data.form.diasGratis) || 0,
        ativo: data.form.ativo,
      });
      if (ok) {
        data.dialogo = false;
        await carregar();
      }
    }

    async function excluir(uuid: string) {
      if (await $service.excluirPlano(uuid)) await carregar();
    }

    onMounted(() => void carregar());

    return { ...toRefs(data), colunas: COLUNAS, ehAdmin, abrirDialogo, salvar, excluir };
  },
});
</script>
