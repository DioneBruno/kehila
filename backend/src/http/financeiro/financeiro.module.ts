import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { AdminMiddleware } from "../middleware/perfil.middleware";
import { JwtAuthMiddleware } from "../middleware/jwtAuth.middleware";

import { ContasBancariasController } from "./contasBancarias.controller";
import { CobrancasController } from "./cobrancas.controller";

import { CriarContaBancariaUsecase } from "src/@modules/financeiro/contaBancaria/criarContaBancaria/criarContaBancaria.usecase";
import { CriarContaBancariaRepository } from "src/@modules/financeiro/contaBancaria/criarContaBancaria/criarContaBancariaRepository";

import { ListarContasBancariasUsecase } from "src/@modules/financeiro/contaBancaria/listarContasBancarias/listarContasBancarias.usecase";
import { ListarContasBancariasRepository } from "src/@modules/financeiro/contaBancaria/listarContasBancarias/listarContasBancariasRepository";

import { DetalharContaBancariaUsecase } from "src/@modules/financeiro/contaBancaria/detalharContaBancaria/detalharContaBancaria.usecase";
import { DetalharContaBancariaRepository } from "src/@modules/financeiro/contaBancaria/detalharContaBancaria/detalharContaBancariaRepository";

import { EditarContaBancariaUsecase } from "src/@modules/financeiro/contaBancaria/editarContaBancaria/editarContaBancaria.usecase";
import { EditarContaBancariaRepository } from "src/@modules/financeiro/contaBancaria/editarContaBancaria/editarContaBancariaRepository";

import { DeletarContaBancariaUsecase } from "src/@modules/financeiro/contaBancaria/deletarContaBancaria/deletarContaBancaria.usecase";
import { DeletarContaBancariaRepository } from "src/@modules/financeiro/contaBancaria/deletarContaBancaria/deletarContaBancariaRepository";

import { ContaBancariaQuery } from "src/@modules/financeiro/contaBancaria/contabancaria.query";

import { ListarCobrancaUsecase } from "src/@modules/financeiro/listarCobranca/listarCobranca.usecase";
import { ListarCobrancaRepository } from "src/@modules/financeiro/listarCobranca/listarCobrancaRepository";
import { EditarPagadorUsecase } from "src/@modules/financeiro/editarPagador/editarPagador.usecase";
import { EditarPagadorRepository } from "src/@modules/financeiro/editarPagador/editarPagadorRepository";
import { EditarValorCobrancaUsecase } from "src/@modules/financeiro/editarValorCobranca/editarValorCobranca.usecase";
import { EditarValorCobrancaRepository } from "src/@modules/financeiro/editarValorCobranca/editarValorCobrancaRepository";
import { EditarPagamentoUsecase } from "src/@modules/financeiro/editarPagamento/editarPagamento.usecase";
import { EditarPagamentoRepository } from "src/@modules/financeiro/editarPagamento/editarPagamentoRepository";
import { RemoverPagamentoUsecase } from "src/@modules/financeiro/removerPagamento/removerPagamento.usecase";
import { RemoverPagamentoRepository } from "src/@modules/financeiro/removerPagamento/removerPagamentoRepository";
import { DesfazerPagamentoManualUsecase } from "src/@modules/financeiro/desfazerPagamentoManual/desfazerPagamentoManual.usecase";
import { DesfazerPagamentoManualRepository } from "src/@modules/financeiro/desfazerPagamentoManual/desfazerPagamentoManualRepository";
import { PagamentosController } from "./pagamentos.controller";
import { CartaoCreditoController } from "./cartaoCredito.controller";

import { ListaPagamentoUsecase } from "src/@modules/financeiro/listaPagamento/listaPagamento.usecase";
import { ListaPagamentoRepository } from "src/@modules/financeiro/listaPagamento/listaPagamentoRepository";

import { VerificarPagamentoUsecase } from "src/@modules/financeiro/verificarPagamento/verificarPagamento.usecase";
import { VerificarPagamentoRepostiory } from "src/@modules/financeiro/verificarPagamento/verificarPagamentoRepository";
import { VerificarPagamentoGateway } from "src/@modules/financeiro/verificarPagamento/verificarPagamentoGateway";
import { FinanceiroQuery } from "src/@modules/financeiro/financeiro.query";
import { IncluirCartaoCreditoUsecase } from "src/@modules/financeiro/incluirCartaoCredito/incluirCartaoCredito.usecase";
import { IncluirCartaoCreditoRepository } from "src/@modules/financeiro/incluirCartaoCredito/incluirCartaoCreditoRepository";
import { BoletosController } from "./boletos.controller";
import { AbrirBoletoUsecase } from "src/@modules/financeiro/abrirBoleto/abrirBoleto.usecase";
import { GerarBoletoPagamentoGatewaySicoob } from "src/@modules/financeiro/gerarBoletoPagamento/gerarBoletoPagamentoGateway.sicoob";
import { GerarBoletoPagamentoUsecase } from "src/@modules/financeiro/gerarBoletoPagamento/gerarBoletoPagamento.usecase";
import { GerarBoletoPagamentoRepository } from "src/@modules/financeiro/gerarBoletoPagamento/gerarBoletoPagamentoRepository";
import { InformarPagamentoManualUsecase } from "src/@modules/financeiro/informarPagamentoManual/informarPagamentoManual.usecase";
import { InformarPagamentoManualRepository } from "src/@modules/financeiro/informarPagamentoManual/informarPagamentoManualRepository";
import { NotificarVencimentoPagamentoUsecase } from "src/@modules/financeiro/notificarVencimentoPagamento/notificarVencimentoPagamento.usecase";
import { NotificarVencimentoPagamentoRepository } from "src/@modules/financeiro/notificarVencimentoPagamento/notificarVencimentoPagamentoRepository";
import { PagamentoService } from "./pagamento.service";
import { ModuloFinanceiroMiddleware, ModuloIgrejaMiddleware } from "src/http/middleware/modulo.middleware";

