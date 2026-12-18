<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Categorias</p>
        <p class="text-caption text-grey-6 q-ma-none">Tipos de serviço oferecidos no app</p>
      </div>
      <div class="col-auto">
        <q-btn
          unelevated
          color="primary"
          icon="add"
          label="Nova categoria"
          @click="abrirDialogo(null)"
        />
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
        <q-td :props="props">
          <q-img
            v-if="props.row.imagemUrl"
            :src="props.row.imagemUrl"
            class="rounded-borders"
            style="width: 40px; height: 40px"
            fit="cover"
          />
          <q-icon v-else-if="props.row.icone" :name="props.row.icone" size="sm" />
        </q-td>
      </template>
      <template v-slot:body-cell-ativa="props">
        <q-td :props="props">
          <q-badge
            :color="props.row.ativa ? 'positive' : 'grey-6'"
            :label="props.row.ativa ? 'Ativa' : 'Inativa'"
          />
        </q-td>
      </template>
      <template v-slot:body-cell-acoes="props">
        <q-td :props="props" auto-width>
          <q-btn flat dense round icon="edit" @click="abrirDialogo(props.row)" />
          <q-btn
            v-if="ehAdmin"
            flat
            dense
            round
            color="negative"
            icon="delete"
            @click="excluir(props.row.uuid)"
          />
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
            <q-input
              v-model="form.nome"
              label="Nome *"
              filled
              :rules="[(v) => !!v?.trim() || 'O nome é obrigatório']"
              lazy-rules
              no-error-icon
            />
            <q-input
              v-model="form.icone"
              label="Ícone"
              filled
              hint="Nome do ícone Material, ex.: plumbing"
            >
              <template v-if="form.icone" v-slot:append><q-icon :name="form.icone" /></template>
            </q-input>
            <div>
              <div class="text-caption text-grey-7 q-mb-xs">Imagem (JPG, PNG ou WebP)</div>
              <div class="row items-center q-gutter-md">
                <q-img
                  v-if="previa"
                  :src="previa"
                  class="rounded-borders"
                  style="width: 72px; height: 72px"
                  fit="cover"
                />
                <div v-else class="text-grey-6">Sem imagem</div>
                <q-file
                  v-model="arquivo"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  filled
                  dense
                  label="Escolher imagem"
                  style="min-width: 180px"
                  @update:model-value="escolherImagem"
                  @rejected="imagemRejeitada"
                >
                  <template v-slot:prepend><q-icon name="attach_file" /></template>
                </q-file>
                <q-btn
                  v-if="previa"
                  flat
                  dense
                  no-caps
                  color="negative"
                  icon="delete"
                  label="Remover"
                  @click="removerImagem"
                />
              </div>
              <div class="text-caption text-grey-6 q-mt-xs">Sem imagem, o app mostra o ícone.</div>
            </div>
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
import { defineComponent, onMounted, reactive, ref, toRefs } from "vue";
import { useQuasar } from "quasar";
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
    const $q = useQuasar();
    // Imagem escolhida e ainda não enviada: só sobe ao salvar.
    const arquivo = ref<File | null>(null);
    // Prévia local (blob:) da imagem escolhida; liberada ao trocar, limpar ou reabrir o diálogo.
    let previaLocal: string | null = null;
    // Imagem já enviada para o arquivo escolhido: se o salvar falhar, o próximo clique reaproveita em vez de subir de novo.
    let enviada: { arquivo: File; uuid: string } | null = null;
    function liberarPreviaLocal() {
      if (previaLocal) URL.revokeObjectURL(previaLocal);
      previaLocal = null;
    }
    // O DELETE do backend é só para admin.
    const ehAdmin = TokenDecode.execute()?.user?.position === "admin";

    const data = reactive({
      carregando: false,
      itens: [] as Categoria[],
      dialogo: false,
      editando: null as string | null,
      form: { nome: "", icone: "", ordem: 0, ativa: true },
      imagemArquivoUuid: null as string | null,
      previa: null as string | null,
      imagemRemovida: false,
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
      liberarPreviaLocal();
      enviada = null;
      arquivo.value = null;
      data.imagemArquivoUuid = categoria?.imagemArquivoUuid ?? null;
      data.previa = categoria?.imagemUrl ?? null;
      data.imagemRemovida = false;
      data.dialogo = true;
    }

    /** Prévia da imagem salva na categoria (a que está no servidor), ou nenhuma se foi removida. */
    function previaSalva() {
      const atual = data.itens.find((c) => c.uuid === data.editando);
      return data.imagemRemovida ? null : (atual?.imagemUrl ?? null);
    }

    function escolherImagem(f: File | null) {
      liberarPreviaLocal();
      if (!f) {
        // Limpou a escolha: volta a mostrar a imagem salva.
        data.previa = previaSalva();
        return;
      }
      previaLocal = URL.createObjectURL(f);
      data.previa = previaLocal;
      data.imagemRemovida = false;
    }

    function removerImagem() {
      liberarPreviaLocal();
      arquivo.value = null;
      data.previa = null;
      data.imagemRemovida = true;
    }

    function imagemRejeitada() {
      $q.notify({ type: "negative", message: "Envie a imagem em JPG, PNG ou WebP" });
    }

    async function salvar() {
      // Ausente mantém a imagem atual; null remove; uuid novo troca.
      let imagem: { imagemArquivoUuid?: string | null } = {};
      if (arquivo.value) {
        const escolhido = arquivo.value;
        const novo = enviada?.arquivo === escolhido ? enviada.uuid : await $service.enviarImagemCategoria(escolhido);
        if (!novo) return;
        enviada = { arquivo: escolhido, uuid: novo };
        imagem = { imagemArquivoUuid: novo };
      } else if (data.imagemRemovida && data.imagemArquivoUuid) {
        imagem = { imagemArquivoUuid: null };
      }
      const ok = await $service.salvarCategoria(data.editando, {
        nome: data.form.nome.trim(),
        icone: data.form.icone?.trim() || null,
        ordem: Number(data.form.ordem) || 0,
        ativa: data.form.ativa,
        ...imagem,
      });
      if (ok) {
        enviada = null;
        liberarPreviaLocal();
        data.dialogo = false;
        await carregar();
      }
    }

    async function excluir(uuid: string) {
      if (await $service.excluirCategoria(uuid)) await carregar();
    }

    onMounted(() => void carregar());

    return {
      ...toRefs(data),
      arquivo,
      colunas: COLUNAS,
      ehAdmin,
      abrirDialogo,
      escolherImagem,
      removerImagem,
      imagemRejeitada,
      salvar,
      excluir,
    };
  },
});
</script>
