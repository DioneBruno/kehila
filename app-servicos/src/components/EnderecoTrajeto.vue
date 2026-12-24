<template>
  <q-dialog v-model="aberto" :maximized="$q.screen.lt.sm" @hide="desistir">
    <q-card class="endereco-card">
      <q-card-section class="row items-center q-pb-sm">
        <div class="text-h6 col">{{ titulo }}</div>
        <q-btn
          v-close-popup
          flat
          round
          dense
          icon="close"
          aria-label="Fechar"
        />
      </q-card-section>
      <q-form @submit.prevent="localizar">
        <q-card-section class="column q-gutter-y-sm q-pt-none">
          <div class="text-body2 text-grey-8">
            Informe o endereço e depois confirme o ponto no mapa.
          </div>
          <seletor-cidade
            v-model="form.cidade"
            :rules="[(v: unknown) => !!v || 'Escolha a cidade']"
          />
          <q-input
            v-model="form.logradouro"
            outlined
            label="Rua"
            maxlength="150"
            :rules="[(v: string) => !!v?.trim() || 'Informe a rua']"
            lazy-rules
          />
          <div class="row q-col-gutter-sm">
            <div class="col-5">
              <q-input
                v-model="form.numero"
                outlined
                label="Número"
                maxlength="20"
              />
            </div>
            <div class="col-7">
              <q-input
                v-model="form.complemento"
                outlined
                label="Complemento"
                maxlength="80"
              />
            </div>
          </div>
          <q-input
            v-model="form.bairro"
            outlined
            label="Bairro (opcional)"
            maxlength="80"
          />
        </q-card-section>
        <q-card-actions align="right" class="q-px-md q-pb-md">
          <q-btn v-close-popup flat no-caps color="primary" label="Cancelar" />
          <q-btn
            type="submit"
            unelevated
            no-caps
            color="primary"
            label="Continuar"
            :loading="buscando"
          />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import { Notify, useQuasar } from "quasar";
import SeletorCidade from "components/SeletorCidade.vue";
import type { Cidade } from "src/@modules/servicos/cidade.http";
import {
  localizarEndereco,
  type EnderecoDigitado,
  type EnderecoLocalizado,
} from "src/@modules/servicos/geocodificar";

export type EnderecoEscolhido = EnderecoLocalizado & {
  endereco: EnderecoDigitado;
};

const $q = useQuasar();
const aberto = ref(false);
const buscando = ref(false);
const titulo = ref("");
const form = reactive({
  cidade: null as Cidade | null,
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
});
let resolver: ((e: EnderecoEscolhido | null) => void) | null = null;

/** Pede o endereço (preenchido com `inicial`); resolve com ele e o ponto achado, ou null se a pessoa desistiu. */
function abrir(
  rotulo: string,
  inicial: Partial<EnderecoDigitado> | null,
): Promise<EnderecoEscolhido | null> {
  titulo.value = rotulo;
  Object.assign(form, {
    cidade: inicial?.cidade ?? null,
    logradouro: inicial?.logradouro ?? "",
    numero: inicial?.numero ?? "",
    complemento: inicial?.complemento ?? "",
    bairro: inicial?.bairro ?? "",
  });
  aberto.value = true;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

async function localizar() {
  if (!form.cidade || buscando.value) return;
  const endereco: EnderecoDigitado = {
    cidade: form.cidade,
    logradouro: form.logradouro.trim(),
    numero: form.numero.trim(),
    complemento: form.complemento.trim(),
    bairro: form.bairro.trim(),
  };
  const minha = resolver;
  buscando.value = true;
  try {
    const achado = await localizarEndereco(endereco);
    // Fechou (ou reabriu) enquanto a busca respondia.
    if (!minha || minha !== resolver) return;
    if (!achado)
      return avisar(
        "Endereço não encontrado. Confira os dados ou use a opção No mapa.",
      );
    resolver = null;
    aberto.value = false;
    minha({ ...achado, endereco });
  } catch {
    if (minha === resolver)
      avisar(
        "Não foi possível buscar o endereço. Tente de novo ou use a opção No mapa.",
      );
  } finally {
    buscando.value = false;
  }
}

function avisar(message: string) {
  Notify.create({ type: "negative", message, position: "bottom" });
}

function desistir() {
  resolver?.(null);
  resolver = null;
}

defineExpose({ abrir });
</script>

<style scoped>
.endereco-card {
  width: 520px;
  max-width: 100vw;
}
</style>