function makeProvider<T>(token: new (...args: any[]) => T, factory: (hub: ConnectionHub) => T) {
  return {
    provide: token,
    useFactory: (connectionHub: ConnectionHub) => factory(connectionHub),
    inject: [ConnectionHub],
  };
}

@Module({
  controllers: [ContasBancariasController, CobrancasController, PagamentosController, CartaoCreditoController, BoletosController],
  providers: [
    PagamentoService,
    makeProvider(FinanceiroQuery, (hub) => new FinanceiroQuery(hub)),
    makeProvider(ContaBancariaQuery, (hub) => new ContaBancariaQuery(hub)),
    makeProvider(InformarPagamentoManualUsecase, (hub) => new InformarPagamentoManualUsecase(new InformarPagamentoManualRepository(hub))),
    makeProvider(IncluirCartaoCreditoUsecase, (hub) => new IncluirCartaoCreditoUsecase(new IncluirCartaoCreditoRepository(hub))),
    makeProvider(CriarContaBancariaUsecase, (hub) => new CriarContaBancariaUsecase(new CriarContaBancariaRepository(hub))),
    makeProvider(ListarContasBancariasUsecase, (hub) => new ListarContasBancariasUsecase(new ListarContasBancariasRepository(hub))),
    makeProvider(DetalharContaBancariaUsecase, (hub) => new DetalharContaBancariaUsecase(new DetalharContaBancariaRepository(hub))),
    makeProvider(EditarContaBancariaUsecase, (hub) => new EditarContaBancariaUsecase(new EditarContaBancariaRepository(hub))),
    makeProvider(DeletarContaBancariaUsecase, (hub) => new DeletarContaBancariaUsecase(new DeletarContaBancariaRepository(hub))),
    makeProvider(ListarCobrancaUsecase, (hub) => new ListarCobrancaUsecase(new ListarCobrancaRepository(hub))),
    makeProvider(EditarPagadorUsecase, (hub) => new EditarPagadorUsecase(new EditarPagadorRepository(hub))),
    makeProvider(EditarValorCobrancaUsecase, (hub) => new EditarValorCobrancaUsecase(new EditarValorCobrancaRepository(hub))),
    makeProvider(EditarPagamentoUsecase, (hub) => new EditarPagamentoUsecase(new EditarPagamentoRepository(hub))),
    makeProvider(RemoverPagamentoUsecase, (hub) => new RemoverPagamentoUsecase(new RemoverPagamentoRepository(hub))),
    makeProvider(DesfazerPagamentoManualUsecase, (hub) => new DesfazerPagamentoManualUsecase(new DesfazerPagamentoManualRepository(hub))),
    makeProvider(ListaPagamentoUsecase, (hub) => new ListaPagamentoUsecase(new ListaPagamentoRepository(hub))),
    makeProvider(
      AbrirBoletoUsecase,
      (hub) => new AbrirBoletoUsecase(new GerarBoletoPagamentoRepository(hub), new GerarBoletoPagamentoGatewaySicoob(hub)),
    ),
    makeProvider(GerarBoletoPagamentoUsecase, (hub) => new GerarBoletoPagamentoUsecase(new GerarBoletoPagamentoRepository(hub))),
    makeProvider(
      NotificarVencimentoPagamentoUsecase,
      (hub) => new NotificarVencimentoPagamentoUsecase(new NotificarVencimentoPagamentoRepository(hub)),
    ),
    makeProvider(
      VerificarPagamentoUsecase,
      (hub) => new VerificarPagamentoUsecase(new VerificarPagamentoRepostiory(hub), new VerificarPagamentoGateway(hub)),
    ),
  ],
})
export class FinanceiroModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Cartão de crédito é usado pelo próprio usuário (portal de eventos); demais rotas são administrativas
    // e servem também ao módulo imóveis (cobrança do aluguel). BoletosController é público: o link vai para o pagador.
    consumer.apply(JwtAuthMiddleware, ModuloIgrejaMiddleware).forRoutes(CartaoCreditoController);
    consumer
      .apply(JwtAuthMiddleware, AdminMiddleware, ModuloFinanceiroMiddleware)
      .forRoutes(ContasBancariasController, CobrancasController, PagamentosController);
  }
}
