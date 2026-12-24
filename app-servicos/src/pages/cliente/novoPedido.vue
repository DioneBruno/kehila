<template>
  <q-page class="pagina">
    <div class="row items-center q-mb-sm">
      <q-btn flat round icon="arrow_back" aria-label="Voltar" @click="voltar" />
      <div class="text-h6">Pedir um serviço</div>
    </div>

    <q-stepper
      v-model="passo"
      vertical
      flat
      animated
      color="primary"
      class="passos bg-transparent"
    >
      <q-step
        :name="1"
        title="Que serviço você precisa?"
        :caption="servicoEscolhido?.caminho"
        icon="category"
        :done="passo > 1"
      >
        <div v-if="carregandoCategorias" class="text-center q-pa-md">
          <q-spinner color="primary" size="28px" />
        </div>
        <div v-else-if="!categorias.length" class="text-grey-7">
          Nenhum serviço disponível no momento.
        </div>
        <template v-else>
          <busca-servicos
            :arvore="categorias"
            class="q-mb-md"
            @escolher="escolherServico"
            @buscando="buscando = $event"
          />

          <template v-if="!buscando">
            <div v-if="categoriaAberta">
              <q-btn
                flat
                dense
                no-caps
                color="primary"
                icon="arrow_back"
                label="Outras categorias"
                class="q-mb-sm"
                @click="categoriaAbertaUuid = ''"
              />
              <div class="row items-center no-wrap q-gutter-x-md q-mb-md">
                <q-avatar size="56px" rounded class="miniatura">
                  <img
                    v-if="categoriaAberta.imagemUrl"
                    :src="categoriaAberta.imagemUrl"
                    :alt="categoriaAberta.nome"
                  />
                  <q-icon
                    v-else
                    :name="categoriaAberta.icone || 'build'"
                    size="30px"
                    color="primary"
                  />
                </q-avatar>
                <div class="col">
                  <div class="text-subtitle1 text-weight-bold">
                    {{ categoriaAberta.nome }}
                  </div>
                  <div class="text-caption text-grey-7">
                    Toque no serviço que você precisa.
                  </div>
                </div>
              </div>

              <q-card
                v-for="g in categoriaAberta.grupos"
                :key="g.uuid"
                flat
                bordered
                class="grupo q-mb-md"
              >
                <div class="grupo-titulo row items-center no-wrap">
                  <q-icon
                    :name="g.icone || categoriaAberta.icone || 'grid_view'"
                    color="primary"
                    size="20px"
                    class="q-mr-sm"
                  />
                  <div class="col text-subtitle2 text-weight-bold">
                    {{ g.nome }}
                  </div>
                  <q-badge
                    rounded
                    color="grey-3"
                    text-color="grey-8"
                    :label="g.servicos.length"
                    :aria-label="`${g.servicos.length} serviços`"
                  />
                </div>
                <q-separator />
                <div class="chips q-pa-md">
                  <q-chip
                    v-for="sv in g.servicos"
                    :key="sv.uuid"
                    clickable
                    :outline="servicoUuid !== sv.uuid"
                    color="primary"
                    :text-color="servicoUuid === sv.uuid ? 'white' : 'primary'"
                    class="servico"
                    :icon="
                      sv.icone || g.icone || categoriaAberta.icone || 'build'
                    "
                    @click="escolherServico(sv.uuid)"
                  >
                    {{ sv.nome }}
                  </q-chip>
                </div>
              </q-card>
            </div>

            <div v-else class="column q-gutter-y-sm">
              <q-card
                v-for="c in categorias"
                :key="c.uuid"
                v-ripple
                flat
                bordered
                tabindex="0"
                role="button"
                class="categoria cursor-pointer"
                :class="{
                  'categoria--escolhida':
                    servicoEscolhido?.categoriaUuid === c.uuid,
                }"
                @click="categoriaAbertaUuid = c.uuid"
                @keyup.enter="categoriaAbertaUuid = c.uuid"
              >
                <div class="row items-center no-wrap q-pa-sm q-gutter-x-md">
                  <q-avatar size="56px" rounded class="miniatura">
                    <img v-if="c.imagemUrl" :src="c.imagemUrl" :alt="c.nome" />
                    <q-icon
                      v-else
                      :name="c.icone || 'build'"
                      size="30px"
                      color="primary"
                    />
                  </q-avatar>
                  <div class="col">
                    <div class="text-body1 text-weight-medium ellipsis-2-lines">
                      {{ c.nome }}
                    </div>
                    <div class="text-caption text-grey-7">
                      {{ resumoCategoria(c) }}
                    </div>
                  </div>
                  <q-icon name="chevron_right" size="24px" color="grey-6" />
                </div>
              </q-card>
            </div>
          </template>
        </template>
      </q-step>

      <q-step
        v-if="!pulaDetalhes"
        :name="2"
        :title="pedeTrajeto ? 'Detalhes do pedido' : 'Conte o que você precisa'"
        :icon="aceitaMidia ? 'mic' : 'edit_note'"
        :done="passo > 2"
      >
        <div class="column q-gutter-y-md">
          <q-input
            v-model="descricao"
            outlined
            autogrow
            stack-label
            lines="3"
            type="textarea"
            :label="rotuloDescricao"
            maxlength="5000"
          />

          <div v-if="aceitaMidia">
            <div class="text-subtitle2 q-mb-xs">Áudio</div>
            <gravador-audio
              v-if="limites"
              :max-segundos="limites.audioMaxSeg"
              rotulo="Gravar um áudio"
              rotulo-usar="Usar este áudio"
              :desativado="quantidade('audio') >= limites.pedidoMaxAudios"
              @pronto="adicionar"
            />
            <div v-if="limites" class="text-caption text-grey-7 q-mt-xs">
              Até {{ limites.pedidoMaxAudios }} áudios, de no máximo
              {{ formatarSegundos(limites.audioMaxSeg) }} (minutos:segundos)
              cada.
            </div>
          </div>

          <div v-if="aceitaMidia">
            <div class="text-subtitle2 q-mb-xs">Fotos e vídeos</div>
            <captura-midia
              :limites="limites"
              :desativado-foto="
                !!limites && quantidade('foto') >= limites.pedidoMaxFotos
              "
              :desativado-video="
                !!limites && quantidade('video') >= limites.pedidoMaxVideos
              "
              @pronto="adicionar"
            />
            <div v-if="limites" class="text-caption text-grey-7 q-mt-xs">
              Até {{ limites.pedidoMaxFotos }} fotos e
              {{ limites.pedidoMaxVideos }} vídeos de
              {{ limites.videoMaxSeg }} segundos.
            </div>
          </div>

          <div
            v-if="aceitaMidia && !limites && !carregandoLimites"
            class="text-negative text-caption"
          >
            Não foi possível carregar as regras de envio de arquivos.
            <q-btn
              flat
              dense
              no-caps
              color="primary"
              label="Tentar de novo"
              @click="carregarLimites"
            />
          </div>

          <q-list
            v-if="aceitaMidia && midias.length"
            bordered
            separator
            class="bg-white rounded-borders"
          >
            <q-item v-for="m in midias" :key="m.id">
              <q-item-section avatar>
                <q-avatar rounded size="48px" color="grey-3">
                  <img v-if="m.midia === 'foto'" :src="m.previewUrl" alt="" />
                  <q-icon
                    v-else
                    :name="m.midia === 'video' ? 'videocam' : 'mic'"
                  />
                </q-avatar>
              </q-item-section>
              <q-item-section>
                <q-item-label>{{ rotuloMidia(m) }}</q-item-label>
                <q-item-label v-if="m.estado === 'enviando'" caption
                  ><q-linear-progress
                    indeterminate
                    color="primary"
                    class="q-mt-xs"
                /></q-item-label>
                <q-item-label
                  v-else-if="m.estado === 'enviado'"
                  caption
                  class="text-positive"
                  >Enviado</q-item-label
                >
                <q-item-label
                  v-else-if="m.estado === 'erro'"
                  caption
                  class="text-negative"
                  >{{ m.erro }}</q-item-label
                >
              </q-item-section>
              <q-item-section side>
                <q-btn
                  flat
                  round
                  icon="delete"
                  color="grey-7"
                  aria-label="Remover"
                  :disable="enviando"
                  @click="remover(m)"
                />
              </q-item-section>
            </q-item>
          </q-list>
        </div>

        <q-stepper-navigation class="row q-gutter-x-sm">
          <q-btn
            color="primary"
            unelevated
            no-caps
            label="Continuar"
            class="botao-grande"
            @click="irParaPasso3"
          />
          <q-btn
            flat
            no-caps
            color="primary"
            label="Voltar"
            @click="passo = 1"
          />
        </q-stepper-navigation>
      </q-step>

      <q-step
        :name="3"
        :title="pedeTrajeto ? 'Trajeto' : 'Onde'"
        :icon="pedeTrajeto ? 'route' : 'place'"
        :done="passo > 3"
      >
        <q-form class="column q-gutter-y-md" @submit.prevent="irParaQuando">
          <!-- Trajeto: dois cartões (A partida, B chegada) ligados pela distância. -->
          <template v-if="pedeTrajeto">
            <div class="text-body2 text-grey-8">
              Informe os <b>dois locais</b> do trajeto. Só quem você contratar
              vê os pontos exatos.
            </div>

            <q-card flat bordered :class="['ponto', `ponto--${estadoPartida}`]">
              <q-card-section class="row items-center no-wrap q-pb-sm">
                <q-avatar
                  size="40px"
                  color="positive"
                  text-color="white"
                  class="text-weight-bold"
                  >A</q-avatar
                >
                <div class="col q-ml-md">
                  <div class="text-subtitle1 text-weight-bold">
                    Local de partida
                  </div>
                  <div class="text-caption text-grey-7">De onde vai sair</div>
                </div>
                <q-chip
                  dense
                  v-bind="CHIP_ESTADO[estadoPartida]"
                  class="q-mr-none"
                />
              </q-card-section>
              <q-card-section v-if="coordenadas" class="q-py-none text-body2">
                <div v-if="enderecoPartida">
                  <q-icon name="home" class="q-mr-xs" />{{
                    textoEndereco(enderecoPartida)
                  }}
                </div>
                <q-spinner v-if="buscandoCidade" size="16px" color="primary" />
                <template v-else-if="cidadeDoLocal">
                  <q-icon name="location_city" class="q-mr-xs" />{{
                    cidadeDoLocal.nome
                  }}
                  - {{ cidadeDoLocal.uf }}
                </template>
                <div v-else-if="cidadeDoLocal === null" class="text-negative">
                  <q-icon name="error_outline" class="q-mr-xs" />Fica fora da
                  área atendida. Ajuste o ponto.
                </div>
              </q-card-section>
              <q-card-section class="row q-col-gutter-sm">
                <div class="col-6">
                  <q-btn
                    unelevated
                    no-caps
                    color="primary"
                    icon="home"
                    label="Endereço"
                    class="full-width botao-grande"
                    @click="informarEnderecoPartida"
                  />
                </div>
                <div class="col-6">
                  <q-btn
                    outline
                    no-caps
                    color="primary"
                    icon="map"
                    :label="coordenadas ? 'Ajustar' : 'No mapa'"
                    class="full-width botao-grande"
                    @click="abrirMapa"
                  />
                </div>
              </q-card-section>
            </q-card>

            <div class="conector row items-center no-wrap">
              <div class="conector-linha" />
              <div
                class="q-ml-md text-body2"
                :class="
                  distancia !== null
                    ? 'text-primary text-weight-bold'
                    : 'text-grey-6'
                "
              >
                <q-icon name="south" class="q-mr-xs" />{{
                  distancia !== null
                    ? `Aproximadamente ${formatarKm(distancia)}`
                    : "Marque os dois locais para ver a distância"
                }}
              </div>
            </div>

            <q-card flat bordered :class="['ponto', `ponto--${estadoChegada}`]">
              <q-card-section class="row items-center no-wrap q-pb-sm">
                <q-avatar
                  size="40px"
                  color="negative"
                  text-color="white"
                  class="text-weight-bold"
                  >B</q-avatar
                >
                <div class="col q-ml-md">
                  <div class="text-subtitle1 text-weight-bold">
                    Local de chegada
                  </div>
                  <div class="text-caption text-grey-7">Para onde vai</div>
                </div>
                <q-chip
                  dense
                  v-bind="CHIP_ESTADO[estadoChegada]"
                  class="q-mr-none"
                />
              </q-card-section>
              <q-card-section v-if="destino" class="q-py-none text-body2">
                <div v-if="enderecoChegada">
                  <q-icon name="home" class="q-mr-xs" />{{
                    textoEndereco(enderecoChegada)
                  }}
                </div>
                <q-spinner
                  v-if="buscandoCidadeDestino"
                  size="16px"
                  color="primary"
                />
                <template v-else-if="cidadeDoDestino">
                  <q-icon name="location_city" class="q-mr-xs" />{{
                    cidadeDoDestino.nome
                  }}
                  - {{ cidadeDoDestino.uf }}
                </template>
                <template v-else-if="cidadeDoDestino === null">
                  <q-icon name="location_city" class="q-mr-xs" />Fora das
                  cidades atendidas (pode)
                </template>
              </q-card-section>
              <q-card-section class="row q-col-gutter-sm">
                <div class="col-6">
                  <q-btn
                    unelevated
                    no-caps
                    color="primary"
                    icon="home"
                    label="Endereço"
                    class="full-width botao-grande"
                    @click="informarEnderecoChegada"
                  />
                </div>
                <div class="col-6">
                  <q-btn
                    outline
                    no-caps
                    color="primary"
                    icon="map"
                    :label="destino ? 'Ajustar' : 'No mapa'"
                    class="full-width botao-grande"
                    @click="abrirMapaChegada"
                  />
                </div>
              </q-card-section>
            </q-card>
          </template>

          <template v-else>
            <q-tabs
              v-model="abaLocal"
              no-caps
              inline-label
              align="justify"
              active-color="primary"
              indicator-color="primary"
              class="text-grey-7"
            >
              <q-tab name="mapa" icon="map" label="No mapa" />
              <q-tab name="endereco" icon="home" label="Endereço" />
            </q-tabs>

            <div v-if="abaLocal === 'mapa'">
              <div class="text-caption text-grey-7 q-mb-sm">
                Use sua localização ou marque o ponto no mapa. Só quem você
                contratar vê o ponto exato.
              </div>
              <div class="column q-gutter-y-sm q-mb-md">
                <q-btn
                  outline
                  no-caps
                  color="primary"
                  icon="map"
                  label="Informar no mapa"
                  class="botao-grande"
                  @click="abrirMapa"
                />
              </div>
              <q-btn
                v-if="local.latitude || local.longitude"
                flat
                dense
                no-caps
                color="grey-8"
                icon="close"
                label="Limpar"
                @click="limparLocal"
              />
              <div v-if="coordenadas" class="q-mt-sm">
                <div v-if="enderecoPartida">
                  <q-icon name="home" class="q-mr-xs" />{{
                    textoEndereco(enderecoPartida)
                  }}
                </div>
                <q-spinner
                  v-if="buscandoCidade"
                  size="16px"
                  color="primary"
                  class="q-mr-xs"
                />
                <template v-else-if="cidadeDoLocal">
                  <q-icon
                    name="location_city"
                    color="positive"
                    class="q-mr-xs"
                  />Cidade: {{ cidadeDoLocal.nome }} - {{ cidadeDoLocal.uf }}
                </template>
                <div v-else-if="cidadeDoLocal === null" class="text-negative">
                  <q-icon name="error_outline" class="q-mr-xs" />O local marcado
                  fica fora da área atendida. Ajuste o ponto ou use a aba
                  Endereço.
                </div>
              </div>
            </div>

            <template v-else>
              <campo-cep v-model="endereco.cep" @achado="preencherPeloCep" />
              <seletor-cidade
                v-model="cidade"
                :rules="[(v: unknown) => !!v || 'Escolha a cidade']"
              />
              <q-input
                v-model="endereco.bairro"
                outlined
                label="Bairro"
                :rules="[(v: string) => !!v?.trim() || 'Informe o bairro']"
                lazy-rules
              />
              <q-input
                v-model="endereco.logradouro"
                outlined
                label="Rua"
                :rules="[(v: string) => !!v?.trim() || 'Informe a rua']"
                lazy-rules
              />
              <div class="row q-col-gutter-sm">
                <div class="col-5">
                  <q-input v-model="endereco.numero" outlined label="Número" />
                </div>
                <div class="col-7">
                  <q-input
                    v-model="endereco.complemento"
                    outlined
                    label="Complemento"
                  />
                </div>
              </div>
            </template>
          </template>

          <!-- Sem mídia não há a etapa de detalhes: o texto vem aqui. -->
          <q-input
            v-if="pulaDetalhes"
            v-model="descricao"
            outlined
            autogrow
            stack-label
            lines="2"
            type="textarea"
            label="Detalhes"
            :hint="rotuloDescricao"
            maxlength="5000"
          />

          <q-btn
            type="submit"
            color="primary"
            unelevated
            no-caps
            label="Continuar"
            class="botao-grande"
          />
          <q-btn
            flat
            no-caps
            color="primary"
            label="Voltar"
            @click="passo = passoAntesDoLocal"
          />
        </q-form>
      </q-step>

      <q-step :name="4" title="Quando" icon="schedule">
        <q-form class="column q-gutter-y-md" @submit.prevent="enviar">
          <div>
            <div class="text-subtitle2 q-mb-xs">Quando você precisa?</div>
            <div class="row q-gutter-xs q-mb-sm">
              <q-chip
                v-for="opcao in OPCOES_QUANDO"
                :key="opcao"
                clickable
                :outline="quando !== opcao"
                color="primary"
                :text-color="quando === opcao ? 'white' : 'primary'"
                :label="opcao"
                @click="quando = opcao"
              />
            </div>
            <q-input
              v-model="quando"
              outlined
              label="Ou escreva (ex.: sexta de manhã)"
              maxlength="60"
            />
          </div>

          <q-btn
            type="submit"
            color="primary"
            unelevated
            no-caps
            label="Enviar pedido"
            class="botao-grande"
            :loading="enviando"
          />
          <q-btn
            flat
            no-caps
            color="primary"
            label="Voltar"
            :disable="enviando"
            @click="passo = 3"
          />
        </q-form>
      </q-step>
    </q-stepper>
    <mapa-local ref="mapa" />
    <endereco-trajeto ref="dialogoEndereco" />
  </q-page>
