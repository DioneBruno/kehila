<template>
  <q-page class="pagina">
    <div class="row items-center q-mb-md">
      <q-btn flat round icon="arrow_back" aria-label="Voltar" :to="{ name: 'perfil' }" />
      <div class="text-h6">{{ sessao.prestador ? "Meu perfil de prestador" : "Quero oferecer serviços" }}</div>
    </div>

    <status-prestador v-if="sessao.prestador" :prestador="sessao.prestador" class="q-mb-md" />
    <div v-else class="text-grey-8 q-mb-md">Conte quem você é e o que faz. Depois que a empresa aprovar, você passa a receber pedidos.</div>

    <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>

    <q-form v-else class="column q-gutter-y-md" @submit.prevent="salvar">
      <div class="text-subtitle2">Quem é você</div>
      <q-btn-toggle v-model="form.tipo" no-caps unelevated toggle-color="primary" color="white" text-color="primary" :options="[{ label: 'Pessoa física', value: 'PF' }, { label: 'Empresa', value: 'PJ' }]" />
      <q-input
        v-model="form.documento"
        outlined
        inputmode="numeric"
        :label="form.tipo === 'PF' ? 'CPF' : 'CNPJ'"
        :mask="form.tipo === 'PF' ? '###.###.###-##' : '##.###.###/####-##'"
        unmasked-value
        :rules="[(v: string) => soDigitos(v).length === (form.tipo === 'PF' ? 11 : 14) || (form.tipo === 'PF' ? 'Informe o CPF completo' : 'Informe o CNPJ completo')]"
        lazy-rules
      />
      <q-input v-model="form.nome" outlined autocomplete="name" :label="form.tipo === 'PF' ? 'Seu nome' : 'Razão social'" maxlength="150" :rules="[(v: string) => !!v?.trim() || 'Informe o nome']" lazy-rules />
      <q-input v-if="form.tipo === 'PJ'" v-model="form.nomeFantasia" outlined label="Nome fantasia (opcional)" maxlength="150" />

      <div class="text-subtitle2">O que você faz</div>
      <div>
        <q-chip
          v-for="c in categorias"
          :key="c.uuid"
          clickable
          :outline="!form.categoriasUuids.includes(c.uuid)"
          color="primary"
          :text-color="form.categoriasUuids.includes(c.uuid) ? 'white' : 'primary'"
          :icon="form.categoriasUuids.includes(c.uuid) ? 'check' : undefined"
          @click="alternarCategoria(c.uuid)"
        >
          <q-avatar v-if="c.imagemUrl && !form.categoriasUuids.includes(c.uuid)"><img :src="c.imagemUrl" alt="" /></q-avatar>
          {{ c.nome }}
        </q-chip>
      </div>
      <div v-if="tentou && !form.categoriasUuids.length" class="text-negative text-caption">Escolha ao menos uma categoria</div>

      <div class="text-subtitle2">Onde você atende</div>
      <seletor-cidade v-model="cidadeNova" label="Adicionar cidade" @update:model-value="adicionarCidade" />
      <div>
        <q-chip v-for="c in cidades" :key="c.ibge" removable color="primary" text-color="white" :label="`${c.nome} - ${c.uf}`" @remove="removerCidade(c.ibge)" />
      </div>
      <div v-if="tentou && !cidades.length" class="text-negative text-caption">Escolha ao menos uma cidade</div>

      <q-input v-model="form.descricao" outlined type="textarea" autogrow label="Sobre o seu trabalho" hint="Conte sua experiência. Os clientes veem este texto." maxlength="2000" counter />

      <div class="text-subtitle2">Sua foto</div>
      <div class="row items-center q-gutter-x-md">
        <q-avatar size="72px" color="grey-3" text-color="grey-8">
          <img v-if="fotoUrl" :src="fotoUrl" alt="Sua foto" />
          <q-icon v-else name="person" />
        </q-avatar>
        <div class="col column q-gutter-y-xs">
          <captura-midia :limites="marca.limites" :permitir-video="false" :desativado-foto="enviandoFoto" @pronto="enviarFotoPerfil" />
          <q-btn v-if="fotoArquivoUuid" flat no-caps dense color="negative" label="Remover foto" @click="removerFoto" />
        </div>
      </div>

      <div class="text-subtitle2">Fotos dos seus trabalhos</div>
      <q-banner v-if="!sessao.prestador" rounded class="bg-grey-3 text-grey-9">Salve seu perfil para adicionar fotos dos seus trabalhos</q-banner>
      <template v-else>
        <div v-if="portfolio.length" class="row q-col-gutter-sm">
          <div v-for="foto in portfolio" :key="foto" class="col-4 relative-position">
            <midia-arquivo :arquivo-uuid="foto" midia="foto" />
            <q-btn round dense size="sm" color="negative" icon="close" aria-label="Remover foto" class="absolute-top-right q-ma-xs" @click="removerDoPortfolio(foto)" />
          </div>
        </div>
        <div v-else class="text-grey-7">Nenhuma foto ainda.</div>
        <captura-midia :limites="marca.limites" :permitir-video="false" :desativado-foto="!!limitePortfolio && portfolio.length >= limitePortfolio" @pronto="enviarFotoPortfolio" />
        <div v-if="limitePortfolio" class="text-caption text-grey-7">{{ portfolio.length }} de {{ limitePortfolio }} fotos. Toque em Salvar para confirmar as mudanças.</div>
        <q-linear-progress v-if="enviandoPortfolio" indeterminate color="primary" />
      </template>

      <q-btn type="submit" color="primary" unelevated no-caps :label="sessao.prestador ? 'Salvar' : 'Enviar para análise'" class="botao-grande" :loading="salvando" />
    </q-form>

    <confirmar-celular ref="celular" />
  </q-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from "vue";
