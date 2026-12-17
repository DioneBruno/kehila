import { defineRouter } from "#q-app/wrappers";
import { createMemoryHistory, createRouter, createWebHashHistory, createWebHistory } from "vue-router";
import routes from "./routes";
import { useSessaoStore } from "src/stores/sessao";
import { registrarAoExpirarSessao } from "src/boot/axios";

export default defineRouter(({ store }) => {
  const createHistory = process.env.SERVER
    ? createMemoryHistory
    : process.env.VUE_ROUTER_MODE === "history"
      ? createWebHistory
      : createWebHashHistory;

  const router = createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,
    history: createHistory(process.env.VUE_ROUTER_BASE),
  });

  const sessao = useSessaoStore(store);

  router.beforeEach(async (to) => {
    await sessao.iniciar();
    if (to.meta.publica) return sessao.logado ? { name: "inicio" } : true;
    return sessao.logado ? true : { name: "entrar" };
  });

  // 401 em qualquer chamada: limpa a sessão e volta para o login.
  registrarAoExpirarSessao(() => {
    sessao.limpar();
    void router.replace({ name: "entrar" });
  });

  return router;
});