</template>

<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { Notify } from "quasar";
import { useRoute, useRouter } from "vue-router";
import BuscaServicos from "components/BuscaServicos.vue";
import CampoCep from "components/CampoCep.vue";
import CapturaMidia from "components/CapturaMidia.vue";
import EnderecoTrajeto from "components/EnderecoTrajeto.vue";
import GravadorAudio from "components/GravadorAudio.vue";
import MapaLocal from "components/MapaLocal.vue";
import SeletorCidade from "components/SeletorCidade.vue";
import { enviarArquivo } from "src/@modules/servicos/arquivo.http";
import type { MidiaPendente } from "src/@modules/servicos/arquivo.http";
import { useCatalogoStore } from "src/stores/catalogo";
import type { CategoriaPublica } from "src/@modules/servicos/categoria.http";
import type { EnderecoDoCep } from "src/@modules/servicos/cep";
import type { Cidade } from "src/@modules/servicos/cidade.http";
import { formatarSegundos, liberarMidia } from "src/@modules/servicos/midia";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import {
  distanciaKm,
  formatarKm,
  latitudeValida,
  lerCoordenada,
  longitudeValida,
  type Coordenadas,
} from "src/@modules/servicos/localizacao";
import {
  textoEndereco,
  type EnderecoDigitado,
  type LocalEscolhido,
} from "src/@modules/servicos/geocodificar";
import { useMarcaStore } from "src/stores/marca";
import { useSessaoStore } from "src/stores/sessao";

