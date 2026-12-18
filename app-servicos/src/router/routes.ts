import type { RouteRecordRaw } from "vue-router";

const routes: RouteRecordRaw[] = [
  // O AppLayout vem antes: o "/" (início) precisa casar com ele, não com o PublicoLayout sem filho na raiz.
  {
    path: "/",
    component: () => import("layouts/AppLayout.vue"),
    children: [
      { path: "", name: "inicio", component: () => import("pages/inicio.vue") },
      { path: "pedidos", name: "pedidos", component: () => import("pages/cliente/meusPedidos.vue") },
      { path: "pedidos/novo", name: "pedido-novo", meta: { semAbas: true }, component: () => import("pages/cliente/novoPedido.vue") },
      { path: "pedidos/:uuid", name: "pedido", component: () => import("pages/cliente/pedido.vue"), props: true },
      { path: "pedidos/:uuid/avaliar", name: "pedido-avaliar", meta: { semAbas: true }, component: () => import("pages/cliente/avaliar.vue"), props: true },
      {
        path: "pedidos/:uuid/nao-realizado",
        name: "pedido-nao-realizado",
        meta: { semAbas: true },
        component: () => import("pages/cliente/naoRealizado.vue"),
        props: true,
      },
      { path: "conversas", name: "conversas", component: () => import("pages/conversas.vue") },
      { path: "conversas/:uuid", name: "conversa", meta: { semAbas: true }, component: () => import("pages/conversa.vue"), props: true },
      { path: "trabalhos", name: "trabalhos", component: () => import("pages/prestador/trabalhos.vue") },
      { path: "prestador/perfil", name: "queroTrabalhar", meta: { semAbas: true }, component: () => import("pages/prestador/queroTrabalhar.vue") },
      { path: "prestador/pedidos/:uuid", name: "prestador-pedido", meta: { semAbas: true }, component: () => import("pages/prestador/pedidoDisponivel.vue"), props: true },
      { path: "prestador/avaliacoes", name: "minhas-avaliacoes", meta: { semAbas: true }, component: () => import("pages/prestador/minhasAvaliacoes.vue") },
      { path: "perfil", name: "perfil", component: () => import("pages/perfil.vue") },
    ],
  },
  {
    // Vitrine: quem não está logado vê as categorias (e os serviços de cada uma); para pedir, entra ou se cadastra.
    path: "/servicos",
    component: () => import("layouts/VitrineLayout.vue"),
    children: [
      { path: "", name: "vitrine", meta: { publica: true }, component: () => import("pages/vitrine.vue") },
      {
        path: ":categoriaUuid",
        name: "vitrine-categoria",
        meta: { publica: true },
        component: () => import("pages/vitrineCategoria.vue"),
        props: true,
      },
    ],
  },
  {
    path: "/",
    component: () => import("layouts/PublicoLayout.vue"),
    children: [
      { path: "entrar", name: "entrar", meta: { publica: true }, component: () => import("pages/entrar.vue") },
      { path: "cadastro", name: "cadastro", meta: { publica: true }, component: () => import("pages/cadastro.vue") },
    ],
  },
  { path: "/:catchAll(.*)*", redirect: { name: "inicio" } },
];

export default routes;
