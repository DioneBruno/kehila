<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-lg">
      <q-btn
        flat
        round
        dense
        icon="arrow_back"
        color="grey-7"
        aria-label="Voltar para os pedidos"
        :to="{ name: 'eventos.detalhe', params: { uuid: eventoUuid }, query: { aba: 'pedidos' } }"
      />
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">
          {{ pedido ? `Pedido de ${pedido.usuarioNome || "usuário não identificado"}` : "Pedido" }}
        </p>
        <p v-if="pedido" class="text-caption text-grey-6 q-ma-none">{{ pedido.eventoTitulo }}</p>
      </div>
    </div>

    <template v-if="pedido">
      <!-- Resumo -->
      <q-card flat bordered class="q-mb-md">
        <q-card-section class="row items-start q-col-gutter-sm">
          <div class="col-12 col-sm" style="min-width: 0; word-break: break-word">
            <div class="text-caption text-grey-7">
              CPF: {{ formatarDocumento(pedido.usuarioCpf) }}
            </div>
            <div v-if="pedido.usuarioEmail" class="text-caption text-grey-7">
              {{ pedido.usuarioEmail }}
            </div>
            <div v-if="pedido.usuarioTelefone" class="text-caption text-grey-7">
              {{ pedido.usuarioTelefone }}
            </div>
            <div class="text-caption text-grey-7">
              Criado em {{ formatarData(pedido.createdAt) }}
            </div>
          </div>
          <div class="col-12 col-sm-auto">
            <q-badge
              :color="statusPedido(pedido.status).cor"
              :label="statusPedido(pedido.status).label"
            />
            <div class="text-weight-bold q-mt-xs">{{ formatarMoeda(pedido.valorLiquido) }}</div>
            <div class="text-caption text-grey-7">Pago: {{ formatarMoeda(valorPago) }}</div>
          </div>
        </q-card-section>
      </q-card>

      <!-- Ingressos -->
      <p class="text-subtitle1 text-weight-bold q-mb-sm">
        Ingressos ({{ pedido.ingressos.length }})
      </p>
      <q-card flat bordered class="q-mb-lg">
        <q-list separator>
          <q-item v-for="ingresso in pedido.ingressos" :key="ingresso.uuid">
            <q-item-section>
              <q-item-label :class="{ 'text-grey-6 text-italic': !ingresso.pessoaNome }">
                {{ ingresso.pessoaNome || "Dados não preenchidos" }}
              </q-item-label>
              <q-item-label caption style="word-break: break-word">{{
                detalhesIngresso(ingresso)
              }}</q-item-label>
              <q-item-label caption>
                {{ ingresso.tipoIngressoNome }} &middot;
                {{ formatarMoeda(ingresso.preco) }} &middot; Código
                {{ ingresso.codigo }}
              </q-item-label>
              <q-item-label v-if="!ingresso.formDataValido" caption class="text-orange-9">
                Formulário incompleto
              </q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-btn
                flat
                dense
                round
                icon="edit"
                color="primary"
                aria-label="Editar ingresso"
                @click="ingressoEditando = ingresso"
              >
                <q-tooltip>Editar ingresso</q-tooltip>
              </q-btn>
            </q-item-section>
          </q-item>
        </q-list>
      </q-card>

      <!-- Cobranças -->
      <p class="text-subtitle1 text-weight-bold q-mb-sm">
        Cobranças ({{ pedido.cobrancas.length }})
      </p>
      <div v-if="pedido.cobrancas.length === 0" class="text-grey-6">
        Nenhuma cobrança gerada para este pedido
      </div>
      <q-card
        v-for="cobranca in pedido.cobrancas"
        :key="cobranca.uuid"
        flat
        bordered
        class="q-mb-md"
      >
        <q-card-section class="row no-wrap items-start">
          <div class="col" style="min-width: 0; word-break: break-word">
            <div class="text-weight-bold">
              {{ cobranca.pagadorNome || "Pagador não informado" }}
            </div>
            <div class="text-caption text-grey-7">
              {{ formatarDocumento(cobranca.pagadorDocumento) }}
              <template v-if="cobranca.pagadorEmail">
                &middot; {{ cobranca.pagadorEmail }}</template
              >
              <template v-if="cobranca.pagadorTelefone">
                &middot; {{ cobranca.pagadorTelefone }}</template
              >
            </div>
            <div class="text-caption text-grey-7">
              {{ formatarMoeda(cobranca.valor) }} &middot; Pago:
              {{ formatarMoeda(cobranca.valorPago) }} &middot; Gerada em
              {{ formatarData(cobranca.createdAt) }}
            </div>
          </div>
          <q-btn
            flat
            dense
            round
            icon="edit"
            color="primary"
            aria-label="Editar pagador"
            @click="abrirPagador(cobranca)"
          >
            <q-tooltip>Editar pagador</q-tooltip>
          </q-btn>
          <q-btn
            flat
            dense
            round
            icon="request_quote"
            color="primary"
            aria-label="Editar valor da cobrança"
            @click="abrirValorCobranca(cobranca)"
          >
            <q-tooltip>Editar valor da cobrança</q-tooltip>
          </q-btn>
        </q-card-section>
        <q-separator />
        <q-list separator>
          <q-item v-for="(pagamento, i) in cobranca.pagamentos" :key="pagamento.uuid">
            <q-item-section>
              <q-item-label class="row items-center q-gutter-x-sm">
                <span
                  >{{ Number(i) + 1 }}ª parcela &middot; {{ formatarMoeda(pagamento.valor) }}</span
                >
                <q-badge
                  :color="statusPagamento(pagamento.status).cor"
                  :label="statusPagamento(pagamento.status).label"
                />
              </q-item-label>
              <q-item-label caption>
                {{ FORMAS[pagamento.formaPagamento] ?? pagamento.formaPagamento }} &middot;
                Vencimento:
                {{ formatarData(pagamento.vencimento, "DD/MM/YYYY") }}
                <template v-if="pagamento.pagoEm">
                  &middot; Pago em {{ formatarData(pagamento.pagoEm, "DD/MM/YYYY") }}</template
                >
              </q-item-label>
              <q-item-label v-if="pagamento.pagoManualDescricao" caption class="text-orange-9">
                {{ pagamento.pagoManualDescricao }}
              </q-item-label>
            </q-item-section>
            <q-item-section
              v-if="
                pagamento.linkBoleto ||
                !pagamentoPago(pagamento.status) ||
                pagoManualmente(pagamento)
              "
              side
            >
              <q-btn flat dense round icon="more_vert" aria-label="Ações da parcela">
                <q-menu auto-close>
                  <q-list style="min-width: 220px">
                    <q-item
                      v-if="pagamento.linkBoleto"
                      clickable
                      tag="a"
                      :href="pagamento.linkBoleto"
                      target="_blank"
                      rel="noopener"
                    >
                      <q-item-section>Ver boleto</q-item-section>
                    </q-item>
                    <q-item
                      v-if="pagoManualmente(pagamento)"
                      clickable
                      class="text-negative"
                      @click="desfazerManual(pagamento)"
                    >
                      <q-item-section>Desfazer pagamento manual</q-item-section>
                    </q-item>
                    <template v-if="!pagamentoPago(pagamento.status)">
                      <q-item clickable @click="abrirPagamento(pagamento)">
                        <q-item-section>Editar valor e vencimento</q-item-section>
                      </q-item>
                      <q-item
                        v-if="pagamento.linkBoleto || pagamento.formaPagamento === 'boleto'"
                        clickable
                        @click="abrirBoleto(pagamento)"
                      >
                        <q-item-section>Gerar novo boleto</q-item-section>
                      </q-item>
                      <q-item clickable @click="abrirManual(pagamento)">
                        <q-item-section>Informar pagamento manual</q-item-section>
                      </q-item>
                      <q-item v-if="pagamento.bancoRef" clickable @click="verificar(pagamento)">
                        <q-item-section>Verificar pagamento</q-item-section>
                      </q-item>
                      <q-separator />
                      <q-item clickable class="text-negative" @click="remover(pagamento)">
                        <q-item-section>Remover pagamento</q-item-section>
                      </q-item>
                    </template>
                  </q-list>
                </q-menu>
              </q-btn>
            </q-item-section>
          </q-item>
        </q-list>
      </q-card>

      <IngressoEditar
        :pedido-uuid="pedido.uuid"
        :ingresso="ingressoEditando"
        @fechar="ingressoEditando = null"
        @salvo="aoSalvarIngresso"
      />
    </template>

    <!-- Pagador -->
    <q-dialog v-model="pagador.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="text-h6">Editar pagador</q-card-section>
        <q-separator />
        <q-card-section>
          <q-form greedy class="q-gutter-y-md" @submit.prevent="salvarPagador">
            <q-input
              v-model="pagador.nome"
              outlined
              dense
              label="Nome"
              :rules="obrigatorio"
              lazy-rules
              hide-bottom-space
            />
            <q-input
              v-model="pagador.documento"
              outlined
              dense
              label="CPF/CNPJ"
              :rules="obrigatorio"
              lazy-rules
              hide-bottom-space
            />
            <q-input v-model="pagador.email" outlined dense type="email" label="E-mail" />
            <q-input v-model="pagador.telefone" outlined dense label="Telefone" />
            <div class="text-caption text-grey-7">
              Boletos já emitidos não mudam. Se o CPF/CNPJ já estiver cadastrado no Asaas, os novos
              boletos usam o nome e o contato de lá.
            </div>
            <div class="row justify-end q-gutter-sm form-actions">
              <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
              <q-btn unelevated type="submit" label="Salvar" color="primary" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Valor da cobrança -->
    <q-dialog v-model="valorCobranca.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="text-h6">Editar valor da cobrança</q-card-section>
        <q-separator />
        <q-card-section>
          <q-form greedy class="q-gutter-y-md" @submit.prevent="salvarValorCobranca">
            <campo-moeda
              v-model.number="valorCobranca.valor"
              outlined
              dense
              stack-label
              label="Valor"
              :rules="obrigatorio"
              hide-bottom-space
            />
            <div class="text-caption text-grey-7">As parcelas e os boletos não mudam.</div>
            <div class="row justify-end q-gutter-sm form-actions">
              <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
              <q-btn unelevated type="submit" label="Salvar" color="primary" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Editar pagamento -->
    <q-dialog v-model="pagamentoForm.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="text-h6">Editar pagamento</q-card-section>
        <q-separator />
        <q-card-section>
          <q-form greedy class="q-gutter-y-md" @submit.prevent="salvarPagamento">
            <campo-moeda
              v-model.number="pagamentoForm.valor"
              outlined
              dense
              stack-label
              label="Valor"
              :rules="obrigatorio"
              hide-bottom-space
            />
            <q-input
              v-model="pagamentoForm.vencimento"
              outlined
              dense
              stack-label
              type="date"
              label="Vencimento"
              :rules="obrigatorio"
              lazy-rules
              hide-bottom-space
            />
            <div v-if="pagamentoForm.boletoEmitido" class="text-caption text-orange-9">
              O boleto também será alterado no gateway de pagamento. Envie o boleto atualizado ao
              pagador.
            </div>
            <div class="row justify-end q-gutter-sm form-actions">
              <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
              <q-btn unelevated type="submit" label="Salvar" color="primary" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Novo boleto -->
    <q-dialog v-model="boleto.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="text-h6">Gerar novo boleto</q-card-section>
        <q-separator />
        <q-card-section>
          <q-form greedy class="q-gutter-y-md" @submit.prevent="gerarBoleto">
            <q-input
              v-model="boleto.vencimento"
              outlined
              dense
              stack-label
              type="date"
              label="Novo vencimento"
              :rules="obrigatorio"
              lazy-rules
              hide-bottom-space
            />
            <div class="row justify-end q-gutter-sm form-actions">
              <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
              <q-btn unelevated type="submit" label="Gerar" color="primary" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Pagamento manual -->
    <q-dialog v-model="manual.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="text-h6">Informar pagamento manual</q-card-section>
        <q-separator />
        <q-card-section>
          <q-form greedy class="q-gutter-y-md" @submit.prevent="salvarManual">
            <campo-moeda
              v-model.number="manual.valorPago"
              outlined
              dense
              stack-label
              label="Valor pago"
              :rules="obrigatorio"
              hide-bottom-space
            />
            <q-input
              v-model="manual.pagoEm"
              outlined
              dense
              stack-label
              type="date"
              label="Data do pagamento"
              :rules="obrigatorio"
              lazy-rules
              hide-bottom-space
            />
            <q-input
              v-model="manual.pagoDescricao"
              outlined
              dense
              autogrow
              label="Descrição"
              :rules="obrigatorio"
              lazy-rules
              hide-bottom-space
            />
            <div class="row justify-end q-gutter-sm form-actions">
              <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
              <q-btn unelevated type="submit" label="Confirmar" color="primary" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, reactive, toRefs } from "vue";
