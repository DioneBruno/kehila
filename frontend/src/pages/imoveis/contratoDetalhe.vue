<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-lg">
      <q-btn
        flat
        round
        dense
        icon="arrow_back"
        color="grey-7"
        :to="{ name: 'imoveis.contratos' }"
        class="q-mr-sm"
      />
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">
          {{ contrato ? titulo : "Carregando..." }}
        </p>
        <div v-if="contrato" class="q-mt-xs">
          <q-badge
            :color="corStatus(contrato.status)"
            :label="labelStatus(contrato.status)"
            class="q-mr-xs"
          />
          <span class="text-caption text-grey-7">{{ contrato.inquilinoNome }}</span>
        </div>
      </div>
      <div v-if="contrato && vigente" class="col-auto row q-gutter-sm">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="autorenew"
          label="Renovar"
          @click="abrir('renovacao')"
        />
        <q-btn
          unelevated
          no-caps
          color="teal"
          icon="trending_up"
          label="Reajustar"
          @click="reajusteAberto = true"
        />
        <q-btn
          unelevated
          no-caps
          color="blue-6"
          icon="edit_note"
          label="Aditivo"
          @click="abrir('aditivo')"
        />
        <q-btn
          outline
          no-caps
          color="grey-8"
          icon="event_busy"
          label="Encerrar"
          @click="abrir('encerramento')"
        />
        <q-btn
          outline
          no-caps
          color="negative"
          icon="gavel"
          label="Rescindir"
          @click="abrir('rescisao')"
        />
      </div>
    </div>

    <div v-if="naoEncontrado" class="text-center text-grey-6 q-pa-xl">
      <q-icon name="description" size="48px" />
      <p class="q-mt-md">Contrato não encontrado.</p>
      <q-btn flat color="primary" label="Voltar para a lista" :to="{ name: 'imoveis.contratos' }" />
    </div>

    <div v-if="contrato" class="row q-col-gutter-md">
      <div class="col-12 col-md-8">
        <q-form ref="formRef" greedy @submit.prevent="salvar">
          <q-card flat bordered>
            <q-card-section>
              <div class="row items-center justify-between q-mb-md">
                <p class="text-subtitle1 text-weight-bold q-ma-none">Dados vigentes</p>
                <template v-if="vigente">
                  <q-btn
                    v-if="!editando"
                    flat
                    dense
                    icon="edit"
                    label="Editar"
                    color="primary"
                    @click="editando = true"
                  />
                  <div v-else class="row q-gutter-sm">
                    <q-btn flat dense label="Cancelar" color="grey-7" @click="cancelarEdicao" />
                    <q-btn
                      unelevated
                      dense
                      type="submit"
                      label="Salvar"
                      color="primary"
                      icon="save"
                    />
                  </div>
                </template>
              </div>
              <contrato-form :form="form" :readonly="!editando" edicao />
            </q-card-section>
          </q-card>
        </q-form>
      </div>

      <div class="col-12 col-md-4">
        <q-card flat bordered>
          <q-card-section>
            <p class="text-subtitle1 text-weight-bold q-ma-none q-mb-sm">Resumo</p>
            <q-list dense>
              <q-item>
                <q-item-section>
                  <q-item-label caption>Imóvel</q-item-label>
                  <q-item-label>
                    <router-link
                      class="text-primary"
                      :to="{
                        name: 'imoveis.imoveis.detalhe',
                        params: { uuid: contrato.imovelUuid },
                      }"
                    >
                      {{ contrato.imovelIdentificacao }}
                    </router-link>
                  </q-item-label>
                </q-item-section>
              </q-item>
              <q-item>
                <q-item-section>
                  <q-item-label caption>Proprietário</q-item-label>
                  <q-item-label>{{ contrato.proprietarioNome }}</q-item-label>
                </q-item-section>
              </q-item>
              <q-item>
                <q-item-section>
                  <q-item-label caption>Aluguel</q-item-label>
                  <q-item-label>{{ formatarMoeda(contrato.valorAluguel) }}</q-item-label>
                </q-item-section>
              </q-item>
              <q-item>
                <q-item-section>
                  <q-item-label caption>Período</q-item-label>
                  <q-item-label>
                    {{ formatarData(contrato.inicio) }} a {{ formatarData(contrato.fim) }}
                  </q-item-label>
                </q-item-section>
              </q-item>
              <q-item>
                <q-item-section>
                  <q-item-label caption>Vencimento da competência</q-item-label>
                  <q-item-label>{{
                    labelVencimentoCompetencia(contrato.vencimentoCompetencia)
                  }}</q-item-label>
                </q-item-section>
              </q-item>
              <q-item v-if="contrato.encerradoEm">
                <q-item-section>
                  <q-item-label caption>Encerrado em</q-item-label>
                  <q-item-label>{{ formatarData(contrato.encerradoEm) }}</q-item-label>
                </q-item-section>
              </q-item>
            </q-list>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-12">
        <contas-do-vinculo
          :contrato-uuid="contrato.uuid"
          :imovel-uuid-do-contrato="contrato.imovelUuid"
        />
      </div>

      <div class="col-12">
        <documentos-do-vinculo :contrato-uuid="contrato.uuid" />
      </div>

      <div class="col-12">
        <q-card flat bordered>
          <q-card-section>
            <div class="row items-center q-mb-sm q-col-gutter-sm">
              <p class="col text-subtitle1 text-weight-bold q-ma-none">Aluguéis</p>
              <div class="col-auto row items-center q-gutter-sm">
                <q-input
                  v-model="mesGerar"
                  label="Competência"
                  mask="####-##"
                  placeholder="AAAA-MM"
                  dense
                  filled
                  style="width: 130px"
                  :error="!mesGerarValido && mesGerar !== ''"
                  hide-bottom-space
                  no-error-icon
                />
                <q-btn
                  outline
                  no-caps
                  color="primary"
                  icon="add"
                  label="Gerar mês"
                  :disable="!mesGerarValido"
                  @click="gerarMes"
                />
                <q-btn
                  v-if="contrato.status === 'vigente'"
                  outline
                  no-caps
                  color="primary"
                  icon="playlist_add"
                  label="Gerar até o fim"
                  @click="gerarAteFim"
                >
                  <q-tooltip>Gera todos os aluguéis até {{ formatarData(contrato.fim) }}</q-tooltip>
                </q-btn>
                <q-btn
                  v-if="contrato.status === 'vigente'"
                  outline
                  no-caps
                  color="primary"
                  icon="sync"
                  label="Recalcular"
                  @click="recalcular"
                >
                  <q-tooltip>
                    Aplica o vencimento, a multa, os juros e o desconto atuais do contrato aos aluguéis a vencer
                  </q-tooltip>
                </q-btn>
              </div>
              <q-btn
                flat
                no-caps
                dense
                color="primary"
                label="Ver todos"
                :to="{ name: 'imoveis.alugueis', query: { contratoUuid: contrato.uuid } }"
              />
            </div>
            <p v-if="!alugueis.length" class="text-grey-6 q-ma-none">Nenhum lançamento.</p>
            <q-list v-else separator>
              <q-item v-for="a in alugueis" :key="a.uuid">
                <q-item-section>
                  <q-item-label>
                    {{ labelCompetencia(a.competencia) }}
                    <q-badge
                      :color="corAluguelSituacao(a.situacao)"
                      :label="labelAluguelSituacao(a.situacao)"
                      class="q-ml-sm"
                    />
                    <q-badge
                      v-if="seloFinanceiro(a)"
                      outline
                      color="primary"
                      :label="seloFinanceiro(a)"
                      class="q-ml-xs"
                    />
                  </q-item-label>
                  <q-item-label caption>
                    Vence em {{ formatarData(a.vencimento) }}
                    <template v-if="a.pagoEm">
                      · Pago em {{ formatarData(a.pagoEm) }}
                      <template v-if="textoPagamento(a)"> · {{ textoPagamento(a) }}</template>
                    </template>
                    <template v-else-if="a.diasAtraso > 0"> · {{ a.diasAtraso }} dia(s) de atraso</template>
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <q-item-label class="text-weight-medium">
                    {{ formatarMoeda(a.situacao === "pago" ? a.valorPago : a.valorAtualizado) }}
                  </q-item-label>
                  <q-item-label v-if="a.situacao !== 'pago'" caption>
                    <q-btn
                      flat
                      dense
                      no-caps
                      size="sm"
                      color="primary"
                      label="Dar baixa"
                      @click="baixaAlvo = a"
                    />
                  </q-item-label>
                  <q-item-label caption>
                    <aluguel-financeiro-acoes compacto :aluguel="a" @alterado="carregarAlugueis" />
                  </q-item-label>
                </q-item-section>
              </q-item>
            </q-list>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-12">
        <q-card flat bordered>
          <q-card-section>
            <p class="text-subtitle1 text-weight-bold q-ma-none q-mb-sm">Histórico</p>
            <p v-if="!eventos.length" class="text-grey-6 q-ma-none">Nenhum evento registrado.</p>
            <q-list v-else separator>
              <q-item v-for="e in eventos" :key="e.uuid">
                <q-item-section>
                  <q-item-label>
                    <q-badge
                      :color="corEvento(e.tipo)"
                      :label="labelEvento(e.tipo)"
                      class="q-mr-sm"
                    />
                    {{ formatarData(e.data) }}
                  </q-item-label>
                  <q-item-label class="q-mt-xs">{{ e.descricao }}</q-item-label>
                  <q-item-label v-if="e.fimNovo" caption>
                    Fim: {{ formatarData(e.fimAnterior) }} → {{ formatarData(e.fimNovo) }}
                  </q-item-label>
                  <q-item-label v-if="e.valorNovo !== null" caption>
                    Aluguel: {{ formatarMoeda(e.valorAnterior) }} → {{ formatarMoeda(e.valorNovo) }}
                  </q-item-label>
                  <q-item-label v-if="e.multaValor !== null" caption>
                    Multa rescisória: {{ formatarMoeda(e.multaValor) }}
                  </q-item-label>
                  <q-item-label v-if="e.percentual !== null" caption>
                    Percentual: {{ e.percentual }}%
                  </q-item-label>
                  <q-item-label caption>
                    {{ e.criadoPorNome || "Sistema" }} · {{ formatarDataHora(e.createdAt) }}
                  </q-item-label>
                </q-item-section>
              </q-item>
            </q-list>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <contrato-evento-dialog
      v-if="contrato"
      v-model="dialogo"
      :tipo="tipoEvento"
      :contrato="contrato"
      @salvo="carregar"
    />
    <contrato-reajuste-dialog
      v-if="contrato"
      v-model="reajusteAberto"
      :contrato="contrato"
      @reajustado="carregar"
    />
    <aluguel-baixa-dialog
      v-if="baixaAlvo"
      :model-value="true"
      :aluguel="baixaAlvo"
      @update:model-value="baixaAlvo = null"
      @pago="carregarAlugueis"
    />
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, reactive, ref, toRefs, watch } from "vue";
import { useRoute } from "vue-router";
import type { Aluguel } from "src/@modules/imoveis/aluguel.http";
import type {
  Contrato,
  ContratoEvento,
  ContratoEventoManualTipo,
} from "src/@modules/imoveis/contrato.http";
import ContasDoVinculo from "src/components/ContasDoVinculo.vue";
import DocumentosDoVinculo from "src/components/DocumentosDoVinculo.vue";
import AluguelBaixaDialog from "./aluguelBaixaDialog.vue";
import AluguelFinanceiroAcoes from "./aluguelFinanceiroAcoes.vue";
import ContratoReajusteDialog from "./contratoReajusteDialog.vue";
import ContratoEventoDialog from "./contratoEventoDialog.vue";
import ContratoForm, { contratoFormParaEdicao, novoContratoForm } from "./contratoForm.vue";
import { hoje } from "./contaForm.vue";

