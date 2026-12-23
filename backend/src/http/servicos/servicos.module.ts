import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ConnectionStorageAwsS3 } from "src/@infra/storage/connectionStorage.awsS3";
import { ConfigServicos } from "src/@modules/servicos/config/configServicos";
import { ArvoreRepository } from "src/@modules/servicos/arvore/arvore.repository";
import {
  AlterarGrupoUsecase,
  AlterarServicoUsecase,
  ArvorePainelUsecase,
  ArvorePublicaUsecase,
  ItemImagemUsecase,
  DeletarGrupoUsecase,
  DeletarServicoUsecase,
  IncluirGrupoUsecase,
  IncluirServicoUsecase,
} from "src/@modules/servicos/arvore/arvore.usecases";
import { ConfigServicosRepository } from "src/@modules/servicos/config/config.repository";
import { ImportarCatalogoBaseUsecase } from "src/@modules/servicos/catalogo/catalogoBase.usecase";
import { DominioMiddleware } from "../middleware/dominio.middleware";
import { ModuloServicosMiddleware } from "../middleware/modulo.middleware";
import { JwtAuthMiddleware } from "../middleware/jwtAuth.middleware";
import { InternoMiddleware } from "../middleware/perfil.middleware";
import { PublicoController } from "./publico.controller";
import { ImagensPublicasController } from "./imagensPublicas.controller";
import { ImagemPublicaUsecase } from "src/@modules/servicos/categorias/imagemPublica.usecase";
import { AppPessoasController } from "./appPessoas.controller";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { CadastrarClienteEmailUsecase, CadastrarClienteUsecase, MeuPerfilUsecase } from "src/@modules/servicos/pessoas/pessoas.usecases";
import { LimiteCadastroServicos } from "src/@modules/servicos/pessoas/limiteCadastro";
import { ConfirmarCelularRepository, ConfirmarCelularUsecase } from "src/@modules/servicos/pessoas/confirmarCelular";
import { EnviarCodigoValidadorUsecase } from "src/@modules/auth/generateTokenAuthenticationRandomCode/enviarCodigoValidador.usecase";
import { GenerateTokenAuthenticationRandomCodeRepository } from "src/@modules/auth/generateTokenAuthenticationRandomCode/generateTokenAuthenticationRandomCodeRepository";
import { AppArquivosController } from "./appArquivos.controller";
import { TrustedDeviceUsecase } from "src/@modules/auth/trustedDevice/trustedDevice.usecase";
import { TrustedDeviceRepositoryPg } from "src/@modules/auth/trustedDevice/trustedDevice.repository";
import { GoogleRepository } from "src/@modules/servicos/google/google.repository";
import { ConectarGoogleUsecase, EntrarComGoogleUsecase } from "src/@modules/servicos/google/google.usecases";
import { VERIFICADOR_GOOGLE, VerificadorGoogle, VerificadorGoogleOAuth } from "src/@modules/servicos/google/verificadorGoogle";
import { ArquivosRepository } from "src/@modules/servicos/arquivos/arquivos.repository";
import { ArquivosService } from "src/@modules/servicos/arquivos/arquivos.service";
import { PainelCadastrosController } from "./painelCadastros.controller";
import { CategoriasRepository } from "src/@modules/servicos/categorias/categorias.repository";
import { CategoriaImagemUsecase } from "src/@modules/servicos/categorias/categoriaImagem.usecase";
import {
  AlterarCategoriaUsecase,
  DeletarCategoriaUsecase,
  IncluirCategoriaUsecase,
} from "src/@modules/servicos/categorias/categorias.usecases";
import { PlanosRepository } from "src/@modules/servicos/planos/planos.repository";
import { AlterarPlanoUsecase, DeletarPlanoUsecase, IncluirPlanoUsecase, ListarPlanosUsecase } from "src/@modules/servicos/planos/planos.usecases";

