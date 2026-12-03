<template>
  <q-page padding>
    <!-- Header -->
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Pagamentos</p>
        <p class="text-caption text-grey-6 q-ma-none">Acompanhe os pagamentos gerados</p>
      </div>
      <div class="col-auto">
        <q-btn
          flat
          no-caps
          color="primary"
          icon="send"
          label="Notificar Vencimentos"
          @click="dialogNotificarVencimento.aberto = true"
        />
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="sync"
          label="Verificar Pagamentos Período"
          @click="abrirDialogPeriodo"
        />
      </div>
    </div>

    <!-- Dialog: Verificar Pagamentos Período -->
    <q-dialog v-model="dialogPeriodo.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="row items-center">
          <span class="text-h6">Verificar Pagamentos Período</span>
          <q-space />
          <q-btn flat round dense icon="close" v-close-popup />
        </q-card-section>
        <q-separator />
        <q-card-section>
          <q-form @submit.prevent="verificarPagamentoPeriodo" greedy>
            <div class="row q-col-gutter-md">
              <div class="col-12">
                <q-input
                  v-model="dialogPeriodo.dataInicial"
                  label="Data inicial"
                  filled
                  readonly
                  clearable
                  :rules="[(val) => !!val || 'Campo obrigatório']"
                >
                  <template v-slot:append>
                    <q-icon name="event" class="cursor-pointer">
                      <q-popup-proxy cover>
                        <q-date
                          v-model="dialogPeriodo.dataInicial"
                          mask="YYYY-MM-DD"
                          color="primary"
                        >
                          <div class="row items-center justify-end">
                            <q-btn v-close-popup label="OK" color="primary" flat />
                          </div>
                        </q-date>
                      </q-popup-proxy>
                    </q-icon>
                  </template>
                </q-input>
              </div>
              <div class="col-12">
                <q-input
                  v-model="dialogPeriodo.dataFinal"
                  label="Data final"
                  filled
                  readonly
                  clearable
                  :rules="[(val) => !!val || 'Campo obrigatório']"
                >
                  <template v-slot:append>
                    <q-icon name="event" class="cursor-pointer">
                      <q-popup-proxy cover>
                        <q-date v-model="dialogPeriodo.dataFinal" mask="YYYY-MM-DD" color="primary">
                          <div class="row items-center justify-end">
                            <q-btn v-close-popup label="OK" color="primary" flat />
                          </div>
                        </q-date>
                      </q-popup-proxy>
                    </q-icon>
                  </template>
                </q-input>
              </div>
            </div>
            <div class="row justify-end q-gutter-sm form-actions q-mt-md">
              <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
              <q-btn unelevated type="submit" label="Verificar" color="primary" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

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
                  clearable
                  stack-label
                  v-model="dialogPagamentoManual.pagoEm"
                  label="Data do pagamento"
                  type="date"
                />
              </div>
              <div class="col-12">
                <q-input
                  outlined
                  stack-label
                  v-model="dialogPagamentoManual.pagoDescricao"
                  label="Descrição"
                  type="textarea"
                  autogrow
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

    <q-dialog v-model="dialogNotificarVencimento.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="row items-center">
          <div class="">
            <div class="text-h6">Informar Uuids dos Pagamentos</div>
            <div class="q-ml-sm text-grey-8">Uuids sem quebrar de linha, sem aspas e separados por vírgula</div>
          </div>
        </q-card-section>
        <q-separator />
        <q-card-section>
          <q-input outlined v-model="dialogNotificarVencimento.pagamentosUuid" type="textarea" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" color="grey-9" v-close-popup />
          <q-btn flat no-caps label="Enviar" color="primary" @click="notificarVencimento(dialogNotificarVencimento.pagamentosUuid.split(','))" />
        </q-card-actions>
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
          <th class="text-left">Pagador</th>
          <th class="text-left">Documento</th>
          <th class="text-left">Forma</th>
          <th class="text-left">Vencimento</th>
          <th class="text-right">Valor</th>
          <th class="text-right">Pago</th>
          <th class="text-left">Status</th>
          <th class="text-left">Criado em</th>
          <th class="text-left">Ações</th>
        </tr>
      </thead>
      <tbody>
        <template v-if="carregando">
          <tr>
            <td colspan="9" class="text-center text-grey-6 q-py-md">Carregando...</td>
          </tr>
        </template>
        <template v-else-if="pagamentos.length === 0">
          <tr>
            <td colspan="9" class="text-center text-grey-6 q-py-md">Nenhum pagamento encontrado</td>
          </tr>
        </template>
        <template v-else>
          <tr v-for="pagamento in pagamentos" :key="pagamento.uuid">
            <td>{{ pagamento.pagadorNome || "-" }}</td>
            <td>{{ pagamento.pagadorDocumento || "-" }}</td>
            <td class="text-uppercase">{{ pagamento.formaPagamento }}</td>
            <td>{{ formatarDataSimples(pagamento.vencimento) }}</td>
            <td class="text-right">{{ formatarMoeda(pagamento.valor) }}</td>
            <td class="text-right">{{ formatarMoeda(pagamento.valorPago) }}</td>
            <td>
              <q-badge
                :color="statusCor(pagamento.status)"
                :label="statusLabel(pagamento.status)"
              />
            </td>
            <td>{{ formatarData(pagamento.createdAt) }}</td>
            <td>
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
                  flat
                  dense
                  round
                  size="sm"
                  icon="monetization_on"
                  color="green-7"
                  @click="verificarPagamento(pagamento.uuid)"
                >
                  <q-tooltip>Verificar pagamento</q-tooltip>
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
                  v-if="pagamento.formaPagamento === 'manual' && pagamento.status === 'pago'"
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
                <q-btn
                  flat
                  dense
                  round
                  size="sm"
                  icon="send"
                  color="grey-7"
                  @click="notificarVencimento([pagamento.uuid])"
                >
                  <q-tooltip>Enviar notificação de vencimento</q-tooltip>
                </q-btn>
              </div>
            </td>
          </tr>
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
import { computed, defineComponent, onMounted, reactive, toRefs } from "vue";
import { Notify } from "quasar";
import { PagamentoService, STATUS_CORES, STATUS_LABELS } from "./pagamento.service";
import { ApiDate } from "src/shared/apiDate.service";
import { MessageConfirmationService } from "src/shared/message.service";

