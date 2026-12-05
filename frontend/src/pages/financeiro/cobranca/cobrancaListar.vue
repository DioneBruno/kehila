<template>
  <q-page padding>
    <!-- Header -->
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Cobranças</p>
        <p class="text-caption text-grey-6 q-ma-none">
          Acompanhe as cobranças geradas e os pagamentos de cada uma
        </p>
      </div>
    </div>

    <!-- Dialog: Gerar Novo Boleto -->
    <q-dialog v-model="dialogBoleto.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="row items-center">
          <span class="text-h6">Gerar Novo Boleto</span>
          <q-space />
          <q-btn flat round dense icon="close" v-close-popup />
        </q-card-section>
        <q-separator />
        <q-card-section>
          <q-form @submit.prevent="confirmarGerarBoleto" greedy>
            <q-input
              outlined
              type="date"
              v-model="dialogBoleto.vencimento"
              label="Nova data de vencimento"
            />
            <div class="row justify-end q-gutter-sm form-actions q-mt-md">
              <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
              <q-btn unelevated type="submit" label="Gerar" color="primary" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Dialog: Informar Pagamento Manual -->
    <q-dialog v-model="dialogPagamentoManual.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="row items-center">
          <span class="text-h6">Informar Pagamento Manual</span>
          <q-space />
          <q-btn flat round dense icon="close" v-close-popup />
        </q-card-section>
        <q-separator />
        <q-card-section>
          <q-form @submit.prevent="confirmarPagamentoManual" greedy>
            <div class="row q-col-gutter-md">
              <div class="col-12">
                <campo-moeda
                  outlined
                  stack-label
                  v-model.number="dialogPagamentoManual.valorPago"
                  label="Valor pago"
                  prefix="R$"
                />
              </div>
              <div class="col-12">
                <q-input
                  outlined
                  stack-label
                  clearable
                  type="date"
                  v-model="dialogPagamentoManual.pagoEm"
                  label="Data do pagamento"
                />
              </div>
              <div class="col-12">
                <q-input
                  outlined
                  stack-label
                  autogrow
                  v-model="dialogPagamentoManual.pagoDescricao"
                  label="Descrição"
                  type="textarea"
                />
              </div>
            </div>
            <div class="row justify-end q-gutter-sm form-actions q-mt-md">
              <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
              <q-btn unelevated type="submit" label="Confirmar" color="primary" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Filtros -->
    <q-card flat bordered class="q-mb-md">
      <q-card-section class="filter-bar">
        <q-input
          v-model="filtros.busca"
          dense
          outlined
          placeholder="Buscar por pagador..."
          clearable
          class="col-12 col-sm-4"
          @update:model-value="buscar"
        >
          <template v-slot:prepend>
            <q-icon name="search" />
          </template>
        </q-input>

        <q-select
          v-model="filtros.status"
          dense
          outlined
          clearable
          emit-value
          map-options
          label="Status"
          :options="opcoesStatus"
          class="col-12 col-sm-3"
          @update:model-value="buscar"
        />
      </q-card-section>
    </q-card>

    <!-- Tabela -->
    <q-markup-table flat bordered>
      <thead>
        <tr>
          <th></th>
          <th class="text-left">Pagador</th>
          <th class="text-left">Origem</th>
          <th class="text-left">Documento</th>
          <th class="text-right">Valor</th>
          <th class="text-right">Pago</th>
          <th class="text-left">Status</th>
          <th class="text-left">Criado em</th>
          <th class="text-left">Parcelas</th>
        </tr>
      </thead>
      <tbody>
        <template v-if="carregando">
          <tr>
            <td colspan="9" class="text-center text-grey-6 q-py-md">Carregando...</td>
          </tr>
        </template>
        <template v-else-if="cobrancas.length === 0">
          <tr>
            <td colspan="9" class="text-center text-grey-6 q-py-md">Nenhuma cobrança encontrada</td>
          </tr>
        </template>
        <template v-else>
          <template v-for="cobranca in cobrancas" :key="cobranca.uuid">
            <tr>
              <td>
                <q-btn
                  flat
                  dense
                  round
                  size="sm"
                  :icon="expandido[cobranca.uuid] ? 'expand_less' : 'expand_more'"
                  @click="alternarExpansao(cobranca.uuid)"
                >
                  <q-tooltip>Ver pagamentos</q-tooltip>
                </q-btn>
              </td>
              <td>{{ cobranca.pagadorNome || "-" }}</td>
              <td>{{ labelOrigem(cobranca.origemTipo) }}</td>
              <td>{{ cobranca.pagadorDocumento || "-" }}</td>
              <td class="text-right">{{ formatarMoeda(cobranca.valor) }}</td>
              <td class="text-right">{{ formatarMoeda(cobranca.valorPago) }}</td>
              <td>
                <q-badge
                  :color="statusCor(cobranca.status)"
                  :label="statusLabel(cobranca.status)"
                />
              </td>
              <td>{{ formatarData(cobranca.createdAt) }}</td>
              <td>
                <q-badge
                  color="blue-grey"
                  :label="`${cobranca.pagamentos.length} parcela${cobranca.pagamentos.length !== 1 ? 's' : ''}`"
                />
              </td>
            </tr>
            <tr v-show="expandido[cobranca.uuid]">
              <td colspan="9">
                <div
                  v-if="cobranca.pagamentos.length === 0"
                  class="text-grey-6 text-caption q-py-sm"
                >
                  Nenhum pagamento gerado para esta cobrança
                </div>
                <q-list v-else dense bordered separator class="rounded-borders">
                  <q-item v-for="pagamento in cobranca.pagamentos" :key="pagamento.uuid">
                    <q-item-section>
                      <q-item-label class="row items-center q-gutter-sm">
                        <span class="text-weight-medium text-uppercase">{{
                          pagamento.formaPagamento
                        }}</span>
                        <q-badge
                          :color="statusCor(pagamento.status)"
                          :label="statusLabel(pagamento.status)"
                        />
                      </q-item-label>
                      <q-item-label caption>
                        Vencimento: {{ formatarDataSimples(pagamento.vencimento) }} ·
                        {{ formatarMoeda(pagamento.valor) }}
                        <span v-if="pagamento.pagoEm">
                          · Pago em {{ formatarDataSimples(pagamento.pagoEm) }}</span
                        >
                      </q-item-label>
                      <q-item-label
                        caption
                        v-if="pagamento.pagoManualDescricao"
                        class="text-orange-9"
                      >
                        * {{ pagamento.pagoManualDescricao }}
                      </q-item-label>
                    </q-item-section>
                    <q-item-section side>
                      <div class="row q-gutter-xs">
                        <q-btn
                          v-if="pagamento.linkBoleto"
                          flat
                          dense
                          round
                          size="sm"
                          icon="description"
                          color="primary"
                          :href="pagamento.linkBoleto"
                          target="_blank"
                        >
                          <q-tooltip>Ver boleto</q-tooltip>
                        </q-btn>
                        <q-btn
                          v-if="pagamento.linkCartao"
                          flat
                          dense
                          round
                          size="sm"
                          icon="credit_card"
                          color="primary"
                          :href="pagamento.linkCartao"
                          target="_blank"
                        >
                          <q-tooltip>Link do cartão</q-tooltip>
                        </q-btn>
                        <q-btn
                          v-if="pagamento.pix"
                          flat
                          dense
                          round
                          size="sm"
                          icon="qr_code"
                          color="primary"
                          @click="copiarPix(pagamento.pix)"
                        >
                          <q-tooltip>Copiar código Pix</q-tooltip>
                        </q-btn>
                        <q-btn
                          v-if="pagamento.linkBoleto || pagamento.formaPagamento === 'boleto'"
                          flat
                          dense
                          round
                          size="sm"
                          icon="refresh"
                          color="primary"
                          @click="abrirDialogBoleto(pagamento)"
                        >
                          <q-tooltip>Gerar novo boleto</q-tooltip>
                        </q-btn>
                        <q-btn
                          flat
                          dense
                          round
                          size="sm"
                          icon="request_quote"
                          color="blue-7"
                          @click="abrirDialogPagamentoManual(pagamento)"
                        >
                          <q-tooltip>Informar pagamento manual</q-tooltip>
                        </q-btn>
                        <q-btn
                          v-if="
                            pagamento.formaPagamento === 'manual' && pagamento.status === 'pago'
                          "
                          flat
                          dense
                          round
                          size="sm"
                          icon="undo"
                          color="negative"
                          @click="desfazerPagamentoManual(pagamento.uuid)"
                        >
                          <q-tooltip>Desfazer pagamento manual</q-tooltip>
                        </q-btn>
                      </div>
                    </q-item-section>
                  </q-item>
                </q-list>
              </td>
            </tr>
          </template>
        </template>
      </tbody>
    </q-markup-table>

    <!-- Paginação -->
    <div class="row items-center justify-end q-mt-md q-gutter-md">
      <q-select
        v-model="paginacao.rowsPerPage"
        dense
        outlined
        label="Por página"
        :options="opcoesPorPagina"
        style="width: 120px"
        @update:model-value="alterarPorPagina"
      />
      <q-pagination
        v-model="paginacao.page"
        :max="totalPaginas"
        :max-pages="6"
        boundary-numbers
        @update:model-value="irParaPagina"
      />
    </div>
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, reactive, ref, toRefs } from "vue";
import { Notify } from "quasar";
import { CobrancaService, STATUS_CORES, STATUS_LABELS, labelOrigem } from "./cobranca.service";
import { ApiDate } from "src/shared/apiDate.service";
import { PagamentoService } from "src/pages/financeiro/pagamento/pagamento.service";

