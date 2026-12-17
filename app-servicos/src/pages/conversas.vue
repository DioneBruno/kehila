<template>
  <q-page class="pagina">
    <div class="text-h6 q-mb-md">Conversas</div>

    <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>
    <div v-else-if="!conversas.length" class="text-center text-grey-7 q-pa-lg">
      Nenhuma conversa ainda. Quando um prestador se interessar pelo seu pedido, ela aparece aqui.
    </div>

    <q-list v-else separator bordered class="bg-white rounded-borders">
      <q-item v-for="c in conversas" :key="c.uuid" clickable :to="{ name: 'conversa', params: { uuid: c.uuid } }">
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
          <q-chip v-else-if="c.status === 'somente_leitura'" dense label="Encerrada" />
        </q-item-section>
      </q-item>
    </q-list>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { conversaHttp } from "src/@modules/servicos/conversa.http";
import type { ConversaResumo } from "src/@modules/servicos/conversa.http";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { formatarDataHora } from "src/@modules/servicos/formatar";

const conversas = ref<ConversaResumo[]>([]);
const carregando = ref(true);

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
