import { boot } from "quasar/wrappers";
import AxiosAdapter from "src/@modules/http/axiosAdapter";
import { AparenciaHttp } from "src/@modules/servicos/aparencia.http";
import { AvaliacaoHttp } from "src/@modules/servicos/avaliacao.http";
import { CategoriaHttp } from "src/@modules/servicos/categoria.http";
import { CidadeHttp } from "src/@modules/servicos/cidade.http";
import { OcorrenciaHttp } from "src/@modules/servicos/ocorrencia.http";
import { PedidoHttp } from "src/@modules/servicos/pedido.http";
import { PlanoHttp } from "src/@modules/servicos/plano.http";
import { PrestadorHttp } from "src/@modules/servicos/prestador.http";

export default boot(({ app }) => {
  const axiosAdapter = new AxiosAdapter();

  app.provide("servicoCategoriaHttp", new CategoriaHttp(axiosAdapter));
  app.provide("servicoPlanoHttp", new PlanoHttp(axiosAdapter));
  app.provide("servicoCidadeHttp", new CidadeHttp(axiosAdapter));
  app.provide("servicoPrestadorHttp", new PrestadorHttp(axiosAdapter));
  app.provide("servicoPedidoHttp", new PedidoHttp(axiosAdapter));
  app.provide("servicoOcorrenciaHttp", new OcorrenciaHttp(axiosAdapter));
  app.provide("servicoAvaliacaoHttp", new AvaliacaoHttp(axiosAdapter));
  app.provide("servicoAparenciaHttp", new AparenciaHttp(axiosAdapter));
});
