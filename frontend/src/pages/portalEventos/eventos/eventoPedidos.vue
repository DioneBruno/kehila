<template>
  <div>
    <!-- Filtros -->
    <q-card flat bordered class="q-mb-md">
      <q-card-section class="filter-bar">
        <q-select
          v-model="filtros.status"
          dense
          outlined
          clearable
          emit-value
          map-options
          label="Status do pedido"
          :options="opcoesStatus"
          @update:model-value="buscar"
        />
        <q-input
          v-for="campo in camposFiltro"
          :key="campo.chave"
          v-model="filtros[campo.chave]"
          dense
          outlined
          clearable
          debounce="400"
          :label="campo.label"
          @update:model-value="buscar"
        />
      </q-card-section>
    </q-card>

    <div class="row items-center justify-between q-mb-sm">
      <span class="text-caption text-grey-7">
        {{ total }} {{ total === 1 ? "pedido" : "pedidos" }}
      </span>
      <q-btn
        flat
        dense
        round
        icon="refresh"
        color="primary"
        aria-label="Atualizar"
        @click="carregar(pagina)"
      >
        <q-tooltip>Atualizar</q-tooltip>
      </q-btn>
    </div>

    <q-linear-progress v-if="carregando" indeterminate color="primary" class="q-mb-sm" />

    <!-- Pedidos -->
    <q-card v-for="pedido in pedidos" :key="pedido.uuid" flat bordered class="q-mb-md">
      <div class="row no-wrap items-start">
        <router-link
          class="col block cursor-pointer"
          style="color: inherit; text-decoration: none; min-width: 0"
          :to="{ name: 'eventos.pedido', params: { uuid: eventoUuid, pedidoUuid: pedido.uuid } }"
        >
          <q-card-section v-ripple class="relative-position row items-start q-col-gutter-sm">
            <div class="col-12 col-sm" style="min-width: 0">
              <div class="text-weight-bold" style="word-break: break-word">
                {{ pedido.usuarioNome || "Usuário não identificado" }}
              </div>
              <div class="text-caption text-grey-7" style="word-break: break-word">
                CPF: {{ formatarDocumento(pedido.usuarioCpf) }}
                <template v-if="pedido.usuarioEmail"> &middot; {{ pedido.usuarioEmail }}</template>
                <template v-if="pedido.usuarioTelefone">
                  &middot; {{ pedido.usuarioTelefone }}</template
                >
              </div>
              <div class="text-caption text-grey-7">
                Criado em {{ formatarData(pedido.createdAt) }}
              </div>
            </div>
            <div class="col-12 col-sm-auto" :class="{ 'text-right': $q.screen.gt.xs }">
              <q-badge
                :color="statusPedido(pedido.status).cor"
                :label="statusPedido(pedido.status).label"
              />
              <div class="text-weight-bold q-mt-xs">{{ formatarMoeda(pedido.valorLiquido) }}</div>
              <div
                class="text-caption"
                :class="pedido.valorPago > 0 ? 'text-positive' : 'text-grey-7'"
              >
                Pago: {{ formatarMoeda(pedido.valorPago) }}
              </div>
            </div>
          </q-card-section>
        </router-link>
        <div class="q-pt-sm q-pr-sm">
          <q-btn
            flat
            dense
            round
            icon="edit"
            color="primary"
            aria-label="Editar pedido"
            @click="abrirEdicao(pedido)"
          >
            <q-tooltip>Editar pedido</q-tooltip>
          </q-btn>
        </div>
      </div>

      <q-separator />

      <!-- Inscrições do pedido -->
      <q-card-section class="q-py-sm">
        <div class="text-caption text-weight-bold text-grey-7">
          Inscrições ({{ pedido.ingressos.length }})
        </div>
        <q-list separator>
          <q-item v-for="ingresso in pedido.ingressos" :key="ingresso.uuid" class="q-px-none">
            <q-item-section>
              <q-item-label :class="{ 'text-grey-6 text-italic': !ingresso.pessoaNome }">
                {{ ingresso.pessoaNome || "Dados não preenchidos" }}
              </q-item-label>
              <q-item-label caption style="word-break: break-word">
                {{ detalhesIngresso(ingresso) }}
              </q-item-label>
            </q-item-section>
            <q-item-section side style="max-width: 40%">
              <q-item-label caption class="text-right">{{
                ingresso.tipoIngressoNome
              }}</q-item-label>
            </q-item-section>
          </q-item>
        </q-list>
      </q-card-section>
    </q-card>

    <div v-if="!carregando && pedidos.length === 0" class="text-center text-grey-6 q-py-xl">
      <q-icon name="receipt_long" size="lg" />
      <p class="q-ma-none q-mt-sm">Nenhum pedido encontrado</p>
    </div>

    <div v-if="totalPaginas > 1" class="row justify-center">
      <q-pagination
        :model-value="pagina"
        :max="totalPaginas"
        :max-pages="6"
        direction-links
        @update:model-value="carregar"
      />
    </div>

    <!-- Editar pedido -->
    <q-dialog v-model="edicao.aberto" persistent>
      <q-card style="max-width: 480px; width: 100%">
        <q-card-section class="text-h6">Editar pedido</q-card-section>
        <q-separator />
        <q-card-section>
          <q-form greedy class="q-gutter-y-md" @submit.prevent="salvarEdicao">
            <campo-moeda
              v-model.number="edicao.valorBruto"
              outlined
              dense
              stack-label
              label="Valor bruto"
              hide-bottom-space
              @update:model-value="sugerirLiquido"
            />
            <campo-moeda
              v-model.number="edicao.valorDesconto"
              outlined
              dense
              stack-label
              label="Desconto"
              :rules="[descontoValido]"
              hide-bottom-space
              @update:model-value="sugerirLiquido"
            />
            <campo-moeda
              v-model.number="edicao.valorLiquido"
              outlined
              dense
              stack-label
              label="Valor líquido"
              hide-bottom-space
            />
            <q-select
              v-model="edicao.status"
              outlined
              dense
              stack-label
              emit-value
              map-options
              label="Status"
              :options="opcoesStatus"
            />
            <q-input
              v-model="edicao.pagoEm"
              outlined
              dense
              stack-label
              clearable
              type="datetime-local"
              label="Pago em"
              hide-bottom-space
            />
            <div class="text-caption text-grey-7">
              Cobranças, parcelas e boletos do pedido não mudam.
            </div>
            <div class="row justify-end q-gutter-sm form-actions">
              <q-btn flat label="Cancelar" color="grey-7" v-close-popup />
              <q-btn unelevated type="submit" label="Salvar" color="primary" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, reactive, toRefs } from "vue";