import { AppPrestadorController } from "./appPrestador.controller";
import { PainelPrestadoresController } from "./painelPrestadores.controller";
import { PrestadoresRepository } from "src/@modules/servicos/prestadores/prestadores.repository";
import { PainelPrestadoresUsecase, SalvarPerfilPrestadorUsecase } from "src/@modules/servicos/prestadores/prestadores.usecases";
import { ServicosAvisosPessoa } from "src/@modules/servicos/avisos/avisarPessoa";
import { EnviarSmsUsecase } from "src/@modules/notificacao/sms/enviarSms.usecase";
import { EnviarSmsRepository } from "src/@modules/notificacao/sms/enviarSmsRepository";
import { EnviarEmailUsecase } from "src/@modules/notificacao/email/enviarEmail.usecase";
import { EnviarEmailRepository } from "src/@modules/notificacao/email/enviarEmailRepository";

import { AppPedidosController } from "./appPedidos.controller";
import { ServicosCron } from "./servicos.cron";
import { ServicosGateway } from "./servicos.gateway";
import { ServicosNotificador } from "src/@modules/servicos/eventos/servicosEventos";
import { PedidosRepository } from "src/@modules/servicos/pedidos/pedidos.repository";
import { CriarPedidoUsecase } from "src/@modules/servicos/pedidos/criarPedido.usecase";
import { CidadesAtendidasRepository } from "src/@modules/servicos/cidades/cidadesAtendidas.repository";
import {
  AlterarCidadeAtendidaUsecase,
  DeletarCidadeAtendidaUsecase,
  IncluirCidadeAtendidaUsecase,
  ListarCidadesAtendidasUsecase,
  LocalizarCidadeUsecase,
} from "src/@modules/servicos/cidades/cidadesAtendidas.usecases";
import { CancelarPedidoUsecase, ContratarPrestadorUsecase, ExpirarPedidosUsecase, FinalizarServicoUsecase } from "src/@modules/servicos/pedidos/acoesPedido.usecases";
import { AvisosRepository } from "src/@modules/servicos/avisos/avisos.repository";
import { EnviarAvisosUsecase } from "src/@modules/servicos/avisos/enviarAvisos.usecase";
import { AvaliacoesRepository } from "src/@modules/servicos/avaliacoes/avaliacoes.repository";
import { MinhasAvaliacoesRepository } from "src/@modules/servicos/avaliacoes/avaliacoes.repository";
import { MinhasAvaliacoesUsecase } from "src/@modules/servicos/avaliacoes/avaliacoes.usecases";
import { AvaliarPedidoUsecase } from "src/@modules/servicos/avaliacoes/avaliacoes.usecases";
import { OcorrenciasRepository } from "src/@modules/servicos/ocorrencias/ocorrencias.repository";
import { RegistrarNaoRealizadoUsecase } from "src/@modules/servicos/ocorrencias/ocorrencias.usecases";
import {
  ContatoPedidoUsecase,
  DetalharPedidoClienteUsecase,
  DetalharPedidoPrestadorUsecase,
  ListarMeusPedidosUsecase,
  ListarPedidosPrestadorUsecase,
  ListarTrabalhosPrestadorUsecase,
} from "src/@modules/servicos/pedidos/consultasPedido.usecases";

import { PainelOperacaoController } from "./painelOperacao.controller";
import { PainelPedidosRepository } from "src/@modules/servicos/pedidos/painelPedidos.repository";
import { PainelPedidosUsecase } from "src/@modules/servicos/pedidos/painelPedidos.usecases";
import { PainelAvaliacoesRepository } from "src/@modules/servicos/avaliacoes/avaliacoes.repository";
import { PainelAvaliacoesUsecase } from "src/@modules/servicos/avaliacoes/avaliacoes.usecases";
import { PainelOcorrenciasRepository } from "src/@modules/servicos/ocorrencias/ocorrencias.repository";
import { PainelOcorrenciasUsecase } from "src/@modules/servicos/ocorrencias/ocorrencias.usecases";
import { AparenciaUsecase, IconeAppUsecase } from "src/@modules/servicos/config/aparencia.usecases";

