<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Painel</p>
        <p class="text-caption text-grey-6 q-ma-none">Vencimentos, reajustes e imóveis livres</p>
      </div>
    </div>

    <div v-if="painel" class="row q-col-gutter-sm q-mb-md">
      <div class="col-6 col-md-2">
        <q-card
          flat
          bordered
          v-ripple
          class="cursor-pointer text-center"
          :class="{ 'bg-red-1': painel.contasVencidas > 0 }"
          @click="abrirAgenda"
        >
          <q-card-section class="q-pa-md">
            <div
              class="text-h4 text-weight-bold"
              :class="painel.contasVencidas > 0 ? 'text-negative' : 'text-primary'"
            >
              {{ painel.contasVencidas }}
            </div>
            <div class="text-caption text-grey-7">Contas vencidas</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-6 col-md-2">
        <q-card
          flat
          bordered
          v-ripple
          class="cursor-pointer text-center"
          :class="{ 'bg-red-1': painel.alugueisAtrasados.quantidade > 0 }"
          @click="abrirAtrasados"
        >
          <q-card-section class="q-pa-md">
            <div
              class="text-h4 text-weight-bold"
              :class="painel.alugueisAtrasados.quantidade > 0 ? 'text-negative' : 'text-primary'"
            >
              {{ painel.alugueisAtrasados.quantidade }}
            </div>
            <div class="text-caption text-grey-7">Aluguéis em atraso</div>
            <div class="text-caption text-grey-7">
              {{ formatarMoeda(painel.alugueisAtrasados.total) }}
            </div>
          </q-card-section>
        </q-card>
      </div>
      <div v-for="c in cards" :key="c.chave" class="col-6 col-md-2">
        <q-card
          flat
          bordered
          v-ripple
          class="cursor-pointer text-center"
          :class="{ 'bg-red-1': c.chave === 'vencidos' && c.total > 0 }"
          :style="selecionado === c.chave ? 'outline: 2px solid var(--q-primary)' : undefined"
          @click="selecionado = c.chave"
        >
          <q-card-section class="q-pa-md">
            <div
              class="text-h4 text-weight-bold"
              :class="c.chave === 'vencidos' && c.total > 0 ? 'text-negative' : 'text-primary'"
            >
              {{ c.total }}
            </div>
            <div class="text-caption text-grey-7">{{ c.titulo }}</div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <q-card
      v-if="painel"
      flat
      bordered
      v-ripple
      class="cursor-pointer q-mb-md"
      :class="{ 'bg-red-1': painel.documentosVencidos > 0 }"
      @click="abrirDocumentos"
    >
      <q-card-section class="row items-center q-py-sm">
        <q-icon name="folder_open" size="sm" color="grey-7" class="q-mr-sm" />
        <span class="text-weight-medium">
          Documentos vencidos (<span
            :class="painel.documentosVencidos > 0 ? 'text-negative text-weight-bold' : ''"
            >{{ painel.documentosVencidos }}</span
          >) · vencem em 30 dias ({{ painel.documentosVencendo }})
        </span>
      </q-card-section>
    </q-card>

    <q-banner
      v-if="painel && painel.lancamentosPendentes.quantidade > 0"
      rounded
      class="bg-orange-1 text-grey-9 q-mb-md"
    >
      Aluguéis que vencem em {{ labelCompetencia(painel.lancamentosPendentes.mesVencimento) }} não
      gerados ({{ painel.lancamentosPendentes.quantidade }})
      <template #action>
        <q-btn flat no-caps color="primary" label="Gerar" @click="gerarAberto = true" />
      </template>
    </q-banner>

    <q-card v-if="painel" flat bordered>
      <q-card-section>
        <p class="text-subtitle1 text-weight-bold q-ma-none">{{ cardAtual?.titulo }}</p>
      </q-card-section>
      <q-separator />
      <p v-if="!linhas.length" class="text-grey-6 q-pa-md q-ma-none">Nada por aqui.</p>
      <q-list v-else separator>
        <q-item v-for="l in linhas" :key="l.uuid" clickable v-ripple :to="l.to">
          <q-item-section>
            <q-item-label>{{ l.titulo }}</q-item-label>
            <q-item-label caption>{{ l.subtitulo }}</q-item-label>
          </q-item-section>
          <q-item-section v-if="l.reajustar" side @click.stop.prevent>
            <q-btn
              outline
              dense
              no-caps
              color="teal"
              label="Aplicar reajuste"
              @click="reajustarAlvo = l.reajustar"
            />
          </q-item-section>
          <q-item-section v-if="l.detalhe" side>
            <q-item-label :class="l.destaque ? 'text-negative text-weight-bold' : ''">
              {{ l.detalhe }}
            </q-item-label>
            <q-item-label v-if="l.detalhe2" caption>{{ l.detalhe2 }}</q-item-label>
          </q-item-section>
        </q-item>
      </q-list>
    </q-card>

    <contrato-reajuste-dialog
      v-if="reajustarAlvo"
      :model-value="true"
      :contrato="reajustarAlvo"
      @update:model-value="reajustarAlvo = null"
      @reajustado="carregar"
    />
    <aluguel-gerar-dialog
      v-if="painel"
      v-model="gerarAberto"
      :mes-vencimento="painel.lancamentosPendentes.mesVencimento"
      @gerado="carregar"
    />
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, reactive, ref, toRefs } from "vue";
import { useRouter } from "vue-router";
import type { ContratoResumo, PainelImoveis } from "src/@modules/imoveis/painel.http";
import AluguelGerarDialog from "./aluguelGerarDialog.vue";
import ContratoReajusteDialog from "./contratoReajusteDialog.vue";
import {
  ImoveisService,
  formatarData,
  formatarMoeda,
  labelCompetencia,
  labelIndice,
} from "./imoveis.service";

