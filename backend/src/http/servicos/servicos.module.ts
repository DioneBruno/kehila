import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ConnectionStorageAwsS3 } from "src/@infra/storage/connectionStorage.awsS3";
import { ConfigServicos } from "src/@modules/servicos/config/configServicos";
import { ConfigServicosRepository } from "src/@modules/servicos/config/config.repository";
import { DominioMiddleware } from "../middleware/dominio.middleware";
import { ModuloServicosMiddleware } from "../middleware/modulo.middleware";
import { PublicoController } from "./publico.controller";

@Module({
  controllers: [PublicoController],
  providers: [
    { provide: ConfigServicosRepository, useFactory: (hub: ConnectionHub) => new ConfigServicosRepository(hub), inject: [ConnectionHub] },
    {
      provide: ConfigServicos,
      useFactory: (repository: ConfigServicosRepository) => new ConfigServicos(repository, new ConnectionStorageAwsS3()),
      inject: [ConfigServicosRepository],
    },
  ],
})
export class ServicosModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(DominioMiddleware, ModuloServicosMiddleware).forRoutes(PublicoController);
    // Task seguinte: /servicos/app (JwtAuthMiddleware + ModuloServicosMiddleware)
    // e /servicos/painel (JwtAuthMiddleware + InternoMiddleware + ModuloServicosMiddleware).
  }
}