import { useQuasar } from "quasar";
import { EventoService } from "./evento.service";
import {
  formatarData,
  formatarDocumento,
  formatarMoeda,
  STATUS_PEDIDO,
  statusPedido,
} from "./pedidoFormato";

const POR_PAGINA = 20;

type CampoFiltro = "usuarioNome" | "usuarioCpf" | "pessoaNome" | "pessoaEmail" | "pessoaDocumento";

const CAMPOS_FILTRO: { chave: CampoFiltro; label: string }[] = [
  { chave: "usuarioNome", label: "Nome do usuário do pedido" },
  { chave: "usuarioCpf", label: "CPF do usuário do pedido" },
  { chave: "pessoaNome", label: "Nome do inscrito" },
  { chave: "pessoaEmail", label: "E-mail do inscrito" },
  { chave: "pessoaDocumento", label: "Documento do inscrito" },
];

export default defineComponent({
  name: "PortalEventosEventoPedidos",
  props: {
    eventoUuid: { type: String, required: true },
  },
  setup(props) {
    const $q = useQuasar();
    const $service = new EventoService();

    const data = reactive({
      carregando: false,
      pedidos: [] as any[],
      total: 0,
      pagina: 1,
      edicao: {
        aberto: false,
        uuid: "",
        valorBruto: 0 as number | string,
        valorDesconto: 0 as number | string,
        valorLiquido: 0 as number | string,
        status: "",
        pagoEm: "" as string | null,
      },
      filtros: {
        status: null as string | null,
        usuarioNome: "",
        usuarioCpf: "",
        pessoaNome: "",
        pessoaEmail: "",
        pessoaDocumento: "",
      },
    });

    const totalPaginas = computed(() => Math.ceil(data.total / POR_PAGINA));

    // Só a última consulta vale: uma resposta antiga não pode sobrescrever o filtro atual.
    let consultaAtual = 0;

    async function carregar(pagina = 1) {
      const consulta = ++consultaAtual;
      data.carregando = true;
      const resposta = await $service.listarPedidos(props.eventoUuid, {
        ...data.filtros,
        pagina,
        porPagina: POR_PAGINA,
      });
      if (consulta !== consultaAtual) return;
      if (resposta) {
        data.pedidos = resposta.data;
        data.total = resposta.meta.total;
        data.pagina = pagina;
      }
      data.carregando = false;
    }

    function buscar() {
      void carregar(1);
    }

    function detalhesIngresso(ingresso: any) {
      return [
        ingresso.pessoaDocumento && formatarDocumento(ingresso.pessoaDocumento),
        ingresso.pessoaEmail,
        ingresso.pessoaTelefone,
        [ingresso.pessoaCidade, ingresso.pessoaUf].filter(Boolean).join("/"),
        `Código ${ingresso.codigo}`,
      ]
        .filter(Boolean)
        .join(" · ");
    }

    function abrirEdicao(pedido: any) {
      data.edicao = {
        aberto: true,
        uuid: pedido.uuid,
        valorBruto: Number(pedido.valorBruto ?? 0),
        valorDesconto: Number(pedido.valorDesconto ?? 0),
        valorLiquido: Number(pedido.valorLiquido ?? 0),
        status: pedido.status,
        // datetime-local usa "T" entre data e hora.
        pagoEm: pedido.pagoEm ? String(pedido.pagoEm).replace(" ", "T") : "",
      };
    }

    // Bruto ou desconto mudou: sugere o líquido, que continua editável.
    function sugerirLiquido() {
      const { valorBruto, valorDesconto } = data.edicao;
      if (typeof valorBruto !== "number" || typeof valorDesconto !== "number") return;
      data.edicao.valorLiquido = Math.max(0, Math.round((valorBruto - valorDesconto) * 100) / 100);
    }

    function descontoValido(valor: any) {
      const bruto = Number(data.edicao.valorBruto);
      return !(Number(valor) > bruto) || "Desconto maior que o valor bruto";
    }

    async function salvarEdicao() {
      const { uuid, valorBruto, valorDesconto, valorLiquido, status, pagoEm } = data.edicao;
      const salvou = await $service.editarPedido(props.eventoUuid, uuid, {
        valorBruto: Number(valorBruto),
        valorDesconto: Number(valorDesconto),
        valorLiquido: Number(valorLiquido),
        status,
        pagoEm: pagoEm ? pagoEm.replace("T", " ") : null,
      });
      if (!salvou) return;
      data.edicao.aberto = false;
      await carregar(data.pagina);
    }

    onMounted(() => void carregar());

    return {
      $q,
      ...toRefs(data),
      camposFiltro: CAMPOS_FILTRO,
      opcoesStatus: Object.entries(STATUS_PEDIDO).map(([value, { label }]) => ({ value, label })),
      totalPaginas,
      carregar,
      buscar,
      statusPedido,
      formatarData,
      formatarMoeda,
      formatarDocumento,
      detalhesIngresso,
      abrirEdicao,
      sugerirLiquido,
      descontoValido,
      salvarEdicao,
    };
  },
});
</script>
