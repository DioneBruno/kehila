<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Aparência do app</p>
        <p class="text-caption text-grey-6 q-ma-none">Nome, cor e ícone do app de serviços</p>
      </div>
    </div>

    <q-card flat bordered style="max-width: 560px">
      <q-form greedy @submit.prevent="salvar">
        <q-card-section class="q-gutter-md">
          <q-input
            v-model="form.nomeApp"
            label="Nome do app *"
            filled
            maxlength="60"
            :rules="[(v) => !!v?.trim() || 'Informe o nome do app']"
            lazy-rules
            no-error-icon
          />
          <q-input
            v-model="form.corPrimaria"
            label="Cor primária *"
            filled
            hint="Formato #RRGGBB"
            :rules="[(v) => /^#[0-9A-Fa-f]{6}$/.test(v ?? '') || 'Cor inválida. Use #RRGGBB']"
            lazy-rules
            no-error-icon
          >
            <template v-slot:append>
              <q-icon name="colorize" class="cursor-pointer">
                <q-popup-proxy cover transition-show="scale" transition-hide="scale">
                  <q-color v-model="form.corPrimaria" no-header-tabs format-model="hex" />
                </q-popup-proxy>
              </q-icon>
            </template>
            <template v-slot:before>
              <div :style="{ background: form.corPrimaria, width: '32px', height: '32px', borderRadius: '4px' }" />
            </template>
          </q-input>

          <q-input
            v-model="form.googleClientId"
            label="Client ID do Google"
            filled
            maxlength="200"
            hint="Ativa o botão Entrar com Google no app. Deixe vazio para usar o padrão do sistema (ou desligar)."
            :rules="[(v) => !v?.trim() || /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(v.trim()) || 'Client ID do Google inválido']"
            lazy-rules
            no-error-icon
          />

          <q-input
            v-model="form.googleMapsKey"
            label="Chave do Google Maps"
            filled
            maxlength="100"
            hint="Mapa do Google para o cliente marcar o local do serviço (Maps JavaScript API). Deixe vazio para usar o padrão do sistema (ou o OpenStreetMap)."
            :rules="[(v) => !v?.trim() || /^AIza[0-9A-Za-z_-]{35}$/.test(v.trim()) || 'Chave do Google Maps inválida']"
            lazy-rules
            no-error-icon
          />

          <div>
            <div class="text-caption text-grey-7 q-mb-xs">Ícone (PNG)</div>
            <div class="row items-center q-gutter-md">
              <q-img v-if="previa" :src="previa" style="width: 72px; height: 72px" fit="contain" />
              <div v-else class="text-grey-6">Sem ícone</div>
              <q-file v-model="arquivo" accept=".png" filled dense label="Escolher PNG" style="min-width: 220px" @rejected="rejeitado">
                <template v-slot:prepend><q-icon name="attach_file" /></template>
              </q-file>
            </div>
          </div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn unelevated no-caps type="submit" color="primary" label="Salvar" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-page>
</template>

<script lang="ts">
import { useQuasar } from "quasar";
import { defineComponent, onMounted, reactive, ref, toRefs, watch } from "vue";
import { ServicosService } from "./servicos.service";

export default defineComponent({
  name: "AparenciaServicos",
  setup() {
    const $q = useQuasar();
    const $service = new ServicosService();

    const data = reactive({
      form: { nomeApp: "", corPrimaria: "#1976D2", googleClientId: "", googleMapsKey: "" },
      iconeArquivoUuid: null as string | null,
      previa: null as string | null,
    });
    const arquivo = ref<File | null>(null);

    async function carregar() {
      const a = await $service.buscarAparencia();
      if (!a) return;
      data.form = { nomeApp: a.nomeApp, corPrimaria: a.corPrimaria, googleClientId: a.googleClientId ?? "", googleMapsKey: a.googleMapsKey ?? "" };
      data.iconeArquivoUuid = a.iconeArquivoUuid;
      data.previa = a.iconeUrl;
    }

    watch(arquivo, (f) => {
      if (f) data.previa = URL.createObjectURL(f);
    });

    function rejeitado() {
      $q.notify({ type: "negative", message: "Envie o ícone em PNG" });
    }

    async function salvar() {
      let iconeArquivoUuid = data.iconeArquivoUuid;
      if (arquivo.value) {
        const novo = await $service.enviarIcone(arquivo.value);
        if (!novo) return;
        iconeArquivoUuid = novo;
      }
      const salvo = await $service.salvarAparencia({
        nomeApp: data.form.nomeApp.trim(),
        corPrimaria: data.form.corPrimaria,
        googleClientId: data.form.googleClientId.trim() || null,
        googleMapsKey: data.form.googleMapsKey.trim() || null,
        ...(iconeArquivoUuid ? { iconeArquivoUuid } : {}),
      });
      if (salvo) {
        arquivo.value = null;
        data.form = { nomeApp: salvo.nomeApp, corPrimaria: salvo.corPrimaria, googleClientId: salvo.googleClientId ?? "", googleMapsKey: salvo.googleMapsKey ?? "" };
        data.iconeArquivoUuid = salvo.iconeArquivoUuid;
        data.previa = salvo.iconeUrl;
      }
    }

    onMounted(() => void carregar());

    return { ...toRefs(data), arquivo, salvar, rejeitado };
  },
});
</script>