import { Notify } from "quasar";
import CapturaMidia from "components/CapturaMidia.vue";
import MidiaArquivo from "components/MidiaArquivo.vue";
import SeletorCidade from "components/SeletorCidade.vue";
import StatusPrestador from "components/StatusPrestador.vue";
import { enviarArquivo, urlDoArquivo } from "src/@modules/servicos/arquivo.http";
import type { MidiaPendente } from "src/@modules/servicos/arquivo.http";
import ConfirmarCelular from "components/ConfirmarCelular.vue";
import { celularNecessario } from "src/boot/axios";
import { categoriaHttp } from "src/@modules/servicos/categoria.http";
import type { Categoria } from "src/@modules/servicos/categoria.http";
import type { Cidade } from "src/@modules/servicos/cidade.http";
import { confirmar } from "src/@modules/servicos/confirmar";
import { soDigitos } from "src/@modules/servicos/formatar";
import { liberarMidia } from "src/@modules/servicos/midia";
import { mensagemDoErro, prestadorHttp } from "src/@modules/servicos/prestador.http";
import { useMarcaStore } from "src/stores/marca";
import { useSessaoStore } from "src/stores/sessao";

const sessao = useSessaoStore();
const marca = useMarcaStore();

const celular = ref<InstanceType<typeof ConfirmarCelular> | null>(null);
const carregando = ref(true);
const salvando = ref(false);
const tentou = ref(false);
const categorias = ref<Categoria[]>([]);

const form = reactive<{ tipo: "PF" | "PJ"; documento: string; nome: string; nomeFantasia: string; descricao: string; categoriasUuids: string[] }>({
  tipo: "PF",
  documento: "",
  nome: "",
  nomeFantasia: "",
  descricao: "",
  categoriasUuids: [],
});
const cidades = ref<Cidade[]>([]);
const cidadeNova = ref<Cidade | null>(null);
const fotoArquivoUuid = ref<string | null>(null);
const fotoUrl = ref("");
const enviandoFoto = ref(false);
const portfolio = ref<string[]>([]);
const enviandoPortfolio = ref(false);

const limitePortfolio = computed(() => marca.limites?.portfolioMaxFotos ?? 0);

function preencher() {
  const pessoa = sessao.pessoa;
  const prestador = sessao.prestador;
  form.tipo = pessoa?.tipo ?? "PF";
  form.documento = soDigitos(pessoa?.documento);
  form.nome = pessoa?.nome ?? "";
  form.nomeFantasia = prestador?.nomeFantasia ?? "";
  form.descricao = prestador?.descricao ?? "";
  form.categoriasUuids = prestador?.categorias.map((c) => c.uuid) ?? [];
  cidades.value = prestador?.cidades.map((c) => ({ ibge: c.ibge, nome: c.nome, uf: c.uf })) ?? [];
  fotoArquivoUuid.value = prestador?.fotoArquivoUuid ?? null;
  portfolio.value = [...(prestador?.portfolioUuids ?? [])];
  void atualizarFotoUrl();
}

