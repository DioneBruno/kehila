<template>
  <q-dialog :model-value="modelValue" @update:model-value="fechar">
    <q-card style="width: 640px; max-width: 95vw">
      <q-card-section v-if="!documento" class="text-grey-6">Carregando...</q-card-section>
      <template v-else>
        <q-card-section>
          <div class="row items-center">
            <div class="col">
              <p class="text-h6 q-ma-none">{{ documento.nome }}</p>
              <p class="text-caption text-grey-6 q-ma-none">
                {{ documento.imovelIdentificacao ?? documento.pessoaNome }}
                ({{ documento.donoTipo === "imovel" ? "imóvel" : "pessoa" }})
              </p>
            </div>
            <q-badge
              :color="corSituacaoDocumento(documento.situacao)"
              :label="textoSituacaoDocumento(documento)"
            />
          </div>
        </q-card-section>

        <q-card-section>
          <div class="row items-center q-mb-sm">
            <p class="text-subtitle1 text-weight-bold q-ma-none col">Dados</p>
            <q-btn
              v-if="!editando"
              flat
              dense
              no-caps
              icon="edit"
              label="Editar"
              color="primary"
              @click="editar"
            />
          </div>
          <q-form v-if="editando" greedy class="q-gutter-md" @submit.prevent="salvar">
            <q-input
              v-model="form.nome"
              label="Nome *"
              filled
              :rules="[(v) => !!(v && v.trim()) || 'Informe o nome']"
              lazy-rules
              no-error-icon
            />
            <q-input
              v-model="form.validade"
              label="Validade"
              type="date"
              filled
              stack-label
              clearable
            />
            <q-input
              v-model="form.observacoes"
              label="Observações"
              type="textarea"
              autogrow
              filled
            />
            <div class="row justify-end q-gutter-sm">
              <q-btn flat no-caps label="Cancelar" color="grey-7" @click="editando = false" />
              <q-btn unelevated no-caps type="submit" label="Salvar" color="primary" />
            </div>
          </q-form>
          <q-list v-else dense>
            <q-item>
              <q-item-section>
                <q-item-label caption>Validade</q-item-label>
                <q-item-label>
                  {{ documento.validade ? formatarData(documento.validade) : "Sem validade" }}
                </q-item-label>
              </q-item-section>
            </q-item>
            <q-item>
              <q-item-section>
                <q-item-label caption>Observações</q-item-label>
                <q-item-label>{{ documento.observacoes || "-" }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </q-card-section>

        <q-separator />

        <q-card-section>
          <p class="text-subtitle1 text-weight-bold q-mb-sm">
            Versões ({{ documento.historico.length }})
          </p>
          <q-list separator dense>
            <q-item v-for="(v, i) in documento.historico" :key="v.uuid">
              <q-item-section>
                <q-item-label>
                  {{ v.nomeArquivo }}
                  <q-badge v-if="i === 0" color="primary" label="Atual" class="q-ml-xs" />
                </q-item-label>
                <q-item-label caption>
                  Enviado em {{ formatarDataHora(v.enviadoEm) }}
                  <template v-if="v.enviadoPorNome"> por {{ v.enviadoPorNome }}</template>
                  · validade {{ v.validade ? formatarData(v.validade) : "-" }}
                </q-item-label>
              </q-item-section>
              <q-item-section side>
                <div class="row q-gutter-xs">
                  <q-btn flat dense no-caps color="primary" label="Abrir" @click="abrir(v.uuid)" />
                  <q-btn
                    v-if="documento.historico.length > 1"
                    flat
                    dense
                    no-caps
                    color="negative"
                    label="Remover"
                    @click="removerVersao(v.uuid)"
                  />
                </div>
              </q-item-section>
            </q-item>
          </q-list>
        </q-card-section>

        <q-card-actions align="between">
          <q-btn
            v-if="ehAdmin"
            flat
            no-caps
            color="negative"
            icon="delete"
            label="Excluir documento"
            @click="excluir"
          />
          <span v-else />
          <q-btn flat no-caps label="Fechar" color="grey-7" @click="fechar(false)" />
        </q-card-actions>
      </template>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { defineComponent, reactive, ref, watch } from "vue";
import TokenDecode from "src/@modules/auth/tokenDecode";
import type { DocumentoDetalhe } from "src/@modules/imoveis/documento.http";
import {
  ImoveisService,
  corSituacaoDocumento,
  formatarData,
  formatarDataHora,
  textoSituacaoDocumento,
} from "./imoveis.service";

export default defineComponent({
  name: "DocumentoDetalheDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    uuid: { type: String, required: true },
  },
  emits: ["update:modelValue", "alterado", "excluido"],
  setup(props, { emit }) {
    const $service = new ImoveisService();
    // O DELETE do backend é só para admin.
    const ehAdmin = TokenDecode.execute()?.user?.position === "admin";
    const documento = ref<DocumentoDetalhe | null>(null);
    const editando = ref(false);
    const form = reactive({ nome: "", validade: null as string | null, observacoes: "" });
    // Validade carregada ao abrir a edição: só é enviada se o usuário a alterar.
    let validadeInicial: string | null = null;

    async function carregar() {
      const d = await $service.buscarDocumento(props.uuid);
      if (d) documento.value = d;
      else fechar(false);
    }

    watch(
      () => [props.modelValue, props.uuid] as const,
      ([aberto]) => {
        if (!aberto) return;
        documento.value = null;
        editando.value = false;
        void carregar();
      },
      { immediate: true },
    );

    function fechar(valor: boolean) {
      emit("update:modelValue", valor);
    }

    function editar() {
      if (!documento.value) return;
      form.nome = documento.value.nome;
      form.validade = documento.value.validade;
      validadeInicial = documento.value.validade;
      form.observacoes = documento.value.observacoes ?? "";
      editando.value = true;
    }

    async function salvar() {
      if (!documento.value) return;
      const validade = form.validade || null;
      const ok = await $service.alterarDocumento(documento.value.uuid, {
        nome: form.nome.trim(),
        ...(validade !== (validadeInicial || null) ? { validade } : {}),
        observacoes: form.observacoes.trim() || null,
      });
      if (ok) {
        editando.value = false;
        await carregar();
        emit("alterado");
      }
    }

    function abrir(versaoUuid: string) {
      void $service.abrirVersaoDocumento(props.uuid, versaoUuid);
    }

    async function removerVersao(versaoUuid: string) {
      if (await $service.removerVersaoDocumento(props.uuid, versaoUuid)) {
        await carregar();
        emit("alterado");
      }
    }

    async function excluir() {
      if (await $service.deletarDocumento(props.uuid)) {
        fechar(false);
        emit("excluido");
      }
    }

    return {
      ehAdmin,
      documento,
      editando,
      form,
      fechar,
      editar,
      salvar,
      abrir,
      removerVersao,
      excluir,
      corSituacaoDocumento,
      textoSituacaoDocumento,
      formatarData,
      formatarDataHora,
    };
  },
});
</script>
