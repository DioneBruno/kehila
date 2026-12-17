import { boot } from "quasar/wrappers";
import { useMarcaStore } from "src/stores/marca";

// Aguarda a marca antes de montar o app, para não piscar a cor/nome padrão.
export default boot(async ({ store }) => {
  await useMarcaStore(store).carregar();
});