const OPCOES_QUANDO = ["Agora", "Hoje", "Esta semana", "Sem pressa"];
// Mesma regra e mensagem do backend: vídeo sozinho não explica o pedido.
const MSG_SEM_CONTEUDO = "Conte o que precisa por texto, áudio ou foto";

const router = useRouter();
const route = useRoute();
const marca = useMarcaStore();
const sessao = useSessaoStore();

const passo = ref(1);
const mapa = ref<InstanceType<typeof MapaLocal> | null>(null);
const dialogoEndereco = ref<InstanceType<typeof EnderecoTrajeto> | null>(null);
// Texto dos campos (aceita vírgula); só vira número no envio.
const local = reactive({ latitude: "", longitude: "" });
/** Como o cliente informa o local; só o que está na aba aberta vai no pedido. */
const abaLocal = ref<"mapa" | "endereco">("mapa");
// Cidade atendida cujo perímetro contém o ponto: undefined = ainda não consultado; null = fora da área.
const cidadeDoLocal = ref<Cidade | null | undefined>(undefined);
const buscandoCidade = ref(false);
const coordenadas = computed(() => coordenadasDoForm());
let consulta = 0;
watch(coordenadas, async (c) => {
  const minha = ++consulta;
  cidadeDoLocal.value = undefined;
  if (!c) return;
  buscandoCidade.value = true;
  try {
    const { cidade: achada } = await pedidoHttp.cidadeDoLocal(c);
    if (minha === consulta) cidadeDoLocal.value = achada;
  } catch {
    // Sem resposta, o envio confere de novo no backend.
  } finally {
    if (minha === consulta) buscandoCidade.value = false;
  }
});
const catalogo = useCatalogoStore();
const categorias = computed(() => catalogo.categorias);
const carregandoCategorias = ref(!catalogo.arvore);
const carregandoLimites = ref(false);
const servicoUuid = ref("");
/** Categoria aberta no passo 1 (mostra os grupos e serviços dela sem sair da página). */
const categoriaAbertaUuid = ref("");
const buscando = ref(false);
const descricao = ref("");
const midias = ref<MidiaPendente[]>([]);
const quando = ref("");
const enviando = ref(false);

