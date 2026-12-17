import { ApiError } from "src/@modules/shared/apiError";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { PedidosRepository } from "./pedidos.repository";

const FOTO_EXPIRA_EM_SEGUNDOS = 10 * 60;

export class ListarMeusPedidosUsecase {
  constructor(private readonly repository: PedidosRepository) {}

  execute(companyUuid: string, clienteUuid: string) {
    return this.repository.meus(companyUuid, clienteUuid);
  }
}

export class DetalharPedidoClienteUsecase {
  constructor(
    private readonly repository: PedidosRepository,
    private readonly storage: StorageInterface,
  ) {}

  async execute(companyUuid: string, clienteUuid: string, pedidoUuid: string) {
    const detalhe = await this.repository.detalhe(companyUuid, clienteUuid, pedidoUuid);
    if (!detalhe) throw new ApiError("Pedido não encontrado", 404);
    const interessados = await Promise.all(
      detalhe.interessados.map(async ({ fotoPath, ...i }) => ({
        ...i,
        fotoUrl: fotoPath ? await this.storage.generatePresignerUrl(fotoPath, FOTO_EXPIRA_EM_SEGUNDOS) : null,
      })),
    );
    return { ...detalhe, interessados };
  }
}

export class ListarPedidosPrestadorUsecase {
  constructor(private readonly repository: PedidosRepository) {}

  /** Prestador não aprovado, ou sem aviso liberado, recebe lista vazia. */
  execute(companyUuid: string, pessoaUuid: string) {
    return this.repository.disponiveis(companyUuid, pessoaUuid);
  }
}

export class DetalharPedidoPrestadorUsecase {
  constructor(private readonly repository: PedidosRepository) {}

  async execute(companyUuid: string, pessoaUuid: string, pedidoUuid: string) {
    const pedido = await this.repository.detalheDisponivel(companyUuid, pessoaUuid, pedidoUuid);
    if (!pedido) throw new ApiError("Pedido não encontrado", 404);
    return pedido;
  }
}

export class ListarTrabalhosPrestadorUsecase {
  constructor(private readonly repository: PedidosRepository) {}

  execute(companyUuid: string, pessoaUuid: string) {
    return this.repository.trabalhos(companyUuid, pessoaUuid);
  }
}

export class ContatoPedidoUsecase {
  constructor(private readonly repository: PedidosRepository) {}

  async execute(companyUuid: string, pessoaUuid: string, pedidoUuid: string) {
    const contato = await this.repository.contato(companyUuid, pessoaUuid, pedidoUuid);
    if (!contato) throw new ApiError("Pedido não encontrado", 404);
    return contato;
  }
}
