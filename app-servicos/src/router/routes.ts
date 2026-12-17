import type { RouteRecordRaw } from "vue-router";

const routes: RouteRecordRaw[] = [
  {
    path: "/",
    component: () => import("layouts/PublicoLayout.vue"),
    meta: { publica: true },
    children: [
      { path: "entrar", name: "entrar", meta: { publica: true }, component: () => import("pages/entrar.vue") },
      { path: "cadastro", name: "cadastro", meta: { publica: true }, component: () => import("pages/cadastro.vue") },
    ],
  },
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
      { path: "perfil", name: "perfil", component: () => import("pages/perfil.vue") },
    ],
  },
  { path: "/:catchAll(.*)*", redirect: { name: "inicio" } },
];

export default routes;