/** Último dia do mês seguinte a hoje, 'YYYY-MM-DD'. */
function fimDoMesSeguinte(): string {
  const [ano, mes] = hoje().split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(ano, mes + 1, 0));
  return d.toISOString().slice(0, 10);
}
import {
  ImoveisService,
  corAluguelSituacao,
  corEvento,
  corStatus,
  formatarData,
  formatarDataHora,
  formatarMoeda,
  labelAluguelSituacao,
  seloFinanceiro,
  labelCompetencia,
  textoPagamento,
  labelEvento,
  labelVencimentoCompetencia,
  labelStatus,
} from "./imoveis.service";

export default defineComponent({
  name: "ContratoDetalhe",
  components: {
    ContratoForm,
    ContratoEventoDialog,
    ContratoReajusteDialog,
    AluguelBaixaDialog,
    AluguelFinanceiroAcoes,
    ContasDoVinculo,
    DocumentosDoVinculo,
  },
  setup() {
    const $route = useRoute();
    const $service = new ImoveisService();
    const uuid = computed(() => $route.params.uuid as string);

    const data = reactive({
      contrato: null as Contrato | null,
      eventos: [] as ContratoEvento[],
      naoEncontrado: false,
      editando: false,
      dialogo: false,
      tipoEvento: ref<ContratoEventoManualTipo>("renovacao"),
      reajusteAberto: false,
      alugueis: [] as Aluguel[],
      baixaAlvo: null as Aluguel | null,
      mesGerar: hoje().slice(0, 7),
    });
    const form = reactive(novoContratoForm());
    const formRef = ref();

    const vigente = computed(() => data.contrato?.status === "vigente");
    const titulo = computed(() =>
      data.contrato?.numero
        ? `Contrato ${data.contrato.numero} - ${data.contrato.imovelIdentificacao}`
        : `Contrato - ${data.contrato?.imovelIdentificacao ?? ""}`,
    );

    const mesGerarValido = computed(() => /^\d{4}-(0[1-9]|1[0-2])$/.test(data.mesGerar));

    /** Últimos 12 lançamentos do contrato (competência mais recente primeiro). */
    async function carregarAlugueis() {
      const r = await $service.listarAlugueis({
        contratoUuid: uuid.value,
        ordem: "recentes",
        // Os gerados até o fim do contrato não tomam a lista: só os que vencem até o mês seguinte ("Ver todos" mostra o resto).
        vencimentoAte: fimDoMesSeguinte(),
        pagina: 1,
        porPagina: 12,
      });
      data.alugueis = r?.itens ?? [];
    }

    async function gerarAteFim() {
      const contrato = data.contrato;
      if (!contrato) return;
      const ok = await $service.confirmar(
        `Gerar os aluguéis de todos os meses até o fim do contrato (${formatarData(contrato.fim)})? Os lançamentos que já existem não mudam.`,
      );
      if (ok && (await $service.gerarAlugueisAteFimDoContrato(uuid.value))) await carregarAlugueis();
    }

    async function gerarMes() {
      if (!mesGerarValido.value) return;
      if (await $service.gerarAluguelDoContrato(uuid.value, data.mesGerar)) {
        await carregarAlugueis();
      }
    }

    /** Recarrega o contrato, o histórico e os aluguéis (também depois de cada evento). */
    async function carregar() {
      const contrato = await $service.buscarContrato(uuid.value);
      data.contrato = contrato;
      data.naoEncontrado = !contrato;
      Object.assign(form, novoContratoForm(contrato));
      data.eventos = contrato ? ((await $service.listarEventosContrato(uuid.value)) ?? []) : [];
      if (contrato) await carregarAlugueis();
      else data.alugueis = [];
    }

    const MSG_RECALCULAR =
      "Aplicar o vencimento, a multa, os juros e o desconto atuais do contrato aos aluguéis gerados que ainda não venceram? Pagos e atrasados não mudam, e o valor do aluguel também não.";

    async function recalcular() {
      if (!(await $service.confirmar(MSG_RECALCULAR))) return;
      if (await $service.recalcularAlugueisDoContrato(uuid.value)) await carregarAlugueis();
    }

    /** Mudou alguma regra que é copiada para os lançamentos na geração? */
    function mudouRegraDosAlugueis(): boolean {
      const antes = data.contrato;
      if (!antes) return false;
      const depois = contratoFormParaEdicao(form);
      return (
        depois.diaVencimento !== antes.diaVencimento ||
        depois.vencimentoCompetencia !== antes.vencimentoCompetencia ||
        depois.multaAtrasoPct !== antes.multaAtrasoPct ||
        depois.jurosMesPct !== antes.jurosMesPct ||
        depois.descontoPontualidadeTipo !== antes.descontoPontualidadeTipo ||
        (depois.descontoPontualidadePct ?? null) !== antes.descontoPontualidadePct ||
        (depois.descontoPontualidadeValor ?? null) !== antes.descontoPontualidadeValor
      );
    }

    async function salvar() {
      const perguntarRecalculo = mudouRegraDosAlugueis();
      if (await $service.alterarContrato(uuid.value, contratoFormParaEdicao(form))) {
        data.editando = false;
        await carregar();
        if (perguntarRecalculo && (await $service.confirmar(`Contrato salvo. ${MSG_RECALCULAR}`))) {
          if (await $service.recalcularAlugueisDoContrato(uuid.value)) await carregarAlugueis();
        }
      }
    }

    function cancelarEdicao() {
      data.editando = false;
      Object.assign(form, novoContratoForm(data.contrato));
      formRef.value?.resetValidation();
    }

    function abrir(tipo: ContratoEventoManualTipo) {
      data.tipoEvento = tipo;
      data.dialogo = true;
    }

    watch(uuid, (novo) => {
      if (!novo) return;
      data.editando = false;
      void carregar();
    });
    onMounted(() => void carregar());

    return {
      ...toRefs(data),
      form,
      formRef,
      vigente,
      titulo,
      carregar,
      carregarAlugueis,
      mesGerarValido,
      gerarMes,
      gerarAteFim,
      recalcular,
      textoPagamento,
      corAluguelSituacao,
      labelAluguelSituacao,
      seloFinanceiro,
      labelCompetencia,
      salvar,
      cancelarEdicao,
      abrir,
      corStatus,
      labelStatus,
      corEvento,
      labelEvento,
      labelVencimentoCompetencia,
      formatarData,
      formatarDataHora,
      formatarMoeda,
    };
  },
});
</script>
