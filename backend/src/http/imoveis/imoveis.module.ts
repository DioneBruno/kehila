import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { InternoMiddleware } from "../middleware/perfil.middleware";
import { JwtAuthMiddleware } from "../middleware/jwtAuth.middleware";
import { ModuloImoveisMiddleware } from "../middleware/modulo.middleware";

import { PessoasController } from "./pessoas.controller";
import { ImoveisController } from "./imoveis.controller";
import { ContratosController } from "./contratos.controller";
import { PainelController } from "./painel.controller";
import { ContasController } from "./contas.controller";
import { AlugueisController } from "./alugueis.controller";
import { DocumentosController } from "./documentos.controller";

import { ConnectionStorageAwsS3 } from "src/@infra/storage/connectionStorage.awsS3";

import { ImoveisQuery } from "src/@modules/imoveis/imoveis.query";

import { IncluirPessoaUsecase } from "src/@modules/imoveis/pessoas/incluirPessoa/incluirPessoa.usecase";
import { IncluirPessoaRepository } from "src/@modules/imoveis/pessoas/incluirPessoa/incluirPessoaRepository";

import { AlterarPessoaUsecase } from "src/@modules/imoveis/pessoas/alterarPessoa/alterarPessoa.usecase";
import { AlterarPessoaRepository } from "src/@modules/imoveis/pessoas/alterarPessoa/alterarPessoaRepository";

import { DeletarPessoaUsecase } from "src/@modules/imoveis/pessoas/deletarPessoa/deletarPessoa.usecase";
import { DeletarPessoaRepository } from "src/@modules/imoveis/pessoas/deletarPessoa/deletarPessoaRepository";

import { IncluirImovelUsecase } from "src/@modules/imoveis/imoveis/incluirImovel/incluirImovel.usecase";
import { IncluirImovelRepository } from "src/@modules/imoveis/imoveis/incluirImovel/incluirImovelRepository";

import { AlterarImovelUsecase } from "src/@modules/imoveis/imoveis/alterarImovel/alterarImovel.usecase";
import { AlterarImovelRepository } from "src/@modules/imoveis/imoveis/alterarImovel/alterarImovelRepository";

import { DeletarImovelUsecase } from "src/@modules/imoveis/imoveis/deletarImovel/deletarImovel.usecase";
import { DeletarImovelRepository } from "src/@modules/imoveis/imoveis/deletarImovel/deletarImovelRepository";

import { IncluirContratoUsecase } from "src/@modules/imoveis/contratos/incluirContrato/incluirContrato.usecase";
import { IncluirContratoRepository } from "src/@modules/imoveis/contratos/incluirContrato/incluirContratoRepository";

import { AlterarContratoUsecase } from "src/@modules/imoveis/contratos/alterarContrato/alterarContrato.usecase";
import { AlterarContratoRepository } from "src/@modules/imoveis/contratos/alterarContrato/alterarContratoRepository";

import { RegistrarEventoContratoUsecase } from "src/@modules/imoveis/contratos/registrarEventoContrato/registrarEventoContrato.usecase";
import { RegistrarEventoContratoRepository } from "src/@modules/imoveis/contratos/registrarEventoContrato/registrarEventoContratoRepository";

import { IncluirContaUsecase } from "src/@modules/imoveis/contas/incluirConta/incluirConta.usecase";
import { IncluirContaRepository } from "src/@modules/imoveis/contas/incluirConta/incluirContaRepository";
import { GerarParcelasUsecase } from "src/@modules/imoveis/contas/gerarParcelas/gerarParcelas.usecase";
import { AlterarContaUsecase } from "src/@modules/imoveis/contas/alterarConta/alterarConta.usecase";
import { AlterarContaRepository } from "src/@modules/imoveis/contas/alterarConta/alterarContaRepository";
import { DeletarContaUsecase } from "src/@modules/imoveis/contas/deletarConta/deletarConta.usecase";
import { DeletarContaRepository } from "src/@modules/imoveis/contas/deletarConta/deletarContaRepository";
import { PagamentoContaUsecase } from "src/@modules/imoveis/contas/pagamentoConta/pagamentoConta.usecase";
import { PagamentoContaRepository } from "src/@modules/imoveis/contas/pagamentoConta/pagamentoContaRepository";
import {
  AnexosContaRepository,
  EnviarAnexoContaUsecase,
  RemoverAnexoContaUsecase,
  UrlAnexoContaUsecase,
} from "src/@modules/imoveis/contas/anexos/anexosConta";