type Chave = Exclude<
  keyof PainelImoveis,
  | "contasVencidas"
  | "alugueisAtrasados"
  | "lancamentosPendentes"
  | "documentosVencidos"
  | "documentosVencendo"
>;

const TITULOS: Record<Chave, string> = {
  vencidos: "Vencidos",
  vence0a30: "Vencem em 0–30 dias",
  vence31a60: "Vencem em 31–60 dias",
  vence61a90: "Vencem em 61–90 dias",
  reajustesMes: "Reajustes no mês",
  imoveisLivres: "Imóveis livres",
};
const CURTOS: Record<Chave, string> = {
  vencidos: "Vencidos",
  vence0a30: "0–30 dias",
  vence31a60: "31–60 dias",
  vence61a90: "61–90 dias",
  reajustesMes: "Reajustes no mês",
  imoveisLivres: "Livres",
};
const ORDEM: Chave[] = [
  "vencidos",
  "vence0a30",
  "vence31a60",
  "vence61a90",
  "reajustesMes",
  "imoveisLivres",
];

export default defineComponent({
  name: "ImoveisPainel",
  components: { AluguelGerarDialog, ContratoReajusteDialog },
  setup() {
    const $router = useRouter();
    const $service = new ImoveisService();
    const data = reactive({
      painel: null as PainelImoveis | null,
      selecionado: ref<Chave>("vence0a30"),
      gerarAberto: false,
      reajustarAlvo: null as ContratoResumo | null,
    });

    const cards = computed(() =>
      ORDEM.map((chave) => ({
        chave,
        titulo: CURTOS[chave],
        total: data.painel?.[chave].length ?? 0,
      })),
    );
    const cardAtual = computed(() => ({ titulo: TITULOS[data.selecionado] }));

    const linhas = computed(() => {
      const painel = data.painel;
      if (!painel) return [];
      if (data.selecionado === "imoveisLivres") {
        return painel.imoveisLivres.map((i) => ({
          uuid: i.uuid,
          titulo: i.identificacao,
          subtitulo: i.proprietarioNome,
          detalhe: "",
          detalhe2: "",
          destaque: false,
          reajustar: null as ContratoResumo | null,
          to: { name: "imoveis.imoveis.detalhe", params: { uuid: i.uuid } },
        }));
      }
      const vencidos = data.selecionado === "vencidos";
      return (painel[data.selecionado] as ContratoResumo[]).map((c) => ({
        uuid: c.uuid,
        titulo: c.imovelIdentificacao,
        subtitulo: `${c.inquilinoNome} · ${c.proprietarioNome}`,
        detalhe:
          data.selecionado === "reajustesMes"
            ? `${labelIndice(c.indiceReajuste)} · ${formatarMoeda(c.valorAluguel)}`
            : `Fim em ${formatarData(c.fim)}`,
        detalhe2: data.selecionado === "reajustesMes" ? "" : formatarMoeda(c.valorAluguel),
        destaque: vencidos,
        reajustar: data.selecionado === "reajustesMes" ? c : null,
        to: { name: "imoveis.contratos.detalhe", params: { uuid: c.uuid } },
      }));
    });

    async function carregar() {
      data.painel = await $service.buscarPainel();
    }

    onMounted(async () => {
      await carregar();
      // Abre no que exige ação: vencidos, se houver; senão o que vence nos próximos 30 dias.
      if (data.painel?.vencidos.length) data.selecionado = "vencidos";
    });

    function abrirAtrasados() {
      void $router.push({ name: "imoveis.alugueis", query: { situacao: "atrasado" } });
    }

    function abrirDocumentos() {
      const soVencendo = data.painel?.documentosVencidos === 0 && (data.painel?.documentosVencendo ?? 0) > 0;
      void $router.push({
        name: "imoveis.documentos",
        query: { situacao: soVencendo ? "vence_em_breve" : "vencido" },
      });
    }

    function abrirAgenda() {
      void $router.push({ name: "imoveis.agenda" });
    }

    return {
      ...toRefs(data),
      cards,
      cardAtual,
      linhas,
      carregar,
      abrirAgenda,
      abrirDocumentos,
      abrirAtrasados,
      formatarMoeda,
      labelCompetencia,
    };
  },
});
</script>
