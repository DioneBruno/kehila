<template>
  <q-page class="pagina">
    <div class="text-h6 q-mb-md">Perfil</div>

    <q-form v-if="sessao.pessoa" class="column q-gutter-y-md" @submit.prevent="salvar">
      <q-input :model-value="formatarTelefone(sessao.pessoa.telefone)" outlined readonly label="Celular" hint="O celular não pode ser trocado por aqui" />
      <q-input v-model="form.nome" outlined autocomplete="name" label="Nome" :rules="[(v: string) => !!v?.trim() || 'Informe o nome']" lazy-rules />
      <q-input v-model="form.email" outlined type="email" autocomplete="email" label="E-mail" :rules="[(v: string) => !v || /^\S+@\S+\.\S+$/.test(v) || 'E-mail inválido']" lazy-rules />

      <div class="text-subtitle2">Meu endereço</div>
      <seletor-cidade v-model="cidade" />
      <q-input v-model="form.bairro" outlined label="Bairro" />
      <q-input v-model="form.logradouro" outlined label="Rua" />
      <div class="row q-col-gutter-sm">
        <div class="col-5"><q-input v-model="form.numero" outlined label="Número" /></div>
        <div class="col-7"><q-input v-model="form.complemento" outlined label="Complemento" /></div>
      </div>
      <q-input v-model="form.cep" outlined label="CEP" inputmode="numeric" mask="#####-###" unmasked-value />

      <q-btn type="submit" color="primary" unelevated no-caps label="Salvar" class="botao-grande" :loading="salvando" />
    </q-form>

    <section id="perfil-extras" class="q-my-lg column q-gutter-y-sm">
      <template v-if="sessao.prestador">
        <div class="text-subtitle1">Meu perfil de prestador</div>
        <status-prestador :prestador="sessao.prestador" />
        <q-btn outline color="primary" no-caps icon="edit" label="Ver ou alterar meu perfil de prestador" class="botao-grande" :to="{ name: 'queroTrabalhar' }" />
        <q-btn outline color="primary" no-caps icon="star" label="Minhas avaliações" class="botao-grande" :to="{ name: 'minhas-avaliacoes' }" />
      </template>
      <q-btn v-else color="primary" unelevated no-caps icon="handyman" label="Quero oferecer serviços" class="botao-grande" :to="{ name: 'queroTrabalhar' }" />
    </section>

    <q-btn outline color="negative" label="Sair" class="botao-grande full-width" no-caps :loading="saindo" @click="sair" />
  </q-page>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import { Notify } from "quasar";
import { useRouter } from "vue-router";
import SeletorCidade from "components/SeletorCidade.vue";
import StatusPrestador from "components/StatusPrestador.vue";
import { servicosHttp } from "src/@modules/http/servicos.http";
import type { Cidade } from "src/@modules/servicos/cidade.http";
import { formatarTelefone } from "src/@modules/servicos/formatar";
import { useSessaoStore } from "src/stores/sessao";

const sessao = useSessaoStore();
const router = useRouter();
const saindo = ref(false);
const salvando = ref(false);

const p = sessao.pessoa;
const form = reactive({
  nome: p?.nome ?? "",
  email: p?.email ?? "",
  cep: p?.cep ?? "",
  logradouro: p?.logradouro ?? "",
  numero: p?.numero ?? "",
  complemento: p?.complemento ?? "",
  bairro: p?.bairro ?? "",
});
const cidade = ref<Cidade | null>(p?.cidadeIbge && p.cidade && p.uf ? { ibge: Number(p.cidadeIbge), nome: p.cidade, uf: p.uf } : null);

async function salvar() {
  salvando.value = true;
  try {
    const { pessoa } = await servicosHttp.alterarEu({
      nome: form.nome.trim(),
      email: form.email.trim(),
      endereco: {
        cep: form.cep,
        logradouro: form.logradouro.trim(),
        numero: form.numero.trim(),
        complemento: form.complemento.trim(),
        bairro: form.bairro.trim(),
        cidadeIbge: cidade.value?.ibge ?? null,
      },
    });
    sessao.atualizarPessoa(pessoa);
    Notify.create({ type: "positive", message: "Dados salvos.", position: "bottom" });
  } catch {
    // o erro já foi mostrado
  } finally {
    salvando.value = false;
  }
}

async function sair() {
  saindo.value = true;
  await sessao.sair();
  await router.replace({ name: "entrar" });
}
</script>