import { useRoute } from "vue-router";
import { PagamentoService } from "src/pages/financeiro/pagamento/pagamento.service";
import { ApiDate } from "src/shared/apiDate.service";
import IngressoEditar from "./ingressoEditar.vue";
import { PedidoDetalheService } from "./pedidoDetalhe.service";
import {
  formatarData,
  formatarDocumento,
  formatarMoeda,
  pagamentoPago,
  statusPagamento,
  statusPedido,
} from "./pedidoFormato";

const FORMAS: Record<string, string> = {
  boleto: "Boleto",
  cartaoCredito: "Cartão de crédito",
  manual: "Manual",
};

export default defineComponent({
  name: "PortalEventosPedidoDetalhe",
  components: { IngressoEditar },
  setup() {
    const $route = useRoute();
    const $service = new PedidoDetalheService();
    const $pagamentoService = new PagamentoService();
    const eventoUuid = $route.params.uuid as string;
    const pedidoUuid = $route.params.pedidoUuid as string;

    const data = reactive({
      pedido: null as any,
      ingressoEditando: null as any,
      pagador: {
        aberto: false,
        cobrancaUuid: "",
        nome: "",
        documento: "",
        email: "",
        telefone: "",
      },
      valorCobranca: { aberto: false, uuid: "", valor: null as number | null },
      pagamentoForm: {
        aberto: false,
        uuid: "",
        valor: null as number | null,
        vencimento: "",
        boletoEmitido: false,
      },
      boleto: { aberto: false, pagamentoUuid: "", vencimento: "" },
      manual: {
        aberto: false,
        pagamentoUuid: "",
        valorPago: null as number | null,
        pagoEm: "",
        pagoDescricao: "",
      },
    });

    const valorPago = computed(() =>
      (data.pedido?.cobrancas ?? []).reduce(
        (soma: number, c: any) => soma + Number(c.valorPago),
        0,
      ),
    );

    async function carregar() {
      const pedido = await $service.buscar(eventoUuid, pedidoUuid);
      if (pedido) data.pedido = pedido;
    }

    async function aoSalvarIngresso() {
      data.ingressoEditando = null;
      await carregar();
    }

    function abrirPagador(cobranca: any) {
      data.pagador = {
        aberto: true,
        cobrancaUuid: cobranca.uuid,
        nome: cobranca.pagadorNome ?? "",
        documento: cobranca.pagadorDocumento ?? "",
        email: cobranca.pagadorEmail ?? "",
        telefone: cobranca.pagadorTelefone ?? "",
      };
    }

    async function salvarPagador() {
      const { cobrancaUuid, nome, documento, email, telefone } = data.pagador;
      if (!(await $service.editarPagador(cobrancaUuid, { nome, documento, email, telefone })))
        return;
      data.pagador.aberto = false;
      await carregar();
    }

    function abrirValorCobranca(cobranca: any) {
      data.valorCobranca = { aberto: true, uuid: cobranca.uuid, valor: Number(cobranca.valor) };
    }

    async function salvarValorCobranca() {
      const { uuid, valor } = data.valorCobranca;
      if (!(await $service.editarValorCobranca(uuid, Number(valor)))) return;
      data.valorCobranca.aberto = false;
      await carregar();
    }

    function abrirPagamento(pagamento: any) {
      data.pagamentoForm = {
        aberto: true,
        uuid: pagamento.uuid,
        valor: pagamento.valor,
        vencimento: pagamento.vencimento ?? "",
        boletoEmitido: pagamento.formaPagamento === "boleto" && !!pagamento.bancoRef,
      };
    }

    async function salvarPagamento() {
      const { uuid, valor, vencimento } = data.pagamentoForm;
      if (!(await $pagamentoService.editar(uuid, { valor: Number(valor), vencimento }))) return;
      data.pagamentoForm.aberto = false;
      await carregar();
    }

    function abrirBoleto(pagamento: any) {
      data.boleto = {
        aberto: true,
        pagamentoUuid: pagamento.uuid,
        vencimento: pagamento.vencimento ?? "",
      };
    }

    async function gerarBoleto() {
      const { pagamentoUuid, vencimento } = data.boleto;
      if (await $pagamentoService.gerarBoleto(pagamentoUuid, vencimento))
        data.boleto.aberto = false;
      // Recarrega também no erro: o boleto anterior pode já ter sido cancelado.
      await carregar();
    }

    function abrirManual(pagamento: any) {
      data.manual = {
        aberto: true,
        pagamentoUuid: pagamento.uuid,
        valorPago: pagamento.valor,
        pagoEm: ApiDate.now("YYYY-MM-DD"),
        pagoDescricao: "",
      };
    }

    async function salvarManual() {
      const { pagamentoUuid, valorPago, pagoEm, pagoDescricao } = data.manual;
      const salvou = await $pagamentoService.pagamentoManual({
        uuid: pagamentoUuid,
        valorPago: Number(valorPago),
        pagoEm,
        pagoDescricao,
      });
      if (!salvou) return;
      data.manual.aberto = false;
      await carregar();
    }

    async function verificar(pagamento: any) {
      if (await $pagamentoService.verificarPagamento(pagamento.uuid)) await carregar();
    }

    function pagoManualmente(pagamento: any) {
      return pagamento.formaPagamento === "manual" && pagamento.status === "pago";
    }

    async function desfazerManual(pagamento: any) {
      if (await $pagamentoService.desfazerPagamentoManual(pagamento.uuid)) await carregar();
    }

    async function remover(pagamento: any) {
      if (await $pagamentoService.remover(pagamento)) await carregar();
    }

    function detalhesIngresso(ingresso: any) {
      return [
        ingresso.pessoaDocumento && formatarDocumento(ingresso.pessoaDocumento),
        ingresso.pessoaEmail,
        ingresso.pessoaTelefone,
        [ingresso.pessoaCidade, ingresso.pessoaUf].filter(Boolean).join("/"),
        ingresso.formData?.distrito,
      ]
        .filter(Boolean)
        .join(" · ");
    }

    onMounted(() => void carregar());

    return {
      ...toRefs(data),
      FORMAS,
      eventoUuid,
      valorPago,
      obrigatorio: [(v: any) => !!v || "Obrigatório"],
      aoSalvarIngresso,
      abrirPagador,
      salvarPagador,
      abrirValorCobranca,
      salvarValorCobranca,
      abrirPagamento,
      salvarPagamento,
      abrirBoleto,
      gerarBoleto,
      abrirManual,
      salvarManual,
      verificar,
      remover,
      pagoManualmente,
      desfazerManual,
      detalhesIngresso,
      formatarData,
      formatarDocumento,
      formatarMoeda,
      pagamentoPago,
      statusPagamento,
      statusPedido,
    };
  },
});
</script>
