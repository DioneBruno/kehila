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
      { path: "pedidos", name: "pedidos", component: () => import("pages/pedidos.vue") },
      { path: "conversas", name: "conversas", component: () => import("pages/conversas.vue") },
      { path: "perfil", name: "perfil", component: () => import("pages/perfil.vue") },
    ],
  },
  { path: "/:catchAll(.*)*", redirect: { name: "inicio" } },
];

export default routes;