const limites = computed(() => marca.limites);

const categoriaAberta = computed(
  () =>
    categorias.value.find((c) => c.uuid === categoriaAbertaUuid.value) ?? null,
);

/** Serviço escolhido com a categoria de origem; `null` se não está (ou deixou de estar) na árvore visível. */
const servicoEscolhido = computed(() => {
  for (const c of categorias.value) {
    for (const g of c.grupos) {
      const sv = g.servicos.find((x) => x.uuid === servicoUuid.value);
      if (sv)
        return {
          categoriaUuid: c.uuid,
          caminho: `${c.nome} › ${sv.nome}`,
          pedeTrajeto: sv.pedeTrajeto,
          aceitaMidia: sv.aceitaMidia,
        };
    }
  }
  return null;
});

/** Parâmetros do serviço escolhido (cadastrados no painel). */
const pedeTrajeto = computed(() => !!servicoEscolhido.value?.pedeTrajeto);
const aceitaMidia = computed(() => servicoEscolhido.value?.aceitaMidia ?? true);
/** Chegada (só em serviço com trajeto); a partida é o local marcado no mapa. */
const destino = ref<Coordenadas | null>(null);
/** Endereços digitados da partida (ou do local do serviço, sem trajeto) e da chegada; null quando o ponto foi marcado direto no mapa. */
const enderecoPartida = ref<EnderecoDigitado | null>(null);
const enderecoChegada = ref<EnderecoDigitado | null>(null);
const distancia = computed(() =>
  coordenadas.value && destino.value
    ? distanciaKm(coordenadas.value, destino.value)
    : null,
);
// O trajeto tem os próprios botões (Endereço e No mapa) em cada ponto: sem as abas.
watch(pedeTrajeto, (sim) => {
  if (sim) abaLocal.value = "mapa";
});

