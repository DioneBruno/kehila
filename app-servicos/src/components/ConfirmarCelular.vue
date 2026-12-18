<template>
  <q-dialog v-model="aberto" persistent @hide="encerrar">
    <q-card class="full-width" style="max-width: 420px">
      <q-card-section class="row items-center no-wrap">
        <div class="text-h6 col">Confirme seu celular</div>
        <q-btn flat round icon="close" aria-label="Fechar" v-close-popup />
      </q-card-section>

      <q-card-section>
        <q-form v-if="!telefoneEnviado" class="column q-gutter-y-md" @submit.prevent="pedir">
          <div class="text-body1">Para continuar precisamos confirmar o seu celular. Enviaremos um código por SMS.</div>
          <q-input
            v-model="telefone"
            outlined
            autofocus
            label="Seu celular"
            type="tel"
            inputmode="tel"
            autocomplete="tel-national"
            mask="(##) #####-####"
            unmasked-value
            :rules="[(v: string) => [10, 11].includes(v?.length) || 'Informe o DDD e o número']"
            lazy-rules
          />
          <q-btn type="submit" color="primary" label="Receber código" class="botao-grande" no-caps unelevated :loading="enviando" />
        </q-form>

        <q-form v-else class="column q-gutter-y-md" @submit.prevent="confirmar">
          <div class="text-body1">
            Enviamos um código de 6 dígitos por SMS para <strong>{{ telefoneEnviado }}</strong>.
          </div>
          <q-input
            v-model="codigo"
            outlined
            autofocus
            label="Código"
            inputmode="numeric"
            autocomplete="one-time-code"
            mask="######"
            unmasked-value
            input-class="text-h5 text-center"
            :rules="[(v: string) => v?.length === 6 || 'Digite os 6 dígitos']"
            lazy-rules
          />
          <q-btn type="submit" color="primary" label="Confirmar" class="botao-grande" no-caps unelevated :loading="enviando" />
          <div class="row justify-between items-center">
            <q-btn flat no-caps color="primary" label="Trocar celular" @click="voltar" />
            <q-btn
              flat
              no-caps
              color="primary"
              :disable="espera > 0"
              :label="espera > 0 ? `Reenviar código (${espera}s)` : 'Reenviar código'"
              @click="reenviar"
            />
          </div>
        </q-form>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { servicosHttp } from "src/@modules/http/servicos.http";
import type { Pessoa } from "src/@modules/http/servicos.http";
import { useSessaoStore } from "src/stores/sessao";

const emit = defineEmits<{ confirmado: [pessoa: Pessoa] }>();
const sessao = useSessaoStore();

const aberto = ref(false);
const telefone = ref("");
const telefoneEnviado = ref("");
const codigo = ref("");
const enviando = ref(false);
const espera = ref(0);

let resolver: ((confirmou: boolean) => void) | null = null;
let confirmou = false;

const relogio = setInterval(() => {
  if (espera.value > 0) espera.value -= 1;
}, 1000);
onBeforeUnmount(() => clearInterval(relogio));

/** Abre a confirmação; resolve `true` quando o celular foi confirmado e `false` se a pessoa desistiu. */
function abrir(): Promise<boolean> {
  telefone.value = "";
  telefoneEnviado.value = "";
  codigo.value = "";
  espera.value = 0;
  confirmou = false;
  aberto.value = true;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

function encerrar() {
  resolver?.(confirmou);
  resolver = null;
}

async function pedir() {
  enviando.value = true;
  try {
    const resposta = await servicosHttp.pedirCelular(telefone.value);
    telefoneEnviado.value = resposta.telefone;
    codigo.value = "";
    espera.value = 60;
  } catch {
    // o erro já foi mostrado
  } finally {
    enviando.value = false;
  }
}

async function reenviar() {
  try {
    await servicosHttp.pedirCelular(telefone.value);
    espera.value = 60;
  } catch {
    // o erro já foi mostrado
  }
}

function voltar() {
  telefoneEnviado.value = "";
  codigo.value = "";
}

async function confirmar() {
  if (codigo.value.length !== 6) return;
  enviando.value = true;
  try {
    const { pessoa } = await servicosHttp.confirmarCelular(codigo.value);
    sessao.atualizarPessoa(pessoa);
    confirmou = true;
    emit("confirmado", pessoa);
    aberto.value = false;
  } catch {
    // o erro já foi mostrado
    codigo.value = "";
  } finally {
    enviando.value = false;
  }
}

defineExpose({ abrir });
</script>
