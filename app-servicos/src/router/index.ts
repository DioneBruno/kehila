import { defineRouter } from "#q-app/wrappers";
import { createMemoryHistory, createRouter, createWebHashHistory, createWebHistory } from "vue-router";
import routes from "./routes";
import { useSessaoStore } from "src/stores/sessao";
import { registrarAoExpirarSessao, registrarRenovacaoSessao } from "src/boot/axios";
import { armazenamento } from "src/@modules/sessao/armazenamento";
import { destino } from "src/@modules/sessao/destino";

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
    if (sessao.logado) return true;
    // Sem login, o início é a vitrine; nas outras telas, entra e depois volta para onde ia.
    if (to.name === "inicio") return { name: "vitrine" };
    destino.definir(to.fullPath);
    return { name: "entrar" };
  });

  // 401 com dispositivo confiável: troca o deviceToken por um token novo (o socket reconecta ao mudar o token).
  registrarRenovacaoSessao(async () => {
    const deviceToken = armazenamento.deviceToken();
    return !!deviceToken && (await sessao.entrarComDispositivo(deviceToken));
  });

  // 401 que a renovação não resolveu: limpa a sessão e volta para o login.
  registrarAoExpirarSessao(() => {
    sessao.limpar();
    void router.replace({ name: "entrar" });
  });

  return router;
});