const OPCOES_STATUS = Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }));
const OPCOES_POR_PAGINA = [10, 20, 50];

export default defineComponent({
  name: "FinanceiroPagamentosListar",
  setup() {
    const $service = new PagamentoService();
    const $messageService = new MessageConfirmationService();

    const data = reactive({
      carregando: false,
      opcoesStatus: OPCOES_STATUS,
      opcoesPorPagina: OPCOES_POR_PAGINA,
      pagamentos: [] as any[],
      filtros: {
        busca: "",
        status: null as string | null,
      },
      paginacao: {
        page: 1,
        rowsPerPage: 20,
        rowsNumber: 0,
      },
      dialogPeriodo: {
        aberto: false,
        dataInicial: "",
        dataFinal: "",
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
      dialogNotificarVencimento: {
        aberto: false,
        pagamentosUuid: "",
      }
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
        data.pagamentos = resposta.data;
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
      await $service.gerarBoleto(pagamentoUuid, vencimento);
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
      if (await $service.desfazerPagamentoManual(uuid)) await carregar(data.paginacao.page, data.paginacao.rowsPerPage);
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

    async function verificarPagamento(uuid: string) {
      const ok = await $service.verificarPagamento(uuid);
      if (ok) {
        Notify.create({ type: "positive", message: "Pagamento verificado", position: "top" });
        await carregar(data.paginacao.page, data.paginacao.rowsPerPage);
      } else {
        Notify.create({
          type: "negative",
          message: "Não foi possível verificar o pagamento",
          position: "top",
        });
      }
    }

    function abrirDialogPeriodo() {
      data.dialogPeriodo.dataInicial = "";
      data.dialogPeriodo.dataFinal = "";
      data.dialogPeriodo.aberto = true;
    }

    async function verificarPagamentoPeriodo() {
      const { dataInicial, dataFinal } = data.dialogPeriodo;
      const ok = await $service.verificarPagamentoPeriodo(dataInicial, dataFinal);
      if (ok) {
        data.dialogPeriodo.aberto = false;
        Notify.create({
          type: "positive",
          message: "Pagamentos do período verificados",
          position: "top",
        });
        await carregar(data.paginacao.page, data.paginacao.rowsPerPage);
      } else {
        Notify.create({
          type: "negative",
          message: "Não foi possível verificar os pagamentos do período",
          position: "top",
        });
      }
    }

    async function notificarVencimento(pagamentosUuid: string[]) {
      const confirmation = await $messageService.execute("Enviar notificação de vencimento");
      if (!confirmation) return;
      await $service.notificarVencimento(pagamentosUuid);
      data.dialogNotificarVencimento.aberto = false;
      data.dialogNotificarVencimento.pagamentosUuid = "";
    }

    onMounted(() => void carregar());

    return {
      ...toRefs(data),
      totalPaginas,
      notificarVencimento,
      abrirDialogBoleto,
      confirmarGerarBoleto,
      irParaPagina,
      alterarPorPagina,
      buscar,
      statusLabel,
      statusCor,
      formatarMoeda,
      formatarData,
      formatarDataSimples,
      copiarPix,
      verificarPagamento,
      abrirDialogPeriodo,
      verificarPagamentoPeriodo,
      abrirDialogPagamentoManual,
      confirmarPagamentoManual,
      desfazerPagamentoManual,
    };
  },
});
</script>
