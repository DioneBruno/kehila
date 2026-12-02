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
      <q-btn flat dense round icon="refresh" color="primary" aria-label="Atualizar" @click="carregar(pagina)">
        <q-tooltip>Atualizar</q-tooltip>
      </q-btn>
    </div>

    <q-linear-progress v-if="carregando" indeterminate color="primary" class="q-mb-sm" />

    <!-- Pedidos -->
    <q-card v-for="pedido in pedidos" :key="pedido.uuid" flat bordered class="q-mb-md">
      <q-card-section class="row items-start q-col-gutter-sm">
        <div class="col-12 col-sm" style="min-width: 0">
          <div class="text-weight-bold" style="word-break: break-word">
            {{ pedido.usuarioNome || "Usuário não identificado" }}
          </div>
          <div class="text-caption text-grey-7" style="word-break: break-word">
            CPF: {{ formatarDocumento(pedido.usuarioCpf) }}
            <template v-if="pedido.usuarioEmail"> &middot; {{ pedido.usuarioEmail }}</template>
            <template v-if="pedido.usuarioTelefone"> &middot; {{ pedido.usuarioTelefone }}</template>
          </div>
          <div class="text-caption text-grey-7">Criado em {{ formatarData(pedido.createdAt) }}</div>
        </div>
        <div class="col-12 col-sm-auto" :class="{ 'text-right': $q.screen.gt.xs }">
          <q-badge :color="statusInfo(pedido.status).cor" :label="statusInfo(pedido.status).label" />
          <div class="text-weight-bold q-mt-xs">{{ formatarMoeda(pedido.valorLiquido) }}</div>
          <div class="text-caption" :class="pedido.valorPago > 0 ? 'text-positive' : 'text-grey-7'">
            Pago: {{ formatarMoeda(pedido.valorPago) }}
          </div>
        </div>
      </q-card-section>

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
              <q-item-label caption class="text-right">{{ ingresso.tipoIngressoNome }}</q-item-label>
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
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, reactive, toRefs } from "vue";
import { useQuasar } from "quasar";
import { ApiDate } from "src/shared/apiDate.service";
import { EventoService } from "./evento.service";

const POR_PAGINA = 20;

const STATUS_PEDIDO: Record<string, { label: string; cor: string }> = {
  pendente: { label: "Pendente", cor: "orange-8" },
  pagamento_gerado: { label: "Cobrança gerada", cor: "primary" },
  cancelado: { label: "Cancelado", cor: "negative" },
};

type CampoFiltro =
  | "usuarioNome"
  | "usuarioCpf"
  | "pessoaNome"
  | "pessoaEmail"
  | "pessoaDocumento";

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

    function statusInfo(status: string) {
      return STATUS_PEDIDO[status] ?? { label: status, cor: "grey" };
    }

    function formatarData(valor: string) {
      return ApiDate.format(valor, "DD/MM/YYYY HH:mm");
    }

    function formatarMoeda(valor: number) {
      return (valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    }

    function formatarDocumento(documento: string | null) {
      if (!documento) return "não informado";
      return documento
        .replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4")
        .replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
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

    onMounted(() => void carregar());

    return {
      $q,
      ...toRefs(data),
      camposFiltro: CAMPOS_FILTRO,
      opcoesStatus: Object.entries(STATUS_PEDIDO).map(([value, { label }]) => ({ value, label })),
      totalPaginas,
      carregar,
      buscar,
      statusInfo,
      formatarData,
      formatarMoeda,
      formatarDocumento,
      detalhesIngresso,
    };
  },
});
</script>
