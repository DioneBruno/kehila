<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <q-btn flat round dense icon="arrow_back" :to="{ name: 'servicos.prestadores' }" class="q-mr-sm" />
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">{{ prestador?.pessoa.nome ?? "Prestador" }}</p>
        <p class="text-caption text-grey-6 q-ma-none">{{ prestador?.pessoa.nomeFantasia ?? "" }}</p>
      </div>
      <div v-if="prestador" class="col-auto q-gutter-sm">
        <q-badge :color="corDe(PRESTADOR_STATUS, prestador.status)" :label="labelDe(PRESTADOR_STATUS, prestador.status)" />
      </div>
    </div>

    <div v-if="prestador" class="q-mb-md q-gutter-sm">
      <template v-if="prestador.status === 'pendente'">
        <q-btn unelevated no-caps color="positive" icon="check" label="Aprovar" @click="abrirAprovar" />
        <q-btn unelevated no-caps color="negative" icon="close" label="Recusar" @click="abrirMotivo('recusar')" />
      </template>
      <q-btn v-if="prestador.status === 'aprovado'" unelevated no-caps color="negative" icon="block" label="Suspender" @click="abrirMotivo('suspender')" />
      <q-btn v-if="prestador.status === 'suspenso'" unelevated no-caps color="positive" icon="restart_alt" label="Reativar" @click="reativar" />
      <q-btn v-if="prestador.status === 'aprovado' || prestador.status === 'suspenso'" outline no-caps color="primary" icon="workspace_premium" label="Trocar plano" @click="abrirTrocarPlano" />
    </div>

    <div v-if="prestador" class="row q-col-gutter-md">
      <div class="col-12 col-md-6">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Cadastro</div>
            <div class="text-caption text-grey-7">{{ prestador.pessoa.tipo === "PF" ? "CPF" : "CNPJ" }}</div>
            <div class="q-mb-sm">{{ formatarDocumento(prestador.pessoa.documento) }}</div>
            <div class="text-caption text-grey-7">Contato</div>
            <div class="q-mb-sm">{{ formatarTelefone(prestador.pessoa.telefone) }} {{ prestador.pessoa.email ?? "" }}</div>
            <div class="text-caption text-grey-7">Descrição</div>
            <div class="q-mb-sm" style="white-space: pre-wrap">{{ prestador.descricao ?? "-" }}</div>
            <div class="text-caption text-grey-7">Plano</div>
            <div class="q-mb-sm">{{ prestador.plano?.nome ?? "-" }}</div>
            <div v-if="prestador.motivoStatus">
              <div class="text-caption text-grey-7">Motivo</div>
              <div class="q-mb-sm">{{ prestador.motivoStatus }}</div>
            </div>
            <div class="text-caption text-grey-7">Nota</div>
            <div>{{ prestador.notaMedia === null ? "Sem avaliações" : `${prestador.notaMedia.toFixed(1)} (${prestador.avaliacoesQtd})` }}</div>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-md-6">
        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">
              Serviços <span v-if="prestador.servicos.length" class="text-grey-6">({{ prestador.servicos.length }})</span>
            </div>
            <q-chip v-for="s in prestador.servicos" :key="s.uuid" dense :label="s.nome" />
            <div v-if="!prestador.servicos.length" class="text-grey-6">Nenhum</div>
          </q-card-section>
        </q-card>
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Cidades atendidas</div>
            <q-chip v-for="c in prestador.cidades" :key="c.ibge" dense :label="`${c.nome}/${c.uf}`" />
            <div v-if="!prestador.cidades.length" class="text-grey-6">Nenhuma</div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-12">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Foto e portfólio</div>
            <div class="row q-gutter-sm">
              <q-img v-for="f in fotos" :key="f.uuid" :src="f.url" style="width: 140px; height: 140px" fit="cover" />
            </div>
            <div v-if="!fotos.length" class="text-grey-6">Sem fotos</div>
          </q-card-section>
        </q-card>
      </div>

      <div class="col-12">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Avaliações</div>
            <div v-if="!prestador.avaliacoes.length" class="text-grey-6">Nenhuma avaliação</div>
            <div v-for="a in prestador.avaliacoes" :key="a.uuid" class="q-mb-sm">
              <q-rating :model-value="a.nota" readonly size="1em" color="amber" :max="5" />
              <span class="text-caption text-grey-7 q-ml-sm">{{ a.cliente ?? "-" }} · {{ formatarDataHora(a.createdAt) }}</span>
              <div v-if="a.comentario" :class="{ 'text-grey-6 text-strike': a.comentarioOculto }">{{ a.comentario }}</div>
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <q-dialog v-model="dialogoPlano" persistent>
      <q-card style="width: 420px; max-width: 95vw">
        <q-form greedy @submit.prevent="confirmarPlano">
          <q-card-section>
            <p class="text-h6 q-ma-none">{{ aprovando ? "Aprovar prestador" : "Trocar plano" }}</p>
          </q-card-section>
          <q-card-section>
            <q-select
              v-model="planoUuid"
              filled
              emit-value
              map-options
              label="Plano *"
              :options="planoOpcoes"
              :rules="[(v) => !!v || 'Escolha o plano']"
              lazy-rules
              no-error-icon
            />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" color="grey-7" @click="dialogoPlano = false" />
            <q-btn unelevated no-caps type="submit" :label="aprovando ? 'Aprovar' : 'Salvar'" color="primary" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="dialogoMotivo" persistent>
      <q-card style="width: 420px; max-width: 95vw">
        <q-form greedy @submit.prevent="confirmarMotivo">
          <q-card-section>
            <p class="text-h6 q-ma-none">{{ acaoMotivo === "recusar" ? "Recusar prestador" : "Suspender prestador" }}</p>
          </q-card-section>
          <q-card-section>
            <q-input
              v-model="motivo"
              type="textarea"
              autogrow
              filled
              maxlength="500"
              label="Motivo *"
              :rules="[(v) => !!v?.trim() || 'O motivo é obrigatório']"
              lazy-rules
              no-error-icon
            />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" color="grey-7" @click="dialogoMotivo = false" />
            <q-btn unelevated no-caps type="submit" :label="acaoMotivo === 'recusar' ? 'Recusar' : 'Suspender'" color="negative" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import type { Plano } from "src/@modules/servicos/plano.http";