async function atualizarFotoUrl() {
  fotoUrl.value = "";
  if (!fotoArquivoUuid.value) return;
  try {
    fotoUrl.value = await urlDoArquivo(fotoArquivoUuid.value);
  } catch {
    // sem a miniatura; a foto continua salva
  }
}

function alternarCategoria(uuid: string) {
  const i = form.categoriasUuids.indexOf(uuid);
  if (i >= 0) form.categoriasUuids.splice(i, 1);
  else form.categoriasUuids.push(uuid);
}

function adicionarCidade(cidade: Cidade | null) {
  if (cidade && !cidades.value.some((c) => c.ibge === cidade.ibge)) cidades.value.push(cidade);
  void nextTick(() => (cidadeNova.value = null));
}

function removerCidade(ibge: number) {
  cidades.value = cidades.value.filter((c) => c.ibge !== ibge);
}

async function enviarFotoPerfil(item: MidiaPendente) {
  enviandoFoto.value = true;
  try {
    fotoArquivoUuid.value = await enviarArquivo(item, "foto_pessoa", null);
    await atualizarFotoUrl();
  } catch (e: any) {
    Notify.create({ type: "negative", message: mensagemDoErro(e, e?.message), position: "bottom" });
  } finally {
    liberarMidia(item);
    enviandoFoto.value = false;
  }
}

function removerFoto() {
  fotoArquivoUuid.value = null;
  fotoUrl.value = "";
}

async function enviarFotoPortfolio(item: MidiaPendente) {
  enviandoPortfolio.value = true;
  try {
    portfolio.value.push(await enviarArquivo(item, "portfolio", null));
  } catch (e: any) {
    Notify.create({ type: "negative", message: mensagemDoErro(e, e?.message), position: "bottom" });
  } finally {
    liberarMidia(item);
    enviandoPortfolio.value = false;
  }
}

function removerDoPortfolio(uuid: string) {
  portfolio.value = portfolio.value.filter((u) => u !== uuid);
}

/** Aprovado que muda tipo, documento ou nome volta para análise (regra do backend). */
function mudouDadosSensiveis(): boolean {
  const p = sessao.pessoa;
  if (!p) return false;
  return p.tipo !== form.tipo || soDigitos(p.documento) !== soDigitos(form.documento) || p.nome !== form.nome.trim();
}

async function salvar() {
  tentou.value = true;
  if (!form.categoriasUuids.length || !cidades.value.length) return;
  if (sessao.prestador?.status === "aprovado" && mudouDadosSensiveis()) {
    if (!(await confirmar("Alterar dados?", "Alterar esses dados envia seu perfil para nova análise", "Salvar mesmo assim", "Voltar"))) return;
  }
  // Quem entrou pelo Google ainda pode não ter celular: confirma antes de criar o perfil de prestador.
  if (!sessao.prestador && !sessao.pessoa?.telefone && !(await celular.value?.abrir())) return;
  salvando.value = true;
  try {
    // Sem prestador ainda, o portfólio não existe: só vai depois do primeiro salvamento.
    const input = {
      tipo: form.tipo,
      documento: soDigitos(form.documento),
      nome: form.nome.trim(),
      ...(form.tipo === "PJ" ? { nomeFantasia: form.nomeFantasia.trim() } : {}),
      descricao: form.descricao.trim(),
      categoriasUuids: form.categoriasUuids,
      cidadesIbge: cidades.value.map((c) => c.ibge),
      fotoArquivoUuid: fotoArquivoUuid.value,
      ...(sessao.prestador ? { portfolioUuids: portfolio.value } : {}),
    };
    try {
      await prestadorHttp.salvar(input);
    } catch (error: any) {
      if (!celularNecessario(error) || !(await celular.value?.abrir())) throw error;
      await prestadorHttp.salvar(input);
    }
    const primeira = !sessao.prestador;
    await sessao.carregarEu();
    preencher();
    Notify.create({
      type: "positive",
      message: primeira ? "Perfil enviado para análise. Agora você pode adicionar fotos dos seus trabalhos." : "Perfil salvo.",
      position: "bottom",
    });
  } catch {
    // o erro já foi mostrado
  } finally {
    salvando.value = false;
  }
}

onMounted(async () => {
  try {
    await sessao.carregarEu();
    categorias.value = await categoriaHttp.listar();
  } catch {
    // o erro já foi mostrado
  }
  preencher();
  carregando.value = false;
});
</script>