const OPCOES_STATUS = Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }));
const OPCOES_POR_PAGINA = [10, 20, 50];

export default defineComponent({
  name: "FinanceiroCobrancasListar",
  setup() {
    const $service = new CobrancaService();
    const $pagamentoService = new PagamentoService();

    const data = reactive({
      carregando: false,
      opcoesStatus: OPCOES_STATUS,
      opcoesPorPagina: OPCOES_POR_PAGINA,
      cobrancas: [] as any[],
      expandido: ref<Record<string, boolean>>({}),
      filtros: {
        busca: "",
        status: null as string | null,
      },
      paginacao: {
        page: 1,
        rowsPerPage: 20,
        rowsNumber: 0,
      },
      dialogBoleto: {
        aberto: false,
        pagamentoUuid: "",
        vencimento: "",
      },
      dialogPagamentoManual: {
        aberto: false,
        pagamentoUuid: "",
        valorPago: null as number | null,
        pagoEm: "",
        pagoDescricao: "",
      },
    });

    const totalPaginas = computed(() =>
      Math.max(1, Math.ceil(data.paginacao.rowsNumber / data.paginacao.rowsPerPage)),
    );

    async function carregar(pagina = 1, porPagina = data.paginacao.rowsPerPage) {
      data.carregando = true;
      const resposta = await $service.listar({
        busca: data.filtros.busca || undefined,
        status: data.filtros.status || undefined,
        pagina,
        porPagina,
      });
      if (resposta) {
        data.cobrancas = resposta.data;
        data.paginacao.rowsNumber = resposta.meta.total;
        data.paginacao.page = pagina;
        data.paginacao.rowsPerPage = porPagina;
      }
      data.carregando = false;
    }

    function abrirDialogBoleto(pagamento: any) {
      data.dialogBoleto.pagamentoUuid = pagamento.uuid;
      data.dialogBoleto.vencimento = pagamento.vencimento;
      data.dialogBoleto.aberto = true;
    }

    async function confirmarGerarBoleto() {
      const { pagamentoUuid, vencimento } = data.dialogBoleto;
      await $service.pagamentoGerarBoleto(pagamentoUuid, vencimento);
      await carregar(data.paginacao.page, data.paginacao.rowsPerPage);
      data.dialogBoleto.aberto = false;
      data.dialogBoleto.vencimento = "";
      data.dialogBoleto.pagamentoUuid = "";
    }

    function abrirDialogPagamentoManual(pagamento: any) {
      data.dialogPagamentoManual.pagamentoUuid = pagamento.uuid;
      data.dialogPagamentoManual.valorPago = pagamento.valor;
      data.dialogPagamentoManual.pagoEm =
        ApiDate.format(new Date().toISOString(), "YYYY-MM-DD") ?? "";
      data.dialogPagamentoManual.pagoDescricao = "";
      data.dialogPagamentoManual.aberto = true;
    }

    async function desfazerPagamentoManual(uuid: string) {
      if (await $pagamentoService.desfazerPagamentoManual(uuid))
        await carregar(data.paginacao.page, data.paginacao.rowsPerPage);
    }

    async function confirmarPagamentoManual() {
      const { pagamentoUuid, valorPago, pagoEm, pagoDescricao } = data.dialogPagamentoManual;
      await $service.pagamentoManual({
        uuid: pagamentoUuid,
        valorPago: Number(valorPago),
        pagoEm,
        pagoDescricao,
      });
      await carregar(data.paginacao.page, data.paginacao.rowsPerPage);
      data.dialogPagamentoManual.aberto = false;
    }

    function buscar() {
      void carregar(1, data.paginacao.rowsPerPage);
    }

    function irParaPagina(pagina: number) {
      void carregar(pagina, data.paginacao.rowsPerPage);
    }

    function alterarPorPagina(porPagina: number) {
      void carregar(1, porPagina);
    }

    function alternarExpansao(uuid: string) {
      data.expandido[uuid] = !data.expandido[uuid];
    }

    function statusLabel(status: string) {
      return STATUS_LABELS[status] ?? status;
    }

    function statusCor(status: string) {
      return STATUS_CORES[status] ?? "grey";
    }

    function formatarMoeda(valor: number) {
      return Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    }

    function formatarData(iso: string) {
      if (!iso) return "-";
      return new Date(iso).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    }

    function formatarDataSimples(data: string | null) {
      return ApiDate.format(data, "DD/MM/YYYY");
    }

    function copiarPix(codigo: string) {
      void navigator.clipboard.writeText(codigo);
      Notify.create({ type: "positive", message: "Código Pix copiado", position: "top" });
    }

    onMounted(() => void carregar());

    return {
      ...toRefs(data),
      totalPaginas,
      abrirDialogPagamentoManual,
      confirmarPagamentoManual,
      desfazerPagamentoManual,
      abrirDialogBoleto,
      confirmarGerarBoleto,
      irParaPagina,
      alterarPorPagina,
      alternarExpansao,
      buscar,
      statusLabel,
      labelOrigem,
      statusCor,
      formatarMoeda,
      formatarData,
      formatarDataSimples,
      copiarPix,
    };
  },
});
</script>
