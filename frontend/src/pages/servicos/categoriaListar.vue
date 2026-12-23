<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Categorias</p>
        <p class="text-caption text-grey-6 q-ma-none">Categorias, grupos e serviços oferecidos no app</p>
      </div>
      <div class="col-auto row q-gutter-sm">
        <q-btn
          v-if="ehAdmin"
          outline
          color="primary"
          icon="playlist_add"
          label="Cadastrar Serviços Base"
          @click="cadastrarCatalogoBase"
        >
          <q-tooltip>Cadastra as categorias, grupos e serviços do catálogo base que ainda não existem</q-tooltip>
        </q-btn>
        <q-btn
          unelevated
          color="primary"
          icon="add"
          label="Nova categoria"
          @click="abrirDialogo(null)"
        />
      </div>
    </div>

    <q-card flat bordered>
      <q-inner-loading :showing="carregando" label="Carregando..." />
      <div v-if="!carregando && !itens.length" class="q-pa-lg text-center text-grey-6">
        Nenhuma categoria cadastrada
      </div>
      <q-list separator>
        <q-expansion-item
          v-for="c in itens"
          :key="c.uuid"
          :model-value="!!abertas[c.uuid]"
          @update:model-value="(v) => (abertas[c.uuid] = v)"
          expand-separator
          header-class="q-py-sm"
        >
          <template v-slot:header>
            <q-item-section avatar>
              <q-img
                v-if="c.imagemUrl"
                :src="c.imagemUrl"
                class="rounded-borders"
                style="width: 40px; height: 40px"
                fit="cover"
              />
              <q-icon v-else :name="c.icone || 'category'" size="sm" color="grey-7" />
            </q-item-section>
            <q-item-section>
              <q-item-label :class="{ 'text-grey-6': !c.ativa }" class="text-weight-medium">
                {{ c.nome }}
                <q-badge v-if="!c.ativa" color="grey-6" label="Inativa" class="q-ml-xs" />
                <q-badge v-if="c.ativa && !c.mostrarNoInicio" color="grey-5" label="Fora do início" class="q-ml-xs" />
              </q-item-label>
              <q-item-label caption>
                Ordem {{ c.ordem }} · {{ contarGrupos(c) }} · {{ contarServicos(c) }}
              </q-item-label>
            </q-item-section>
            <q-item-section side>
              <div class="row no-wrap items-center">
                <q-btn
                  flat
                  dense
                  no-caps
                  color="primary"
                  icon="add"
                  label="Novo grupo"
                  class="gt-xs"
                  @click.stop="abrirItem('grupo', c.uuid, null)"
                />
                <q-btn
                  flat
                  dense
                  round
                  color="primary"
                  icon="add"
                  class="lt-sm"
                  @click.stop="abrirItem('grupo', c.uuid, null)"
                >
                  <q-tooltip>Novo grupo</q-tooltip>
                </q-btn>
                <q-btn flat dense round icon="edit" @click.stop="abrirDialogo(c)">
                  <q-tooltip>Editar categoria</q-tooltip>
                </q-btn>
                <q-btn
                  v-if="ehAdmin"
                  flat
                  dense
                  round
                  color="negative"
                  icon="delete"
                  @click.stop="excluir(c.uuid)"
                >
                  <q-tooltip>Excluir categoria</q-tooltip>
                </q-btn>
              </div>
            </q-item-section>
          </template>

          <div class="q-pl-lg q-pr-sm q-pb-sm">
            <div v-if="!c.grupos.length" class="q-pa-sm text-grey-6">
              Nenhum grupo. Sem grupos e serviços ativos, a categoria não aparece no app.
            </div>
            <div v-for="g in c.grupos" :key="g.uuid" class="q-mt-sm">
              <q-item dense class="rounded-borders bg-grey-2">
                <q-item-section avatar style="min-width: 32px">
                  <q-img
                    v-if="g.imagemUrl"
                    :src="g.imagemUrl"
                    class="rounded-borders"
                    style="width: 28px; height: 28px"
                    fit="cover"
                  />
                  <q-icon v-else :name="g.icone || c.icone || 'folder'" size="xs" :color="g.ativo ? 'grey-7' : 'grey-5'" />
                </q-item-section>
                <q-item-section>
                  <q-item-label :class="{ 'text-grey-6': !g.ativo }" class="text-weight-medium">
                    {{ g.nome }}
                    <q-badge v-if="!g.ativo" color="grey-6" label="Inativo" class="q-ml-xs" />
                    <q-badge v-if="g.mostrarNoInicio" color="primary" label="No início" class="q-ml-xs">
                      <q-tooltip>Aparece como lista no início do app, com os serviços marcados</q-tooltip>
                    </q-badge>
                  </q-item-label>
                  <q-item-label caption>Ordem {{ g.ordem }}</q-item-label>
                </q-item-section>
                <q-item-section side>
                  <div class="row no-wrap items-center">
                    <q-btn
                      flat
                      dense
                      no-caps
                      color="primary"
                      icon="add"
                      label="Novo serviço"
                      class="gt-xs"
                      @click="abrirItem('servico', g.uuid, null)"
                    />
                    <q-btn
                      flat
                      dense
                      round
                      color="primary"
                      icon="add"
                      class="lt-sm"
                      @click="abrirItem('servico', g.uuid, null)"
                    >
                      <q-tooltip>Novo serviço</q-tooltip>
                    </q-btn>
                    <q-btn flat dense round icon="edit" @click="abrirItem('grupo', c.uuid, g)">
                      <q-tooltip>Editar grupo</q-tooltip>
                    </q-btn>
                    <q-btn
                      v-if="ehAdmin"
                      flat
                      dense
                      round
                      color="negative"
                      icon="delete"
                      @click="excluirGrupo(g.uuid)"
                    >
                      <q-tooltip>Excluir grupo</q-tooltip>
                    </q-btn>
                  </div>
                </q-item-section>
              </q-item>
              <q-list dense class="q-pl-lg">
                <q-item v-if="!g.servicos.length">
                  <q-item-section class="text-grey-6">Nenhum serviço</q-item-section>
                </q-item>
                <q-item v-for="s in g.servicos" :key="s.uuid">
                  <q-item-section avatar style="min-width: 28px">
                    <q-img
                      v-if="s.imagemUrl"
                      :src="s.imagemUrl"
                      class="rounded-borders"
                      style="width: 24px; height: 24px"
                      fit="cover"
                    />
                    <q-icon
                      v-else
                      :name="s.icone || g.icone || c.icone || 'build'"
                      size="xs"
                      :color="s.icone ? (s.ativo ? 'grey-7' : 'grey-5') : 'grey-4'"
                    >
                      <q-tooltip v-if="!s.icone">Sem ícone próprio: usa o do grupo ou da categoria</q-tooltip>
                    </q-icon>
                  </q-item-section>
                  <q-item-section>
                    <q-item-label :class="{ 'text-grey-6': !s.ativo }">
                      {{ s.nome }}
                      <q-badge v-if="!s.ativo" color="grey-6" label="Inativo" class="q-ml-xs" />
                      <q-badge v-if="g.mostrarNoInicio && !s.mostrarNoInicio" color="grey-5" label="Fora do início" class="q-ml-xs">
                        <q-tooltip>Não aparece na lista do grupo no início do app</q-tooltip>
                      </q-badge>
                      <q-badge v-if="s.pedeTrajeto" color="indigo-5" label="Trajeto" class="q-ml-xs">
                        <q-tooltip>Pede partida, chegada e calcula os km</q-tooltip>
                      </q-badge>
                      <q-badge v-if="!s.aceitaMidia" color="orange-7" label="Sem mídia" class="q-ml-xs">
                        <q-tooltip>O pedido não aceita áudio, fotos ou vídeos</q-tooltip>
                      </q-badge>
                    </q-item-label>
                  </q-item-section>
                  <q-item-section side>
                    <div class="row no-wrap items-center">
                      <span class="text-caption text-grey-6 q-mr-sm">Ordem {{ s.ordem }}</span>
                      <q-btn flat dense round size="sm" icon="edit" @click="abrirItem('servico', g.uuid, s)">
                        <q-tooltip>Editar serviço</q-tooltip>
                      </q-btn>
                      <q-btn
                        v-if="ehAdmin"
                        flat
                        dense
                        round
                        size="sm"
                        color="negative"
                        icon="delete"
                        @click="excluirServico(s.uuid)"
                      >
                        <q-tooltip>Excluir serviço</q-tooltip>
                      </q-btn>
                    </div>
                  </q-item-section>
                </q-item>
              </q-list>
            </div>
          </div>
        </q-expansion-item>
      </q-list>
    </q-card>

    <q-dialog v-model="dialogo" persistent>
      <q-card style="width: 440px; max-width: 95vw">
        <q-form greedy @submit.prevent="salvar">
          <q-card-section>
            <p class="text-h6 q-ma-none">{{ editando ? "Editar categoria" : "Nova categoria" }}</p>
          </q-card-section>
          <q-card-section class="q-gutter-md">
            <q-input
              v-model="form.nome"
              label="Nome *"
              filled
              :rules="[(v) => !!v?.trim() || 'O nome é obrigatório']"
              lazy-rules
              no-error-icon
            />
            <q-input
              v-model="form.icone"
              label="Ícone"
              filled
              hint="Nome do ícone Material (fonts.google.com/icons), ex.: plumbing"
            >
              <template v-if="form.icone" v-slot:append><q-icon :name="form.icone" /></template>
            </q-input>
            <div>
              <div class="text-caption text-grey-7 q-mb-xs">Imagem (JPG, PNG ou WebP)</div>
              <div class="row items-center q-gutter-md">
                <q-img
                  v-if="previa"
                  :src="previa"
                  class="rounded-borders"
                  style="width: 72px; height: 72px"
                  fit="cover"
                />
                <div v-else class="text-grey-6">Sem imagem</div>
                <q-file
                  v-model="arquivo"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  filled
                  dense
                  label="Escolher imagem"
                  style="min-width: 180px"
                  @update:model-value="escolherImagem"
                  @rejected="imagemRejeitada"
                >
                  <template v-slot:prepend><q-icon name="attach_file" /></template>
                </q-file>
                <q-btn
                  v-if="previa"
                  flat
                  dense
                  no-caps
                  color="negative"
                  icon="delete"
                  label="Remover"
                  @click="removerImagem"
                />
              </div>
              <div class="text-caption text-grey-6 q-mt-xs">
                Com imagem, o app mostra a imagem; sem imagem, mostra o ícone.
              </div>
            </div>
            <q-input v-model.number="form.ordem" label="Ordem" type="number" filled />
            <q-toggle v-model="form.ativa" label="Ativa" />
            <q-toggle v-model="form.mostrarNoInicio" label="Mostrar no início do app" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" color="grey-7" @click="dialogo = false" />
            <q-btn unelevated no-caps type="submit" label="Salvar" color="primary" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="item.aberto" persistent>
      <q-card style="width: 400px; max-width: 95vw">
        <q-form greedy @submit.prevent="salvarItem">
          <q-card-section>
            <p class="text-h6 q-ma-none">{{ tituloItem }}</p>
          </q-card-section>
          <q-card-section class="q-gutter-md">
            <q-input
              v-model="item.nome"
              label="Nome *"
              filled
              maxlength="80"
              counter
              :rules="[(v) => (!!v?.trim() && v.trim().length <= 80) || mensagemNome]"
              lazy-rules
              no-error-icon
            />
            <q-input
              v-model="item.icone"
              label="Ícone"
              filled
              maxlength="60"
              :hint="dicaIconeItem"
            >
              <template v-slot:append>
                <q-icon :name="item.icone.trim() || iconeHerdado" :color="item.icone.trim() ? undefined : 'grey-5'" />
              </template>
            </q-input>
            <div>
              <div class="text-caption text-grey-7 q-mb-xs">Imagem (JPG, PNG ou WebP)</div>
              <div class="row items-center q-gutter-md">
                <q-img
                  v-if="item.previa"
                  :src="item.previa"
                  class="rounded-borders"
                  style="width: 72px; height: 72px"
                  fit="cover"
                />
                <div v-else class="text-grey-6">Sem imagem</div>
                <q-file
                  v-model="itemArquivo"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  filled
                  dense
                  label="Escolher imagem"
                  style="min-width: 180px"
                  @update:model-value="escolherImagemItem"
                  @rejected="imagemRejeitada"
                >
                  <template v-slot:prepend><q-icon name="attach_file" /></template>
                </q-file>
                <q-btn
                  v-if="item.previa"
                  flat
                  dense
                  no-caps
                  color="negative"
                  icon="delete"
                  label="Remover"
                  @click="removerImagemItem"
                />
              </div>
              <div class="text-caption text-grey-6 q-mt-xs">Com imagem, o app mostra a imagem; sem imagem, mostra o ícone.</div>
            </div>
            <q-input v-model.number="item.ordem" label="Ordem" type="number" filled />
            <q-toggle v-model="item.ativo" label="Ativo" />
            <div>
              <q-toggle v-model="item.mostrarNoInicio" label="Mostrar no início do app" />
              <div class="text-caption text-grey-7 q-pl-xl">{{ dicaInicioItem }}</div>
            </div>
            <template v-if="item.tipo === 'servico'">
              <q-separator />
              <div class="text-subtitle2">No pedido do cliente</div>
              <div>
                <q-toggle v-model="item.pedeTrajeto" label="Pede trajeto (partida e chegada)" />
                <div class="text-caption text-grey-7 q-pl-xl">
                  O cliente marca no mapa os locais de partida e de chegada e o pedido mostra a distância em km (linha reta).
                  Use em transportes de passageiro, mudança ou mercadoria.
                </div>
              </div>
              <div>
                <q-toggle v-model="item.aceitaMidia" label="Aceita áudio, fotos e vídeos" />
                <div class="text-caption text-grey-7 q-pl-xl">Desligado, o cliente só descreve por texto.</div>
              </div>
            </template>
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" color="grey-7" @click="item.aberto = false" />
            <q-btn unelevated no-caps type="submit" label="Salvar" color="primary" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, reactive, ref, toRefs } from "vue";