/** Serviço sem mídia: a etapa de detalhes some e o pedido vai direto para o local (o texto fica nessa etapa). */
const pulaDetalhes = computed(() => !aceitaMidia.value);
const passoAntesDoLocal = computed(() => (pulaDetalhes.value ? 1 : 2));

type EstadoPonto = "pendente" | "buscando" | "fora" | "ok";
const CHIP_ESTADO: Record<
  EstadoPonto,
  { label: string; icon: string; color: string; textColor: string }
> = {
  pendente: {
    label: "Falta marcar",
    icon: "priority_high",
    color: "orange-2",
    textColor: "orange-10",
  },
  buscando: {
    label: "Conferindo",
    icon: "hourglass_empty",
    color: "grey-3",
    textColor: "grey-8",
  },
  fora: {
    label: "Fora da área",
    icon: "error_outline",
    color: "red-1",
    textColor: "negative",
  },
  ok: {
    label: "Marcado",
    icon: "check",
    color: "positive",
    textColor: "white",
  },
};
const estadoPartida = computed<EstadoPonto>(() => {
  if (!coordenadas.value) return "pendente";
  if (buscandoCidade.value) return "buscando";
  return cidadeDoLocal.value === null ? "fora" : "ok";
});
// A chegada pode ficar fora da área: marcada já basta.
const estadoChegada = computed<EstadoPonto>(() =>
  destino.value ? "ok" : "pendente",
);