import { DocumentosRepository } from "src/@modules/imoveis/documentos/documentos.repository";
import {
  AlterarDocumentoUsecase,
  DeletarDocumentoUsecase,
  IncluirDocumentoUsecase,
  NovaVersaoDocumentoUsecase,
  RemoverVersaoDocumentoUsecase,
  UrlVersaoDocumentoUsecase,
} from "src/@modules/imoveis/documentos/documentos.usecases";

import { FinanceiroAluguelUsecase } from "src/@modules/imoveis/alugueis/financeiroAluguel/financeiroAluguel.usecase";
import { FinanceiroAluguelRepository } from "src/@modules/imoveis/alugueis/financeiroAluguel/financeiroAluguelRepository";
import { GerarAlugueisUsecase } from "src/@modules/imoveis/alugueis/gerarAlugueis/gerarAlugueis.usecase";
import { GerarAlugueisRepository } from "src/@modules/imoveis/alugueis/gerarAlugueis/gerarAlugueisRepository";
import { PagamentoAluguelUsecase } from "src/@modules/imoveis/alugueis/pagamentoAluguel/pagamentoAluguel.usecase";
import { PagamentoAluguelRepository } from "src/@modules/imoveis/alugueis/pagamentoAluguel/pagamentoAluguelRepository";
import { AlterarAluguelUsecase } from "src/@modules/imoveis/alugueis/alterarAluguel/alterarAluguel.usecase";
import { AlterarAluguelRepository } from "src/@modules/imoveis/alugueis/alterarAluguel/alterarAluguelRepository";
import { DeletarAluguelUsecase } from "src/@modules/imoveis/alugueis/deletarAluguel/deletarAluguel.usecase";
import { DeletarAluguelRepository } from "src/@modules/imoveis/alugueis/deletarAluguel/deletarAluguelRepository";
import { AplicarReajusteUsecase } from "src/@modules/imoveis/contratos/aplicarReajuste/aplicarReajuste.usecase";
import { AplicarReajusteRepository } from "src/@modules/imoveis/contratos/aplicarReajuste/aplicarReajusteRepository";

function makeProvider<T>(token: new (...args: any[]) => T, factory: (hub: ConnectionHub) => T) {
  return {
    provide: token,
    useFactory: (connectionHub: ConnectionHub) => factory(connectionHub),
    inject: [ConnectionHub],
  };
}

