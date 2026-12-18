import { Inject, Injectable, Logger } from "@nestjs/common";
import { OnGatewayConnection, OnGatewayInit, WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import type { Namespace, Socket } from "socket.io";
import { ModuloEmpresaRepository } from "src/@modules/empresa/modulos/moduloEmpresaRepository";
import { EventoServicos, ServicosNotificador } from "src/@modules/servicos/eventos/servicosEventos";
import { PessoasRepository } from "src/@modules/servicos/pessoas/pessoas.repository";
import { ApiError } from "src/@modules/shared/apiError";
import { ApiJwt } from "src/@modules/shared/apiJwt";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { exigirModulo } from "../middleware/modulo.middleware";

const sala = (companyUuid: string, pessoaUuid: string) => `c:${companyUuid}:p:${pessoaUuid}`;

export const ERRO_NAO_AUTORIZADO = "não autorizado";
export const ERRO_TEMPORARIO = "erro temporário";

/** Recusa definitiva (token, domínio, módulo, cadastro): o app deve parar de reconectar. */
class NaoAutorizado extends Error {}

function ehNaoAutorizado(e: unknown): boolean {
  return e instanceof NaoAutorizado || (e instanceof ApiError && e.statusCode < 500);
}

/**
 * Tempo real do módulo Serviços. O REST continua sendo a fonte da verdade: os eventos
 * levam só ids e status, e o app busca o resto pelas rotas que já aplicam as regras de acesso.
 * Cada pessoa tem uma sala própria por empresa; só entra nela quem passou por token,
 * domínio, módulo e cadastro de pessoa.
 */
@Injectable()
@WebSocketGateway({
  namespace: "/servicos",
  // Mesma política do HTTP (main.ts): qualquer origem, sem cookies; a autenticação é o token do handshake.
  cors: { origin: "*", credentials: false },
})
export class ServicosGateway implements OnGatewayInit, OnGatewayConnection, ServicosNotificador {
  @WebSocketServer() private server!: Namespace;
  private readonly logger = new Logger(ServicosGateway.name);

  constructor(@Inject(ConnectionHub) private readonly hub: ConnectionHub) {}

  /**
   * Autentica no middleware do namespace: quem não passa recebe connect_error e nunca chega a conectar.
   * Recusa de autorização → "não autorizado" (o app para); falha de infraestrutura (banco/Redis) → "erro temporário"
   * (o app segue reconectando).
   */
  afterInit(server: Namespace): void {
    server.use((client, next) => {
      this.autenticar(client)
        .then((destino) => {
          client.data.sala = sala(destino.companyUuid, destino.pessoaUuid);
          next();
        })
        .catch((e: any) => {
          if (ehNaoAutorizado(e)) return next(new Error(ERRO_NAO_AUTORIZADO));
          this.logger.error(`Falha ao autenticar socket: ${e?.message ?? e}`);
          next(new Error(ERRO_TEMPORARIO));
        });
    });
  }

  /** Entra na sala no mesmo tick da conexão, antes de o app poder agir como conectado. */
  handleConnection(client: Socket): void {
    void client.join(client.data.sala);
  }

  emitirParaPessoa(companyUuid: string, pessoaUuid: string, evento: EventoServicos, dados: object): void {
    this.server?.to(sala(companyUuid, pessoaUuid)).emit(evento, dados);
  }

  /** Online = ao menos um socket na sala, nesta instância (vários servidores pedem o adapter Redis). */
  estaOnline(companyUuid: string, pessoaUuid: string): boolean {
    return (this.server?.adapter?.rooms?.get(sala(companyUuid, pessoaUuid))?.size ?? 0) > 0;
  }

  private async autenticar(client: Socket): Promise<{ companyUuid: string; pessoaUuid: string }> {
    const token = client.handshake.auth?.token;
    const payload = typeof token === "string" ? ApiJwt.tokenDecoding(token) : null;
    const userUuid = payload?.user?.uuid;
    const companyUuid = payload?.company?.uuid;
    if (!userUuid || !companyUuid) throw new NaoAutorizado("token inválido");

    if ((await this.empresaDoDominio(client)) !== companyUuid) throw new NaoAutorizado("empresa do token diferente da do domínio");

    await exigirModulo(new ModuloEmpresaRepository(this.hub), this.hub.cache, companyUuid, "servicos");

    const pessoa = await new PessoasRepository(this.hub).porUsuario(companyUuid, userUuid);
    if (!pessoa) throw new NaoAutorizado("usuário sem cadastro em Serviços");
    return { companyUuid, pessoaUuid: pessoa.uuid };
  }

  /** Mesma regra do DominioMiddleware: origin, ou tenant nas plataformas electron/site/mobile. */
  private async empresaDoDominio(client: Socket): Promise<string | null> {
    const headers = client.handshake.headers;
    const usaTenant = ["electron", "site", "mobile"].includes(String(headers["platform"]));
    const dominio = usaTenant ? headers["tenant"] : headers["origin"];
    if (!dominio || Array.isArray(dominio)) return null;
    const [empresa] = await this.hub.database!.query(
      `SELECT companies.uuid
       FROM auth_companies companies
         INNER JOIN auth_company_domains domains ON companies.uuid = domains.company_uuid
       WHERE domains.deleted_at IS NULL AND domains.active = true AND domains.domain = $1`,
      [dominio],
    );
    return empresa?.uuid ?? null;
  }
}
