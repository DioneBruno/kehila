<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <q-btn flat round dense icon="arrow_back" :to="{ name: 'servicos.ocorrencias' }" class="q-mr-sm" />
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Ocorrência</p>
        <p class="text-caption text-grey-6 q-ma-none">{{ ocorrencia?.pedido.titulo ?? "" }}</p>
      </div>
      <q-badge v-if="ocorrencia" :color="corDe(OCORRENCIA_STATUS, ocorrencia.status)" :label="labelDe(OCORRENCIA_STATUS, ocorrencia.status)" />
    </div>

    <div v-if="ocorrencia" class="row q-col-gutter-md">
      <div class="col-12 col-md-5">
        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Relato do cliente</div>
            <div style="white-space: pre-wrap">{{ ocorrencia.relato || "Sem relato" }}</div>
            <div class="text-caption text-grey-7 q-mt-sm">Aberta em {{ formatarDataHora(ocorrencia.criadaEm) }}</div>
          </q-card-section>
        </q-card>
        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Envolvidos</div>
            <div>Cliente: {{ ocorrencia.cliente.nome ?? "-" }} {{ formatarTelefone(ocorrencia.cliente.telefone) }}</div>
            <div>
              Prestador:
              <router-link :to="{ name: 'servicos.prestadores.detalhe', params: { uuid: ocorrencia.prestador.uuid } }">
                {{ ocorrencia.prestador.nome ?? "-" }}
              </router-link>
              {{ formatarTelefone(ocorrencia.prestador.telefone) }}
            </div>
            <div>
              Pedido:
              <router-link :to="{ name: 'servicos.pedidos.detalhe', params: { uuid: ocorrencia.pedido.uuid } }">
                {{ ocorrencia.pedido.titulo ?? "-" }}
              </router-link>
            </div>
          </q-card-section>
        </q-card>
        <q-card flat bordered>
          <q-card-section v-if="ocorrencia.status === 'resolvida'">
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Resolução</div>
            <div style="white-space: pre-wrap">{{ ocorrencia.observacao }}</div>
            <div class="text-caption text-grey-7 q-mt-sm">Resolvida em {{ formatarDataHora(ocorrencia.resolvidaEm) }}</div>
          </q-card-section>
          <q-form v-else greedy @submit.prevent="resolver">
            <q-card-section>
              <div class="text-subtitle1 text-weight-medium q-mb-sm">Resolver ocorrência</div>
              <q-input
                v-model="observacao"
                type="textarea"
                autogrow
                filled
                maxlength="2000"
                label="Observação *"
                :rules="[(v) => !!v?.trim() || 'A observação é obrigatória']"
                lazy-rules
                no-error-icon
              />
            </q-card-section>
            <q-card-actions align="right">
              <q-btn unelevated no-caps type="submit" color="primary" label="Resolver" />
            </q-card-actions>
          </q-form>
        </q-card>
      </div>

      <div class="col-12 col-md-7">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Conversa</div>
            <div v-if="!ocorrencia.mensagens.length" class="text-grey-6">Sem mensagens</div>
            <div
              v-for="m in ocorrencia.mensagens"
              :key="m.uuid"
              class="q-mb-sm q-pa-sm rounded-borders"
              :class="m.sistema ? 'bg-grey-2 text-grey-8' : 'bg-blue-1'"
            >
              <div class="text-caption text-grey-7">
                {{ m.sistema ? "Sistema" : autor(m.autorPessoaUuid) }} · {{ formatarDataHora(m.criadoEm) }}
              </div>
              <div v-if="m.texto" style="white-space: pre-wrap">{{ m.texto }}</div>
              <q-chip v-if="m.arquivo" dense square icon="attach_file" :label="`Anexo (${m.arquivo.midia})`" />
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>
  </q-page>
</template>

<script lang="ts">
import { defineComponent, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import type { OcorrenciaDetalhe } from "src/@modules/servicos/ocorrencia.http";
import {
  OCORRENCIA_STATUS,
  ServicosService,
  corDe,
  formatarDataHora,
  formatarTelefone,
  labelDe,
} from "./servicos.service";

export default defineComponent({
  name: "OcorrenciaDetalhe",
  setup() {
    const $route = useRoute();
    const $service = new ServicosService();
    const ocorrencia = ref<OcorrenciaDetalhe | null>(null);
    const observacao = ref("");

    async function carregar() {
      ocorrencia.value = await $service.buscarOcorrencia($route.params.uuid as string);
    }

    async function resolver() {
      if (!ocorrencia.value) return;
      if (await $service.resolverOcorrencia(ocorrencia.value.uuid, observacao.value.trim())) {
        observacao.value = "";
        await carregar();
      }
    }

    function autor(pessoaUuid: string | null) {
      const o = ocorrencia.value;
      if (!o) return "";
      if (pessoaUuid === o.cliente.uuid) return `Cliente (${o.cliente.nome ?? "-"})`;
      return `Prestador (${o.prestador.nome ?? "-"})`;
    }

    onMounted(() => void carregar());

    return { ocorrencia, observacao, resolver, autor, OCORRENCIA_STATUS, corDe, labelDe, formatarDataHora, formatarTelefone };
  },
});
</script>