import type { PrestadorDetalhe } from "src/@modules/servicos/prestador.http";
import {
  PRESTADOR_STATUS,
  ServicosService,
  corDe,
  formatarDataHora,
  formatarDocumento,
  formatarTelefone,
  labelDe,
} from "./servicos.service";

export default defineComponent({
  name: "PrestadorDetalhe",
  setup() {
    const $route = useRoute();
    const $service = new ServicosService();
    const uuid = $route.params.uuid as string;

    const prestador = ref<PrestadorDetalhe | null>(null);
    const planos = ref<Plano[]>([]);
    const fotos = ref<{ uuid: string; url: string }[]>([]);

    const dialogoPlano = ref(false);
    const aprovando = ref(false);
    const planoUuid = ref<string | null>(null);

    const dialogoMotivo = ref(false);
    const acaoMotivo = ref<"recusar" | "suspender">("recusar");
    const motivo = ref("");

    const planoOpcoes = computed(() =>
      planos.value.filter((p) => p.ativo).map((p) => ({ label: p.nome, value: p.uuid })),
    );

    async function carregar() {
      prestador.value = await $service.buscarPrestador(uuid);
      const p = prestador.value;
      if (!p) return;
      // Portfólio e foto vêm por URL temporária de leitura.
      const uuids = [...(p.pessoa.fotoArquivoUuid ? [p.pessoa.fotoArquivoUuid] : []), ...p.portfolioUuids];
      fotos.value = await $service.urlsDeArquivos(uuids);
    }

    async function garantirPlanos() {
      if (!planos.value.length) planos.value = (await $service.listarPlanos()) ?? [];
    }

    async function abrirAprovar() {
      await garantirPlanos();
      aprovando.value = true;
      planoUuid.value = null;
      dialogoPlano.value = true;
    }

    async function abrirTrocarPlano() {
      await garantirPlanos();
      aprovando.value = false;
      planoUuid.value = prestador.value?.plano?.uuid ?? null;
      dialogoPlano.value = true;
    }

    async function confirmarPlano() {
      if (!planoUuid.value) return;
      const ok = aprovando.value
        ? await $service.aprovarPrestador(uuid, planoUuid.value)
        : await $service.alterarPlanoPrestador(uuid, planoUuid.value);
      if (ok) {
        dialogoPlano.value = false;
        await carregar();
      }
    }

    function abrirMotivo(acao: "recusar" | "suspender") {
      acaoMotivo.value = acao;
      motivo.value = "";
      dialogoMotivo.value = true;
    }

    async function confirmarMotivo() {
      const texto = motivo.value.trim();
      const ok =
        acaoMotivo.value === "recusar"
          ? await $service.recusarPrestador(uuid, texto)
          : await $service.suspenderPrestador(uuid, texto);
      if (ok) {
        dialogoMotivo.value = false;
        await carregar();
      }
    }

    async function reativar() {
      if (await $service.reativarPrestador(uuid)) await carregar();
    }

    onMounted(() => void carregar());

    return {
      prestador,
      fotos,
      dialogoPlano,
      aprovando,
      planoUuid,
      planoOpcoes,
      dialogoMotivo,
      acaoMotivo,
      motivo,
      abrirAprovar,
      abrirTrocarPlano,
      confirmarPlano,
      abrirMotivo,
      confirmarMotivo,
      reativar,
      PRESTADOR_STATUS,
      corDe,
      labelDe,
      formatarDataHora,
      formatarDocumento,
      formatarTelefone,
    };
  },
});
</script>