import { useQuasar } from "quasar";
import TokenDecode from "src/@modules/auth/tokenDecode";
import type { Categoria, CategoriaNo, GrupoNo, ServicoNo } from "src/@modules/servicos/categoria.http";
import { ServicosService } from "./servicos.service";

type TipoItem = "grupo" | "servico";
/** Diálogo de grupo/serviço: `pai` é a categoria (grupo) ou o grupo (serviço). */
type ItemForm = {
  aberto: boolean;
  tipo: TipoItem;
  pai: string;
  editando: string | null;
  nome: string;
  /** Nome do Material Icons; vazio usa o do pai. */
  icone: string;
  ordem: number;
  ativo: boolean;
  /** Grupo: vira uma lista no início do app. Serviço: aparece na lista do seu grupo. */
  mostrarNoInicio: boolean;
  /** Imagem salva no item (uuid do arquivo) e o que a prévia mostra (salva, escolhida ou nenhuma). */
  imagemArquivoUuid: string | null;
  previa: string | null;
  imagemRemovida: boolean;
  /** Só para serviço. */
  pedeTrajeto: boolean;
  aceitaMidia: boolean;
};

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

export default defineComponent({
  name: "CategoriaListar",
  setup() {
    const $service = new ServicosService();
    const $q = useQuasar();
    // Imagem escolhida e ainda não enviada: só sobe ao salvar.
    const arquivo = ref<File | null>(null);
    // Prévia local (blob:) da imagem escolhida; liberada ao trocar, limpar ou reabrir o diálogo.
    let previaLocal: string | null = null;
    // Imagem já enviada para o arquivo escolhido: se o salvar falhar, o próximo clique reaproveita em vez de subir de novo.
    let enviada: { arquivo: File; uuid: string } | null = null;
    function liberarPreviaLocal() {
      if (previaLocal) URL.revokeObjectURL(previaLocal);
      previaLocal = null;
    }
    // O DELETE do backend é só para admin.
    const ehAdmin = TokenDecode.execute()?.user?.position === "admin";

    const data = reactive({
      carregando: false,
      itens: [] as CategoriaNo[],
      dialogo: false,
      editando: null as string | null,
      form: { nome: "", icone: "", ordem: 0, ativa: true, mostrarNoInicio: true },
      imagemArquivoUuid: null as string | null,
      previa: null as string | null,
      imagemRemovida: false,
    });

    // Categorias expandidas na árvore (mantidas ao recarregar).
    const abertas = reactive<Record<string, boolean>>({});
    const item = reactive<ItemForm>({
      aberto: false,
      tipo: "grupo",
      pai: "",
      editando: null,
      nome: "",
      icone: "",
      ordem: 0,
      ativo: true,
      mostrarNoInicio: false,
      imagemArquivoUuid: null,
      previa: null,
      imagemRemovida: false,
      pedeTrajeto: false,
      aceitaMidia: true,
    });
    // Mesmo controle da imagem da categoria, para o diálogo de grupo/serviço.
    const itemArquivo = ref<File | null>(null);
    let itemPreviaLocal: string | null = null;
    let itemEnviada: { arquivo: File; uuid: string } | null = null;
    let itemImagemSalva: string | null = null;
    function liberarPreviaItem() {
      if (itemPreviaLocal) URL.revokeObjectURL(itemPreviaLocal);
      itemPreviaLocal = null;
    }

    async function carregar() {
      data.carregando = true;
      data.itens = (await $service.listarCategorias()) ?? [];
      data.carregando = false;
    }

    function abrirDialogo(categoria: Categoria | null) {
      data.editando = categoria?.uuid ?? null;
      data.form = {
        nome: categoria?.nome ?? "",
        icone: categoria?.icone ?? "",
        ordem: categoria?.ordem ?? data.itens.length,
        ativa: categoria?.ativa ?? true,
        mostrarNoInicio: categoria?.mostrarNoInicio ?? true,
      };
      liberarPreviaLocal();
      enviada = null;
      arquivo.value = null;
      data.imagemArquivoUuid = categoria?.imagemArquivoUuid ?? null;
      data.previa = categoria?.imagemUrl ?? null;
      data.imagemRemovida = false;
      data.dialogo = true;
    }

    /** Prévia da imagem salva na categoria (a que está no servidor), ou nenhuma se foi removida. */
    function previaSalva() {
      const atual = data.itens.find((c) => c.uuid === data.editando);
      return data.imagemRemovida ? null : (atual?.imagemUrl ?? null);
    }

    function escolherImagem(f: File | null) {
      liberarPreviaLocal();
      if (!f) {
        // Limpou a escolha: volta a mostrar a imagem salva.
        data.previa = previaSalva();
        return;
      }
      previaLocal = URL.createObjectURL(f);
      data.previa = previaLocal;
      data.imagemRemovida = false;
    }

    function removerImagem() {
      liberarPreviaLocal();
      arquivo.value = null;
      data.previa = null;
      data.imagemRemovida = true;
    }

    function imagemRejeitada() {
      $q.notify({ type: "negative", message: "Envie a imagem em JPG, PNG ou WebP" });
    }

    async function salvar() {
      // Ausente mantém a imagem atual; null remove; uuid novo troca.
      let imagem: { imagemArquivoUuid?: string | null } = {};
      if (arquivo.value) {
        const escolhido = arquivo.value;
        const novo = enviada?.arquivo === escolhido ? enviada.uuid : await $service.enviarImagemCategoria(escolhido);
        if (!novo) return;
        enviada = { arquivo: escolhido, uuid: novo };
        imagem = { imagemArquivoUuid: novo };
      } else if (data.imagemRemovida && data.imagemArquivoUuid) {
        imagem = { imagemArquivoUuid: null };
      }
      const ok = await $service.salvarCategoria(data.editando, {
        nome: data.form.nome.trim(),
        icone: data.form.icone?.trim() || null,
        ordem: Number(data.form.ordem) || 0,
        ativa: data.form.ativa,
        mostrarNoInicio: data.form.mostrarNoInicio,
        ...imagem,
      });
      if (ok) {
        enviada = null;
        liberarPreviaLocal();
        data.dialogo = false;
        await carregar();
      }
    }

    async function excluir(uuid: string) {
      if (await $service.excluirCategoria(uuid)) await carregar();
    }

    function irmaos(tipo: TipoItem, pai: string) {
      if (tipo === "grupo") return data.itens.find((c) => c.uuid === pai)?.grupos.length ?? 0;
      for (const c of data.itens) {
        const g = c.grupos.find((x) => x.uuid === pai);
        if (g) return g.servicos.length;
      }
      return 0;
    }

    function abrirItem(tipo: TipoItem, pai: string, atual: GrupoNo | ServicoNo | null) {
      Object.assign(item, {
        aberto: true,
        tipo,
        pai,
        editando: atual?.uuid ?? null,
        nome: atual?.nome ?? "",
        icone: atual?.icone ?? "",
        ordem: atual?.ordem ?? irmaos(tipo, pai),
        ativo: atual?.ativo ?? true,
        // Grupo novo fica fora do início; serviço novo entra na lista do grupo (os padrões do backend).
        mostrarNoInicio: atual?.mostrarNoInicio ?? tipo === "servico",
        imagemArquivoUuid: atual?.imagemArquivoUuid ?? null,
        previa: atual?.imagemUrl ?? null,
        imagemRemovida: false,
        pedeTrajeto: atual && "pedeTrajeto" in atual ? atual.pedeTrajeto : false,
        aceitaMidia: atual && "aceitaMidia" in atual ? atual.aceitaMidia : true,
      } satisfies ItemForm);
      liberarPreviaItem();
      itemArquivo.value = null;
      itemEnviada = null;
      itemImagemSalva = atual?.imagemUrl ?? null;
    }

    function escolherImagemItem(f: File | null) {
      liberarPreviaItem();
      if (!f) {
        item.previa = item.imagemRemovida ? null : itemImagemSalva;
        return;
      }
      itemPreviaLocal = URL.createObjectURL(f);
      item.previa = itemPreviaLocal;
      item.imagemRemovida = false;
    }

    function removerImagemItem() {
      liberarPreviaItem();
      itemArquivo.value = null;
      item.previa = null;
      item.imagemRemovida = true;
    }

    const dicaInicioItem = computed(() =>
      item.tipo === "grupo"
        ? "O grupo vira uma lista com rolagem lateral no início do app, com os serviços marcados."
        : "Aparece na lista do grupo no início do app (quando o grupo está no início).",
    );

    const tituloItem = computed(() => {
      const { tipo, editando } = item;
      if (tipo === "grupo") return editando ? "Editar grupo" : "Novo grupo";
      return editando ? "Editar serviço" : "Novo serviço";
    });

    /** Ícone que o item usa sem um próprio: o do grupo (serviço) ou o da categoria. */
    const iconeHerdado = computed(() => {
      if (item.tipo === "grupo") return data.itens.find((c) => c.uuid === item.pai)?.icone || "folder";
      for (const c of data.itens) {
        const g = c.grupos.find((x) => x.uuid === item.pai);
        if (g) return g.icone || c.icone || "build";
      }
      return "build";
    });

    const dicaIconeItem = computed(() =>
      `Nome do ícone Material, ex.: plumbing. Vazio: usa o ${item.tipo === "grupo" ? "da categoria" : "do grupo"}.`,
    );

    const mensagemNome = computed(() =>
      item.tipo === "grupo"
        ? "Nome do grupo deve ter entre 1 e 80 caracteres"
        : "Nome do serviço deve ter entre 1 e 80 caracteres",
    );

    async function salvarItem() {
      const { tipo, pai, editando } = item;
      // Ausente mantém a imagem atual; null remove; uuid novo troca.
      let imagem: { imagemArquivoUuid?: string | null } = {};
      if (itemArquivo.value) {
        const escolhido = itemArquivo.value;
        const novo = itemEnviada?.arquivo === escolhido ? itemEnviada.uuid : await $service.enviarImagemItem(tipo, escolhido);
        if (!novo) return;
        itemEnviada = { arquivo: escolhido, uuid: novo };
        imagem = { imagemArquivoUuid: novo };
      } else if (item.imagemRemovida && item.imagemArquivoUuid) {
        imagem = { imagemArquivoUuid: null };
      }
      const input = {
        nome: item.nome.trim(),
        icone: item.icone.trim() || null,
        ordem: Number(item.ordem) || 0,
        ativo: item.ativo,
        mostrarNoInicio: item.mostrarNoInicio,
        ...imagem,
      };
      const ok =
        tipo === "grupo"
          ? await $service.salvarGrupo(editando, pai, input)
          : await $service.salvarServico(editando, pai, { ...input, pedeTrajeto: item.pedeTrajeto, aceitaMidia: item.aceitaMidia });
      if (!ok) return;
      itemEnviada = null;
      liberarPreviaItem();
      item.aberto = false;
      // Mostra o que acabou de ser incluído: abre a categoria do grupo/serviço.
      const categoria =
        tipo === "grupo" ? pai : data.itens.find((c) => c.grupos.some((g) => g.uuid === pai))?.uuid;
      if (categoria) abertas[categoria] = true;
      await carregar();
    }

    async function excluirGrupo(uuid: string) {
      if (await $service.excluirGrupo(uuid)) await carregar();
    }

    async function excluirServico(uuid: string) {
      if (await $service.excluirServico(uuid)) await carregar();
    }

    async function cadastrarCatalogoBase() {
      if (await $service.cadastrarCatalogoBase()) await carregar();
    }

    function contarGrupos(c: CategoriaNo) {
      return plural(c.grupos.length, "grupo", "grupos");
    }

    function contarServicos(c: CategoriaNo) {
      const total = c.grupos.reduce((n, g) => n + g.servicos.length, 0);
      return plural(total, "serviço", "serviços");
    }

    onMounted(() => void carregar());

    return {
      ...toRefs(data),
      abertas,
      item,
      arquivo,
      ehAdmin,
      tituloItem,
      mensagemNome,
      iconeHerdado,
      dicaIconeItem,
      abrirDialogo,
      escolherImagem,
      removerImagem,
      imagemRejeitada,
      salvar,
      excluir,
      abrirItem,
      itemArquivo,
      escolherImagemItem,
      removerImagemItem,
      dicaInicioItem,
      salvarItem,
      excluirGrupo,
      excluirServico,
      cadastrarCatalogoBase,
      contarGrupos,
      contarServicos,
    };
  },
});
</script>