// Cidade da chegada, só para mostrar (undefined = não consultado; null = fora das cidades atendidas).
const cidadeDoDestino = ref<Cidade | null | undefined>(undefined);
const buscandoCidadeDestino = ref(false);
let consultaDestino = 0;
watch(destino, async (c) => {
  const minha = ++consultaDestino;
  cidadeDoDestino.value = undefined;
  if (!c) return;
  buscandoCidadeDestino.value = true;
  try {
    const { cidade: achada } = await pedidoHttp.cidadeDoLocal(c);
    if (minha === consultaDestino) cidadeDoDestino.value = achada;
  } catch {
    // Só informativo: sem resposta, não mostra a cidade.
  } finally {
    if (minha === consultaDestino) buscandoCidadeDestino.value = false;
  }
});

const rotuloDescricao = computed(() => {
  if (pedeTrajeto.value) return "O que levar, quantas pessoas, observações";
  if (!aceitaMidia.value) return "Descreva o serviço";
  return "Descreva o serviço (opcional se enviar áudio ou foto)";
});

function resumoCategoria(c: CategoriaPublica) {
  const total = c.grupos.reduce((n, g) => n + g.servicos.length, 0);
  return total === 1 ? "1 serviço" : `${total} serviços`;
}

// Endereço pré-preenchido com o do perfil.
const p = sessao.pessoa;
const endereco = reactive({
  cep: p?.cep ?? "",
  logradouro: p?.logradouro ?? "",
  numero: p?.numero ?? "",
  complemento: p?.complemento ?? "",
  bairro: p?.bairro ?? "",
});
const cidade = ref<Cidade | null>(
  p?.cidadeIbge && p.cidade && p.uf
    ? { ibge: Number(p.cidadeIbge), nome: p.cidade, uf: p.uf }
    : null,
);

/** Preenche com o endereço do CEP; número e complemento eram da rua anterior. */
function preencherPeloCep(achado: EnderecoDoCep) {
  cidade.value = achado.cidade;
  Object.assign(endereco, {
    logradouro: achado.logradouro,
    bairro: achado.bairro,
    numero: "",
    complemento: "",
  });
}

async function carregarLimites() {
  carregandoLimites.value = true;
  await marca.garantirLimites();
  carregandoLimites.value = false;
}

onMounted(async () => {
  void carregarLimites();
  try {
    await catalogo.garantir();
    // Vindo da vitrine com um serviço escolhido: já começa no passo 2 (no 3, se o serviço não aceita mídia).
    // Vindo do início com `?categoria=`: fica no passo 1 com a categoria aberta. Uuid oculto/inválido fica
    // no passo 1, sem erro.
    const escolhido = route.query.servico;
    const categoria = route.query.categoria;
    if (typeof escolhido === "string") {
      servicoUuid.value = escolhido;
      if (servicoEscolhido.value) escolherServico(escolhido);
      else servicoUuid.value = "";
    } else if (
      typeof categoria === "string" &&
      categorias.value.some((c) => c.uuid === categoria)
    ) {
      categoriaAbertaUuid.value = categoria;
    }
  } catch {
    // o erro já foi mostrado
  } finally {
    carregandoCategorias.value = false;
  }
});

onBeforeUnmount(() => midias.value.forEach(liberarMidia));

function escolherServico(uuid: string) {
  servicoUuid.value = uuid;
  categoriaAbertaUuid.value = servicoEscolhido.value?.categoriaUuid ?? "";
  passo.value = pulaDetalhes.value ? 3 : 2;
}

function quantidade(tipo: MidiaPendente["midia"]) {
  return midias.value.filter((m) => m.midia === tipo).length;
}

function adicionar(m: MidiaPendente) {
  midias.value.push(m);
}

function remover(m: MidiaPendente) {
  liberarMidia(m);
  midias.value = midias.value.filter((x) => x.id !== m.id);
}

function rotuloMidia(m: MidiaPendente) {
  if (m.midia === "foto") return "Foto";
  const duracao = m.duracao ? ` (${formatarSegundos(m.duracao)})` : "";
  return `${m.midia === "video" ? "Vídeo" : "Áudio"}${duracao}`;
}

/** Mídias que vão no pedido: nenhuma se o serviço não aceita (podem ter ficado de outro serviço escolhido antes). */
function midiasDoPedido() {
  return aceitaMidia.value ? midias.value : [];
}

// Mesmas regras do backend: o trajeto basta; sem mídia, só o texto conta.
function temConteudo() {
  if (pedeTrajeto.value || descricao.value.trim()) return true;
  return midiasDoPedido().some(
    (m) => m.midia === "foto" || m.midia === "audio",
  );
}

function avisarSemConteudo() {
  Notify.create({
    type: "warning",
    message: aceitaMidia.value
      ? MSG_SEM_CONTEUDO
      : "Descreva o que você precisa",
    position: "bottom",
  });
}

function irParaPasso3() {
  if (!temConteudo()) return avisarSemConteudo();
  passo.value = 3;
}

function voltar() {
  if (passo.value === 3) passo.value = passoAntesDoLocal.value;
  else if (passo.value > 1) passo.value -= 1;
  else void router.back();
}

