<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <q-btn flat round dense icon="arrow_back" :to="{ name: 'servicos.pedidos' }" class="q-mr-sm" />
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">{{ pedido?.titulo ?? "Pedido" }}</p>
        <p class="text-caption text-grey-6 q-ma-none">Detalhe do pedido (a conversa é privada entre cliente e prestador)</p>
      </div>
      <q-badge v-if="pedido" :color="corDe(PEDIDO_STATUS, pedido.status)" :label="labelDe(PEDIDO_STATUS, pedido.status)" />
    </div>

    <div v-if="pedido" class="row q-col-gutter-md">
      <div class="col-12 col-md-6">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Pedido</div>
            <div class="text-caption text-grey-7">Serviço</div>
            <div class="q-mb-sm">{{ pedido.servico?.nome ?? "-" }}</div>
            <div class="text-caption text-grey-7">Categoria</div>
            <div class="q-mb-sm">{{ pedido.categoria.nome ?? "-" }}</div>
            <div class="text-caption text-grey-7">Descrição</div>
            <div class="q-mb-sm" style="white-space: pre-wrap">{{ pedido.descricao ?? "-" }}</div>
            <div class="text-caption text-grey-7">Quando</div>
            <div class="q-mb-sm">{{ pedido.quando ?? "-" }}</div>
            <div class="text-caption text-grey-7">{{ pedido.trajeto ? "Partida" : "Endereço" }}</div>
            <div>{{ enderecoEmLinha }}</div>
            <a v-if="linkMapa" :href="linkMapa" target="_blank" rel="noopener" class="text-primary">
              <q-icon name="map" class="q-mr-xs" />{{ pedido.endereco.latitude }}, {{ pedido.endereco.longitude }} (ver no mapa)
            </a>
            <template v-if="pedido.trajeto">
              <div class="text-caption text-grey-7 q-mt-sm">Chegada</div>
              <div>{{ pedido.trajeto.destino.cidade ? `${pedido.trajeto.destino.cidade}/${pedido.trajeto.destino.uf}` : "Fora das cidades atendidas" }}</div>
              <a v-if="linkChegada" :href="linkChegada" target="_blank" rel="noopener" class="text-primary">
                <q-icon name="map" class="q-mr-xs" />{{ pedido.trajeto.destino.latitude }}, {{ pedido.trajeto.destino.longitude }} (ver no mapa)
              </a>
              <div class="text-caption text-grey-7 q-mt-sm">Distância (linha reta)</div>
              <div>{{ formatarKm(pedido.trajeto.distanciaKm) }}</div>
              <a v-if="linkRota" :href="linkRota" target="_blank" rel="noopener" class="text-primary">
                <q-icon name="directions" class="q-mr-xs" />Ver rota no mapa
              </a>
            </template>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-md-6">
        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Cliente</div>
            <div>{{ pedido.cliente.nome ?? "-" }}</div>
            <div class="text-caption text-grey-7">{{ formatarTelefone(pedido.cliente.telefone) }} {{ pedido.cliente.email ?? "" }}</div>
          </q-card-section>
        </q-card>
        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Datas</div>
            <div>Criado em {{ formatarDataHora(pedido.criadoEm) }}</div>
            <div v-if="pedido.expiraEm">Expira em {{ formatarDataHora(pedido.expiraEm) }}</div>
            <div v-if="pedido.contratadoEm">Contratado em {{ formatarDataHora(pedido.contratadoEm) }}</div>
            <div v-if="pedido.finalizadoEm">Finalizado em {{ formatarDataHora(pedido.finalizadoEm) }}</div>
            <div v-if="pedido.canceladoEm">Cancelado em {{ formatarDataHora(pedido.canceladoEm) }}</div>
          </q-card-section>
        </q-card>
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Prestadores</div>
            <div v-if="pedido.contratado" class="q-mb-sm">
              <q-badge color="blue-6" label="Contratado" class="q-mr-sm" />
              <router-link :to="{ name: 'servicos.prestadores.detalhe', params: { uuid: pedido.contratado.uuid } }">
                {{ pedido.contratado.nome ?? "-" }}
              </router-link>
              <span class="text-caption text-grey-7"> {{ formatarTelefone(pedido.contratado.telefone) }}</span>
            </div>
            <div v-if="!pedido.interessados.length" class="text-grey-6">Nenhum prestador entrou em contato</div>
            <div v-for="i in pedido.interessados" :key="i.uuid">
              <router-link :to="{ name: 'servicos.prestadores.detalhe', params: { uuid: i.uuid } }">{{ i.nome ?? "-" }}</router-link>
              <span class="text-caption text-grey-7"> · conversa {{ i.conversaStatus }}</span>
            </div>
          </q-card-section>
        </q-card>
      </div>
      <div v-if="midias.length" class="col-12">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Mídias</div>
            <div class="row q-gutter-sm">
              <template v-for="m in midias" :key="m.uuid">
                <q-img v-if="m.midia === 'foto'" :src="m.url" style="width: 140px; height: 140px" fit="cover" />
                <video v-else-if="m.midia === 'video'" :src="m.url" controls style="width: 220px; max-height: 160px" />
                <audio v-else :src="m.url" controls />
              </template>
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import type { PedidoDetalhe } from "src/@modules/servicos/pedido.http";
import {
  PEDIDO_STATUS,
  ServicosService,
  corDe,
  formatarDataHora,
  formatarTelefone,
  labelDe,
} from "./servicos.service";

export default defineComponent({
  name: "PedidoDetalhe",
  setup() {
    const $route = useRoute();
    const $service = new ServicosService();
    const pedido = ref<PedidoDetalhe | null>(null);
    const urls = ref<Record<string, string>>({});

    const midias = computed(() =>
      (pedido.value?.arquivos ?? []).filter((a) => urls.value[a.uuid]).map((a) => ({ ...a, url: urls.value[a.uuid] })),
    );

    const enderecoEmLinha = computed(() => {
      const e = pedido.value?.endereco;
      if (!e) return "";
      const rua = [e.logradouro, e.numero, e.complemento].filter(Boolean).join(", ");
      return [rua, e.bairro, `${e.cidade}/${e.uf}`, e.cep].filter(Boolean).join(" - ");
    });

    const linkMapa = computed(() => {
      const e = pedido.value?.endereco;
      if (!e || e.latitude === null || e.longitude === null) return null;
      return `https://www.google.com/maps/search/?api=1&query=${e.latitude},${e.longitude}`;
    });

    const linkChegada = computed(() => {
      const d = pedido.value?.trajeto?.destino;
      if (!d || d.latitude === null || d.longitude === null) return null;
      return `https://www.google.com/maps/search/?api=1&query=${d.latitude},${d.longitude}`;
    });

    const linkRota = computed(() => {
      const e = pedido.value?.endereco;
      const d = pedido.value?.trajeto?.destino;
      if (!e || !d || e.latitude === null || d.latitude === null) return null;
      return `https://www.google.com/maps/dir/?api=1&origin=${e.latitude},${e.longitude}&destination=${d.latitude},${d.longitude}`;
    });

    const formatarKm = (km: number) => `${km.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;

    onMounted(async () => {
      pedido.value = await $service.buscarPedido($route.params.uuid as string);
      const lista = await $service.urlsDeArquivos((pedido.value?.arquivos ?? []).map((a) => a.uuid));
      urls.value = Object.fromEntries(lista.map((u) => [u.uuid, u.url]));
    });

    return { pedido, midias, enderecoEmLinha, linkMapa, linkChegada, linkRota, formatarKm, PEDIDO_STATUS, corDe, labelDe, formatarDataHora, formatarTelefone };
  },
});
</script>