@Module({
  controllers: [
    PessoasController,
    ImoveisController,
    ContratosController,
    PainelController,
    ContasController,
    AlugueisController,
    DocumentosController,
  ],
  providers: [
    makeProvider(ImoveisQuery, (hub) => new ImoveisQuery(hub)),
    makeProvider(IncluirPessoaUsecase, (hub) => new IncluirPessoaUsecase(new IncluirPessoaRepository(hub))),
    makeProvider(AlterarPessoaUsecase, (hub) => new AlterarPessoaUsecase(new AlterarPessoaRepository(hub))),
    makeProvider(DeletarPessoaUsecase, (hub) => new DeletarPessoaUsecase(new DeletarPessoaRepository(hub))),
    makeProvider(IncluirImovelUsecase, (hub) => new IncluirImovelUsecase(new IncluirImovelRepository(hub))),
    makeProvider(AlterarImovelUsecase, (hub) => new AlterarImovelUsecase(new AlterarImovelRepository(hub))),
    makeProvider(DeletarImovelUsecase, (hub) => new DeletarImovelUsecase(new DeletarImovelRepository(hub))),
    makeProvider(IncluirContratoUsecase, (hub) => new IncluirContratoUsecase(new IncluirContratoRepository(hub))),
    makeProvider(AlterarContratoUsecase, (hub) => new AlterarContratoUsecase(new AlterarContratoRepository(hub))),
    makeProvider(RegistrarEventoContratoUsecase, (hub) => new RegistrarEventoContratoUsecase(new RegistrarEventoContratoRepository(hub))),
    makeProvider(IncluirContaUsecase, (hub) => new IncluirContaUsecase(new IncluirContaRepository(hub))),
    makeProvider(GerarParcelasUsecase, (hub) => new GerarParcelasUsecase(new IncluirContaRepository(hub))),
    makeProvider(AlterarContaUsecase, (hub) => new AlterarContaUsecase(new AlterarContaRepository(hub))),
    makeProvider(DeletarContaUsecase, (hub) => new DeletarContaUsecase(new DeletarContaRepository(hub))),
    makeProvider(PagamentoContaUsecase, (hub) => new PagamentoContaUsecase(new PagamentoContaRepository(hub))),
    makeProvider(EnviarAnexoContaUsecase, (hub) => new EnviarAnexoContaUsecase(new AnexosContaRepository(hub), new ConnectionStorageAwsS3())),
    makeProvider(UrlAnexoContaUsecase, (hub) => new UrlAnexoContaUsecase(new AnexosContaRepository(hub), new ConnectionStorageAwsS3())),
    makeProvider(RemoverAnexoContaUsecase, (hub) => new RemoverAnexoContaUsecase(new AnexosContaRepository(hub))),
    makeProvider(IncluirDocumentoUsecase, (hub) => new IncluirDocumentoUsecase(new DocumentosRepository(hub), new ConnectionStorageAwsS3())),
    makeProvider(NovaVersaoDocumentoUsecase, (hub) => new NovaVersaoDocumentoUsecase(new DocumentosRepository(hub), new ConnectionStorageAwsS3())),
    makeProvider(AlterarDocumentoUsecase, (hub) => new AlterarDocumentoUsecase(new DocumentosRepository(hub))),
    makeProvider(RemoverVersaoDocumentoUsecase, (hub) => new RemoverVersaoDocumentoUsecase(new DocumentosRepository(hub))),
    makeProvider(DeletarDocumentoUsecase, (hub) => new DeletarDocumentoUsecase(new DocumentosRepository(hub))),
    makeProvider(UrlVersaoDocumentoUsecase, (hub) => new UrlVersaoDocumentoUsecase(new DocumentosRepository(hub), new ConnectionStorageAwsS3())),
    makeProvider(GerarAlugueisUsecase, (hub) => new GerarAlugueisUsecase(new GerarAlugueisRepository(hub))),
    makeProvider(PagamentoAluguelUsecase, (hub) => new PagamentoAluguelUsecase(new PagamentoAluguelRepository(hub))),
    makeProvider(AlterarAluguelUsecase, (hub) => new AlterarAluguelUsecase(new AlterarAluguelRepository(hub))),
    makeProvider(DeletarAluguelUsecase, (hub) => new DeletarAluguelUsecase(new DeletarAluguelRepository(hub))),
    makeProvider(FinanceiroAluguelUsecase, (hub) => new FinanceiroAluguelUsecase(new FinanceiroAluguelRepository(hub))),
    makeProvider(AplicarReajusteUsecase, (hub) => new AplicarReajusteUsecase(new AplicarReajusteRepository(hub))),
  ],
})
export class ImoveisModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(JwtAuthMiddleware, InternoMiddleware, ModuloImoveisMiddleware)
      .forRoutes(
        PessoasController,
        ImoveisController,
        ContratosController,
        PainelController,
        ContasController,
        AlugueisController,
        DocumentosController,
      );
  }
}
