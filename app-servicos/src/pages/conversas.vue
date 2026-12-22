<template>
  <q-page class="pagina">
    <div class="text-h6 q-mb-md">Conversas</div>

    <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>
    <div v-else-if="!conversas.length" class="text-center text-grey-7 q-pa-lg">
      Nenhuma conversa ainda. Quando um prestador se interessar pelo seu pedido, ela aparece aqui.
    </div>

    <template v-else>
      <q-tabs v-model="aba" no-caps align="justify" active-color="primary" indicator-color="primary" class="q-mb-md text-grey-8">
        <q-tab v-for="a in abas" :key="a.nome" :name="a.nome">
          <div class="row items-center no-wrap">
            {{ a.rotulo }} ({{ a.lista.length }})
            <q-badge v-if="a.naoLidas" color="negative" rounded class="q-ml-sm" :label="a.naoLidas" />
          </div>
        </q-tab>
      </q-tabs>

      <div v-if="!visiveis.length" class="text-center text-grey-7 q-pa-lg">
        {{ aba === "andamento" ? "Nenhuma conversa em andamento." : "Nenhuma conversa arquivada." }}
      </div>

      <q-list v-else separator bordered class="bg-white rounded-borders">
        <q-item v-for="c in visiveis" :key="c.uuid" clickable :to="{ name: 'conversa', params: { uuid: c.uuid } }">
          <q-item-section avatar>
            <q-avatar color="grey-3" text-color="grey-8">
              <img v-if="c.outro.fotoUrl" :src="c.outro.fotoUrl" alt="" />
              <q-icon v-else name="person" />
            </q-avatar>
          </q-item-section>
          <q-item-section>
            <q-item-label :class="{ 'text-weight-bold': c.naoLidas }">{{ c.outro.nome }}</q-item-label>
            <q-item-label caption lines="1">{{ c.pedido.titulo }}</q-item-label>
            <q-item-label caption lines="1" :class="{ 'text-weight-bold text-dark': c.naoLidas }">{{ previa(c) }}</q-item-label>
          </q-item-section>
          <q-item-section side top>
            <q-item-label caption>{{ c.ultimaMensagem ? formatarDataHora(c.ultimaMensagem.criadoEm) : "" }}</q-item-label>
            <q-badge v-if="c.naoLidas" color="negative" rounded :label="c.naoLidas" />
            <q-chip v-if="arquivada(c)" dense :label="motivo(c)" />
          </q-item-section>
        </q-item>
      </q-list>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { conversaHttp } from "src/@modules/servicos/conversa.http";
import type { ConversaResumo } from "src/@modules/servicos/conversa.http";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { formatarDataHora } from "src/@modules/servicos/formatar";
import { statusPedido } from "src/@modules/servicos/status";

const conversas = ref<ConversaResumo[]>([]);
const carregando = ref(true);
const aba = ref<"andamento" | "arquivadas">("andamento");

/** Em andamento: ainda dá para escrever e o pedido está aberto ou contratado. O resto é histórico. */
function arquivada(c: ConversaResumo): boolean {
  return c.status === "somente_leitura" || !["aberto", "contratado"].includes(c.pedido.status);
}

/** Somente leitura sem cancelamento nem expiração: o cliente contratou outro prestador, e o status do pedido não diz respeito a esta conversa. */
function motivo(c: ConversaResumo): string {
  const contratouOutro = c.status === "somente_leitura" && !["cancelado", "expirado"].includes(c.pedido.status);
  return contratouOutro ? "Encerrada" : statusPedido(c.pedido.status).texto;
}

const abas = computed(() => {
  const montar = (nome: "andamento" | "arquivadas", rotulo: string, lista: ConversaResumo[]) => ({
    nome,
    rotulo,
    lista,
    naoLidas: lista.reduce((total, c) => total + c.naoLidas, 0),
  });
  return [
    montar("andamento", "Em andamento", conversas.value.filter((c) => !arquivada(c))),
    montar("arquivadas", "Arquivadas", conversas.value.filter(arquivada)),
  ];
});
const visiveis = computed(() => abas.value.find((a) => a.nome === aba.value)?.lista ?? []);

async function carregar() {
  try {
    conversas.value = await conversaHttp.listar(!carregando.value);
  } catch {
    // o erro já foi mostrado
  } finally {
    carregando.value = false;
  }
}

function previa(c: ConversaResumo): string {
  const m = c.ultimaMensagem;
  if (!m) return "Sem mensagens";
  const texto = m.texto || (m.temArquivo ? "Anexo" : "");
  return m.minha ? `Você: ${texto}` : texto;
}

onMounted(carregar);
aoVivo(["mensagem:nova", "conversa:atualizada", "pedido:atualizado"], () => void carregar());
</script>