function coordenadasDoForm(): Coordenadas | null {
  const latitude = lerCoordenada(local.latitude);
  const longitude = lerCoordenada(local.longitude);
  return latitudeValida(latitude) && longitudeValida(longitude)
    ? { latitude: latitude!, longitude: longitude! }
    : null;
}

// Os dois juntos ou nenhum; cada um dentro do limite.
function regraLatitude(v: string) {
  if (!v?.trim()) return !local.longitude.trim() || "Informe a latitude";
  return latitudeValida(lerCoordenada(v)) || "Latitude entre -90 e 90";
}

function regraLongitude(v: string) {
  if (!v?.trim()) return !local.latitude.trim() || "Informe a longitude";
  return longitudeValida(lerCoordenada(v)) || "Longitude entre -180 e 180";
}

function aplicarLocal(c: Coordenadas) {
  local.latitude = String(c.latitude);
  local.longitude = String(c.longitude);
}

function limparLocal() {
  local.latitude = "";
  local.longitude = "";
  enderecoPartida.value = null;
}

/** Sugestão para o formulário de endereço da partida (ou do serviço): o já digitado ou o do perfil. */
function sugestaoPartida(): Partial<EnderecoDigitado> {
  return (
    enderecoPartida.value ?? {
      ...endereco,
      ...(cidade.value ? { cidade: cidade.value } : {}),
    }
  );
}

function aplicarPartida(escolhido: LocalEscolhido | null | undefined) {
  if (!escolhido) return;
  aplicarLocal(escolhido.ponto);
  // Sem endereço, o ponto novo pode ser em outro lugar: o digitado antes deixa de valer.
  enderecoPartida.value = escolhido.endereco;
}

function aplicarChegada(escolhido: LocalEscolhido | null | undefined) {
  if (!escolhido) return;
  destino.value = escolhido.ponto;
  enderecoChegada.value = escolhido.endereco;
}

async function abrirMapa() {
  aplicarPartida(
    await mapa.value?.abrir(
      coordenadasDoForm(),
      pedeTrajeto.value ? "Local de partida" : "Local do serviço",
      { inicial: sugestaoPartida() },
    ),
  );
}

async function abrirMapaChegada() {
  // Sem chegada ainda, o mapa abre na localização atual da pessoa.
  aplicarChegada(
    await mapa.value?.abrir(destino.value, "Local de chegada", {
      inicial: enderecoChegada.value,
    }),
  );
}

/** Pede o endereço, acha o ponto dele e abre o mapa ali para a pessoa confirmar; null se ela desistiu. */
async function pedirEndereco(
  rotulo: string,
  inicial: Partial<EnderecoDigitado> | null,
) {
  const achado = await dialogoEndereco.value?.abrir(rotulo, inicial);
  if (!achado) return null;
  return mapa.value?.abrir(achado.ponto, rotulo, {
    endereco: achado.endereco,
  });
}

async function informarEnderecoPartida() {
  aplicarPartida(await pedirEndereco("Local de partida", sugestaoPartida()));
}

async function informarEnderecoChegada() {
  aplicarChegada(
    await pedirEndereco("Local de chegada", enderecoChegada.value),
  );
}

/** Endereço digitado que acompanha o ponto (a cidade vem do perímetro no backend). */
function textosDoLocal() {
  const e = enderecoPartida.value;
  if (!e) return {};
  return {
    ...(e.cep ? { cep: e.cep } : {}),
    logradouro: e.logradouro,
    ...(e.numero ? { numero: e.numero } : {}),
    ...(e.complemento ? { complemento: e.complemento } : {}),
    ...(e.bairro ? { bairro: e.bairro } : {}),
  };
}

/**
 * Confere o local (ou o trajeto) da etapa 3: avisa o que falta e devolve se dá para seguir, com o ponto marcado
 * (null quando o local veio pela aba Endereço).
 */
function conferirLocal(): { ok: boolean; local: Coordenadas | null } {
  const recusa = { ok: false, local: null };
  const noMapa = abaLocal.value === "mapa" || pedeTrajeto.value;
  const local = noMapa ? coordenadasDoForm() : null;
  if (noMapa && !local) {
    Notify.create({
      type: "warning",
      message: pedeTrajeto.value
        ? "Informe o local de partida."
        : "Use sua localização, marque no mapa ou informe o endereço.",
      position: "bottom",
    });
    return recusa;
  }
  if (pedeTrajeto.value && !destino.value) {
    Notify.create({
      type: "warning",
      message: "Informe o local de chegada.",
      position: "bottom",
    });
    return recusa;
  }
  if (!local && !cidade.value) return recusa;
  if (local && cidadeDoLocal.value === null) {
    Notify.create({
      type: "negative",
      message: pedeTrajeto.value
        ? "O local de partida fica fora da área atendida."
        : "O local marcado fica fora da área atendida.",
      position: "bottom",
    });
    return recusa;
  }
  return { ok: true, local };
}

function irParaQuando() {
  if (!conferirLocal().ok) return;
  // Sem a etapa de detalhes, o texto fica na etapa 3: confere aqui.
  if (!temConteudo()) return avisarSemConteudo();
  passo.value = 4;
}