import { AppConversasController } from "./appConversas.controller";
import { ConversasRepository } from "src/@modules/servicos/conversas/conversas.repository";
import { EmailAgrupado } from "src/@modules/servicos/conversas/emailAgrupado";
import { NotificarMensagem } from "src/@modules/servicos/conversas/notificarMensagem";
import {
  EnviarMensagemUsecase,
  IniciarInteresseUsecase,
  ListarConversasUsecase,
  ListarMensagensUsecase,
  MarcarLidasUsecase,
} from "src/@modules/servicos/conversas/conversas.usecases";

@Module({
  controllers: [
    PublicoController,
    ImagensPublicasController,
    PainelCadastrosController,
    PainelPrestadoresController,
    PainelOperacaoController,
    AppPessoasController,
    AppPrestadorController,
    AppArquivosController,
    AppPedidosController,
    AppConversasController,
  ],
  providers: [
    ServicosCron,
    ServicosGateway,
    { provide: "ServicosNotificador", useExisting: ServicosGateway },
    { provide: PedidosRepository, useFactory: (hub: ConnectionHub) => new PedidosRepository(hub), inject: [ConnectionHub] },
    ...[ListarPedidosPrestadorUsecase, DetalharPedidoPrestadorUsecase, ListarTrabalhosPrestadorUsecase].map((Usecase) => ({
      provide: Usecase,
      useFactory: (r: PedidosRepository) => new Usecase(r),
      inject: [PedidosRepository],
    })),
    { provide: ConversasRepository, useFactory: (hub: ConnectionHub) => new ConversasRepository(hub), inject: [ConnectionHub] },
    {
      provide: NotificarMensagem,
      useFactory: (hub: ConnectionHub, config: ConfigServicos, n: ServicosNotificador) =>
        new NotificarMensagem(n, new EmailAgrupado(hub, new EnviarEmailUsecase(new EnviarEmailRepository(hub)), config)),
      inject: [ConnectionHub, ConfigServicos, "ServicosNotificador"],
    },
    ...[IniciarInteresseUsecase, EnviarMensagemUsecase].map((Usecase) => ({
      provide: Usecase,
      useFactory: (r: ConversasRepository, n: NotificarMensagem) => new Usecase(r, n),
      inject: [ConversasRepository, NotificarMensagem],
    })),
    { provide: ListarMensagensUsecase, useFactory: (r: ConversasRepository) => new ListarMensagensUsecase(r), inject: [ConversasRepository] },
    { provide: ListarConversasUsecase, useFactory: (r: ConversasRepository) => new ListarConversasUsecase(r, new ConnectionStorageAwsS3()), inject: [ConversasRepository] },
    {
      provide: MarcarLidasUsecase,
      useFactory: (r: ConversasRepository, n: ServicosNotificador) => new MarcarLidasUsecase(r, n),
      inject: [ConversasRepository, "ServicosNotificador"],
    },
    { provide: AvisosRepository, useFactory: (hub: ConnectionHub) => new AvisosRepository(hub), inject: [ConnectionHub] },
    {
      provide: EnviarAvisosUsecase,
      useFactory: (r: AvisosRepository, hub: ConnectionHub, config: ConfigServicos, n: ServicosNotificador) =>
        new EnviarAvisosUsecase(r, new EnviarSmsUsecase(new EnviarSmsRepository(hub)), new EnviarEmailUsecase(new EnviarEmailRepository(hub)), config, n),
      inject: [AvisosRepository, ConnectionHub, ConfigServicos, "ServicosNotificador"],
    },
    { provide: CidadesAtendidasRepository, useFactory: (hub: ConnectionHub) => new CidadesAtendidasRepository(hub), inject: [ConnectionHub] },
    ...[ListarCidadesAtendidasUsecase, IncluirCidadeAtendidaUsecase, AlterarCidadeAtendidaUsecase, DeletarCidadeAtendidaUsecase, LocalizarCidadeUsecase].map(
      (Usecase) => ({
        provide: Usecase,
        useFactory: (repository: CidadesAtendidasRepository) => new Usecase(repository),
        inject: [CidadesAtendidasRepository],
      }),
    ),
    {
      provide: CriarPedidoUsecase,
      useFactory: (r: PedidosRepository, localizar: LocalizarCidadeUsecase) => new CriarPedidoUsecase(r, localizar),
      inject: [PedidosRepository, LocalizarCidadeUsecase],
    },
    { provide: ListarMeusPedidosUsecase, useFactory: (r: PedidosRepository) => new ListarMeusPedidosUsecase(r), inject: [PedidosRepository] },
    {
      provide: DetalharPedidoClienteUsecase,
      useFactory: (r: PedidosRepository) => new DetalharPedidoClienteUsecase(r, new ConnectionStorageAwsS3()),
      inject: [PedidosRepository],
    },
    {
      provide: CancelarPedidoUsecase,
      useFactory: (r: PedidosRepository, n: ServicosNotificador) => new CancelarPedidoUsecase(r, n),
      inject: [PedidosRepository, "ServicosNotificador"],
    },
    {
      provide: ExpirarPedidosUsecase,
      useFactory: (r: PedidosRepository, n: ServicosNotificador) => new ExpirarPedidosUsecase(r, n),
      inject: [PedidosRepository, "ServicosNotificador"],
    },
    { provide: ContatoPedidoUsecase, useFactory: (r: PedidosRepository) => new ContatoPedidoUsecase(r), inject: [PedidosRepository] },
    ...[ContratarPrestadorUsecase, FinalizarServicoUsecase].map((Usecase) => ({
      provide: Usecase,
      useFactory: (r: PedidosRepository, n: ServicosNotificador, a: ServicosAvisosPessoa) => new Usecase(r, n, a),
      inject: [PedidosRepository, "ServicosNotificador", ServicosAvisosPessoa],
    })),
    { provide: AvaliacoesRepository, useFactory: (hub: ConnectionHub) => new AvaliacoesRepository(hub), inject: [ConnectionHub] },
    { provide: MinhasAvaliacoesRepository, useFactory: (hub: ConnectionHub) => new MinhasAvaliacoesRepository(hub), inject: [ConnectionHub] },
    { provide: MinhasAvaliacoesUsecase, useFactory: (r: MinhasAvaliacoesRepository) => new MinhasAvaliacoesUsecase(r), inject: [MinhasAvaliacoesRepository] },
    { provide: AvaliarPedidoUsecase, useFactory: (r: AvaliacoesRepository) => new AvaliarPedidoUsecase(r), inject: [AvaliacoesRepository] },
    { provide: OcorrenciasRepository, useFactory: (hub: ConnectionHub) => new OcorrenciasRepository(hub), inject: [ConnectionHub] },
    { provide: RegistrarNaoRealizadoUsecase, useFactory: (r: OcorrenciasRepository) => new RegistrarNaoRealizadoUsecase(r), inject: [OcorrenciasRepository] },
    { provide: CategoriasRepository, useFactory: (hub: ConnectionHub) => new CategoriasRepository(hub), inject: [ConnectionHub] },
    {
      provide: ImagemPublicaUsecase,
      useFactory: (hub: ConnectionHub) => new ImagemPublicaUsecase(hub, new ConnectionStorageAwsS3()),
      inject: [ConnectionHub],
    },
    { provide: ArvoreRepository, useFactory: (hub: ConnectionHub) => new ArvoreRepository(hub), inject: [ConnectionHub] },
    {
      provide: ArvorePainelUsecase,
      useFactory: (repository: ArvoreRepository) => new ArvorePainelUsecase(repository, new ConnectionStorageAwsS3()),
      inject: [ArvoreRepository],
    },
    ...[IncluirGrupoUsecase, AlterarGrupoUsecase, DeletarGrupoUsecase, IncluirServicoUsecase, AlterarServicoUsecase, DeletarServicoUsecase].map((Usecase) => ({
      provide: Usecase,
      useFactory: (repository: ArvoreRepository) => new Usecase(repository),
      inject: [ArvoreRepository],
    })),
    {
      provide: ImportarCatalogoBaseUsecase,
      useFactory: (repository: ArvoreRepository) => new ImportarCatalogoBaseUsecase(repository),
      inject: [ArvoreRepository],
    },
    {
      provide: ItemImagemUsecase,
      useFactory: (a: ArquivosService) => new ItemImagemUsecase(a),
      inject: [ArquivosService],
    },
    {
      provide: CategoriaImagemUsecase,
      useFactory: (a: ArquivosService) => new CategoriaImagemUsecase(a),
      inject: [ArquivosService],
    },
    ...[IncluirCategoriaUsecase, AlterarCategoriaUsecase, DeletarCategoriaUsecase].map((Usecase) => ({
      provide: Usecase,
      useFactory: (repository: CategoriasRepository) => new Usecase(repository),
      inject: [CategoriasRepository],
    })),
    { provide: PlanosRepository, useFactory: (hub: ConnectionHub) => new PlanosRepository(hub), inject: [ConnectionHub] },
    ...[ListarPlanosUsecase, IncluirPlanoUsecase, AlterarPlanoUsecase, DeletarPlanoUsecase].map((Usecase) => ({
      provide: Usecase,
      useFactory: (repository: PlanosRepository) => new Usecase(repository),
      inject: [PlanosRepository],
    })),
    { provide: PessoasRepository, useFactory: (hub: ConnectionHub) => new PessoasRepository(hub), inject: [ConnectionHub] },
    {
      provide: CadastrarClienteUsecase,
      useFactory: (repository: PessoasRepository, hub: ConnectionHub) =>
        new CadastrarClienteUsecase(
          repository,
          new EnviarCodigoValidadorUsecase(new GenerateTokenAuthenticationRandomCodeRepository(hub)),
          new LimiteCadastroServicos(hub.cache),
        ),
      inject: [PessoasRepository, ConnectionHub],
    },
    {
      provide: CadastrarClienteEmailUsecase,
      useFactory: (repository: PessoasRepository, hub: ConnectionHub) => new CadastrarClienteEmailUsecase(repository, new LimiteCadastroServicos(hub.cache)),
      inject: [PessoasRepository, ConnectionHub],
    },
    { provide: GenerateTokenAuthenticationRandomCodeRepository, useFactory: (hub: ConnectionHub) => new GenerateTokenAuthenticationRandomCodeRepository(hub), inject: [ConnectionHub] },
    { provide: TrustedDeviceUsecase, useFactory: (hub: ConnectionHub) => new TrustedDeviceUsecase(new TrustedDeviceRepositoryPg(hub)), inject: [ConnectionHub] },
    { provide: VERIFICADOR_GOOGLE, useFactory: () => new VerificadorGoogleOAuth() },
    { provide: GoogleRepository, useFactory: (hub: ConnectionHub) => new GoogleRepository(hub), inject: [ConnectionHub] },
    {
      provide: EntrarComGoogleUsecase,
      useFactory: (r: GoogleRepository, v: VerificadorGoogle, c: ConfigServicos, hub: ConnectionHub) => new EntrarComGoogleUsecase(r, v, c, new LimiteCadastroServicos(hub.cache)),
      inject: [GoogleRepository, VERIFICADOR_GOOGLE, ConfigServicos, ConnectionHub],
    },
    {
      provide: ConectarGoogleUsecase,
      useFactory: (r: GoogleRepository, v: VerificadorGoogle, c: ConfigServicos) => new ConectarGoogleUsecase(r, v, c),
      inject: [GoogleRepository, VERIFICADOR_GOOGLE, ConfigServicos],
    },
    {
      provide: ConfirmarCelularUsecase,
      useFactory: (hub: ConnectionHub, sms: GenerateTokenAuthenticationRandomCodeRepository) => new ConfirmarCelularUsecase(new ConfirmarCelularRepository(hub), sms, hub.cache!),
      inject: [ConnectionHub, GenerateTokenAuthenticationRandomCodeRepository],
    },
    { provide: MeuPerfilUsecase, useFactory: (repository: PessoasRepository) => new MeuPerfilUsecase(repository), inject: [PessoasRepository] },
    { provide: ArquivosRepository, useFactory: (hub: ConnectionHub) => new ArquivosRepository(hub), inject: [ConnectionHub] },
    {
      provide: ArquivosService,
      useFactory: (repository: ArquivosRepository) => new ArquivosService(repository, new ConnectionStorageAwsS3()),
      inject: [ArquivosRepository],
    },
    { provide: PrestadoresRepository, useFactory: (hub: ConnectionHub) => new PrestadoresRepository(hub), inject: [ConnectionHub] },
    {
      provide: SalvarPerfilPrestadorUsecase,
      useFactory: (repository: PrestadoresRepository, pessoas: PessoasRepository) =>
        new SalvarPerfilPrestadorUsecase(repository, pessoas, new ConnectionStorageAwsS3()),
      inject: [PrestadoresRepository, PessoasRepository],
    },
    {
      provide: ServicosAvisosPessoa,
      useFactory: (hub: ConnectionHub, config: ConfigServicos) =>
        new ServicosAvisosPessoa(hub, new EnviarSmsUsecase(new EnviarSmsRepository(hub)), new EnviarEmailUsecase(new EnviarEmailRepository(hub)), config),
      inject: [ConnectionHub, ConfigServicos],
    },
    {
      provide: PainelPrestadoresUsecase,
      useFactory: (repository: PrestadoresRepository, avisos: ServicosAvisosPessoa) => new PainelPrestadoresUsecase(repository, avisos),
      inject: [PrestadoresRepository, ServicosAvisosPessoa],
    },
    { provide: PainelPedidosRepository, useFactory: (hub: ConnectionHub) => new PainelPedidosRepository(hub), inject: [ConnectionHub] },
    { provide: PainelPedidosUsecase, useFactory: (r: PainelPedidosRepository) => new PainelPedidosUsecase(r), inject: [PainelPedidosRepository] },
    { provide: PainelOcorrenciasRepository, useFactory: (hub: ConnectionHub) => new PainelOcorrenciasRepository(hub), inject: [ConnectionHub] },
    { provide: PainelOcorrenciasUsecase, useFactory: (r: PainelOcorrenciasRepository) => new PainelOcorrenciasUsecase(r), inject: [PainelOcorrenciasRepository] },
    { provide: PainelAvaliacoesRepository, useFactory: (hub: ConnectionHub) => new PainelAvaliacoesRepository(hub), inject: [ConnectionHub] },
    { provide: PainelAvaliacoesUsecase, useFactory: (r: PainelAvaliacoesRepository) => new PainelAvaliacoesUsecase(r), inject: [PainelAvaliacoesRepository] },
    {
      provide: AparenciaUsecase,
      useFactory: (r: ConfigServicosRepository, c: ConfigServicos) => new AparenciaUsecase(r, c),
      inject: [ConfigServicosRepository, ConfigServicos],
    },
    {
      provide: IconeAppUsecase,
      useFactory: (a: ArquivosService) => new IconeAppUsecase(a),
      inject: [ArquivosService],
    },
    { provide: ConfigServicosRepository, useFactory: (hub: ConnectionHub) => new ConfigServicosRepository(hub), inject: [ConnectionHub] },
    {
      provide: ConfigServicos,
      useFactory: (repository: ConfigServicosRepository, hub: ConnectionHub) => {
        const storage = new ConnectionStorageAwsS3();
        return new ConfigServicos(repository, storage, new ArvorePublicaUsecase(new ArvoreRepository(hub)));
      },
      inject: [ConfigServicosRepository, ConnectionHub],
    },
  ],
})
export class ServicosModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(DominioMiddleware, ModuloServicosMiddleware).forRoutes(PublicoController);
    consumer.apply(JwtAuthMiddleware, InternoMiddleware, ModuloServicosMiddleware).forRoutes(PainelCadastrosController, PainelPrestadoresController, PainelOperacaoController);
    // Externo permitido: sem InternoMiddleware.
    consumer.apply(JwtAuthMiddleware, ModuloServicosMiddleware).forRoutes(AppPessoasController, AppPrestadorController, AppArquivosController, AppPedidosController, AppConversasController);
  }
}