async function enviar() {
  if (!servicoUuid.value) return;
  const { ok, local } = conferirLocal();
  if (!ok) {
    passo.value = 3;
    return;
  }
  // Confere antes de subir qualquer mídia, para não enviar arquivos de um pedido que o backend vai recusar.
  if (!temConteudo()) {
    // Sem a etapa de detalhes, o campo de texto está na etapa 3.
    passo.value = pulaDetalhes.value ? 3 : 2;
    return avisarSemConteudo();
  }
  enviando.value = true;
  try {
    // Os arquivos vão antes: o pedido leva só os uuids já confirmados. Quem já foi enviado não é reenviado numa nova tentativa.
    const paraEnviar = midiasDoPedido();
    for (const m of paraEnviar) {
      if (m.estado === "enviado") continue;
      m.estado = "enviando";
      m.erro = undefined;
      try {
        m.uuid = await enviarArquivo(m, "pedido", null);
        m.estado = "enviado";
      } catch (e: any) {
        m.estado = "erro";
        m.erro =
          e?.response?.data?.message ||
          e?.message ||
          "Não foi possível enviar.";
        throw e;
      }
    }
    const { uuid } = await pedidoHttp.criar({
      servicoUuid: servicoUuid.value,
      ...(descricao.value.trim() ? { descricao: descricao.value.trim() } : {}),
      ...(quando.value.trim() ? { quando: quando.value.trim() } : {}),
      // No mapa vai só o ponto (a cidade vem do perímetro no backend): o endereço preenchido pelo perfil pode ser de
      // outro lugar. Vai junto o endereço digitado para esse ponto, se houver.
      endereco: local
        ? { ...local, ...textosDoLocal() }
        : {
            cidadeIbge: cidade.value!.ibge,
            bairro: endereco.bairro.trim(),
            ...(endereco.cep ? { cep: endereco.cep } : {}),
            ...(endereco.logradouro.trim()
              ? { logradouro: endereco.logradouro.trim() }
              : {}),
            ...(endereco.numero.trim()
              ? { numero: endereco.numero.trim() }
              : {}),
            ...(endereco.complemento.trim()
              ? { complemento: endereco.complemento.trim() }
              : {}),
          },
      ...(pedeTrajeto.value && destino.value ? { destino: destino.value } : {}),
      arquivosUuids: paraEnviar.map((m) => m.uuid as string),
    });
    Notify.create({
      type: "positive",
      message: "Pedido enviado! Os prestadores já foram avisados.",
      position: "bottom",
    });
    await router.replace({ name: "pedido", params: { uuid } });
  } catch (e: any) {
    // Falha de API já mostrou a mensagem; falha de rede no envio do arquivo vem como Error simples.
    if (!e?.isAxiosError)
      Notify.create({
        type: "negative",
        message: e?.message || "Não foi possível enviar o pedido.",
        position: "bottom",
      });
  } finally {
    enviando.value = false;
  }
}
</script>

<style scoped>
/* O stepper vertical do Quasar recua o conteúdo (60px + 24px); aqui ele usa a largura toda da página. */
.passos {
  padding: 0;
}
.passos :deep(.q-stepper__tab) {
  padding: 8px 0;
}
.passos :deep(.q-stepper__step-inner) {
  padding: 8px 0 16px;
}
/* Sem o recuo, a linha que liga os passos passaria por cima do conteúdo. */
.passos :deep(.q-stepper__dot)::before,
.passos :deep(.q-stepper__dot)::after {
  display: none;
}
.categoria {
  border-radius: 12px;
  transition: border-color 0.15s;
}
.categoria:hover,
.categoria:focus-visible {
  border-color: var(--q-primary);
}
.categoria--escolhida {
  border-color: var(--q-primary);
  background: color-mix(in srgb, var(--q-primary) 6%, white);
}
.miniatura {
  overflow: hidden;
  border-radius: 10px;
  background: color-mix(in srgb, var(--q-primary) 10%, white);
}
.miniatura img {
  object-fit: cover;
}
.grupo {
  border-radius: 12px;
  overflow: hidden;
}
.grupo-titulo {
  padding: 10px 16px;
  background: color-mix(in srgb, var(--q-primary) 6%, white);
  border-left: 4px solid var(--q-primary);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.servico {
  margin: 0;
  font-size: 15px;
  padding: 16px 12px;
  border-radius: 20px;
}
/* Cartões do trajeto: a borda da esquerda mostra se o ponto já foi marcado. */
.ponto {
  border-left-width: 5px;
  transition: border-color 0.2s;
}
.ponto--pendente {
  border-left-color: var(--q-warning);
}
.ponto--buscando {
  border-left-color: #bdbdbd;
}
.ponto--fora {
  border-left-color: var(--q-negative);
}
.ponto--ok {
  border-left-color: var(--q-positive);
}
/* Liga A e B: linha tracejada alinhada ao centro dos avatares (16px de padding + metade de 40px). */
.conector {
  margin: -8px 0;
  min-height: 40px;
}
.conector-linha {
  align-self: stretch;
  margin-left: 35px;
  border-left: 3px dashed #bdbdbd;
}
</style>
