import { useQuasar } from "quasar";
import type { AparenciaHttp, AparenciaInput } from "src/@modules/servicos/aparencia.http";
import type { AvaliacaoHttp } from "src/@modules/servicos/avaliacao.http";
import type { CategoriaHttp, CategoriaInput } from "src/@modules/servicos/categoria.http";
import type { OcorrenciaHttp, OcorrenciaStatus } from "src/@modules/servicos/ocorrencia.http";
import type { ListarPedidosFiltro, PedidoHttp, PedidoStatus } from "src/@modules/servicos/pedido.http";
import type { PlanoHttp, PlanoInput } from "src/@modules/servicos/plano.http";
import type {
  ListarPrestadoresFiltro,
  PrestadorHttp,
  PrestadorStatus,
} from "src/@modules/servicos/prestador.http";
import { MessageConfirmationService } from "src/shared/message.service";
import { inject } from "vue";

type Opcao<T extends string> = { value: T; label: string; color?: string };

export const PRESTADOR_STATUS: Opcao<PrestadorStatus>[] = [
  { value: "pendente", label: "Pendente", color: "orange-8" },
  { value: "aprovado", label: "Aprovado", color: "positive" },
  { value: "recusado", label: "Recusado", color: "negative" },
  { value: "suspenso", label: "Suspenso", color: "grey-7" },
];

export const PEDIDO_STATUS: Opcao<PedidoStatus>[] = [
  { value: "aberto", label: "Aberto", color: "primary" },
  { value: "contratado", label: "Contratado", color: "blue-6" },
  { value: "finalizado", label: "Finalizado", color: "teal" },
  { value: "avaliado", label: "Avaliado", color: "positive" },
  { value: "cancelado", label: "Cancelado", color: "grey-7" },
  { value: "nao_realizado", label: "Não realizado", color: "negative" },
  { value: "expirado", label: "Expirado", color: "grey-6" },
];

export const OCORRENCIA_STATUS: Opcao<OcorrenciaStatus>[] = [
  { value: "aberta", label: "Aberta", color: "orange-8" },
  { value: "resolvida", label: "Resolvida", color: "positive" },
];

export function labelDe<T extends string>(opcoes: Opcao<T>[], value: T | null | undefined) {
  return opcoes.find((o) => o.value === value)?.label ?? value ?? "-";
}

export function corDe<T extends string>(opcoes: Opcao<T>[], value: T | null | undefined) {
  return opcoes.find((o) => o.value === value)?.color ?? "grey-6";
}

export function formatarDataHora(iso: string | null | undefined) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatarDocumento(valor: string | null | undefined) {
  if (!valor) return "";
  const d = valor.replace(/\D/g, "");
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14)
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  return valor;
}

export function formatarTelefone(valor: string | null | undefined) {
  if (!valor) return "—";
  const d = valor.replace(/\D/g, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return valor;
}

export class ServicosService {
  private $categoriaHttp = inject("servicoCategoriaHttp") as CategoriaHttp;
  private $planoHttp = inject("servicoPlanoHttp") as PlanoHttp;
  private $prestadorHttp = inject("servicoPrestadorHttp") as PrestadorHttp;
  private $pedidoHttp = inject("servicoPedidoHttp") as PedidoHttp;
  private $ocorrenciaHttp = inject("servicoOcorrenciaHttp") as OcorrenciaHttp;
  private $avaliacaoHttp = inject("servicoAvaliacaoHttp") as AvaliacaoHttp;
  private $aparenciaHttp = inject("servicoAparenciaHttp") as AparenciaHttp;
  private $q = useQuasar();
  private $confirmacao = new MessageConfirmationService();

  // Erros de requisição já são notificados pelo interceptor do axios: aqui só devolvemos null/false.

  private async executar<T>(fn: () => Promise<T>, sucesso?: string): Promise<T | null> {
    try {
      this.$q.loading.show();
      const r = await fn();
      if (sucesso) this.$q.notify({ type: "positive", message: sucesso });
      return r;
    } catch {
      return null;
    } finally {
      this.$q.loading.hide();
    }
  }

  private async listar<T>(fn: () => Promise<{ data: T[]; meta?: { total: number } }>) {
    try {
      const r = await fn();
      return { itens: r.data, total: r.meta?.total ?? r.data.length };
    } catch {
      return null;
    }
  }

  // Categorias
  async listarCategorias() {
    return this.executar(async () => (await this.$categoriaHttp.listar()).data);
  }

  async salvarCategoria(uuid: string | null, input: CategoriaInput) {
    const r = await this.executar(
      () => (uuid ? this.$categoriaHttp.alterar(uuid, input) : this.$categoriaHttp.incluir(input)),
      "Categoria salva",
    );
    return r !== null;
  }

  /** Sobe a imagem direto no storage (URL assinada) e confirma; devolve o uuid para salvar na categoria. */
  async enviarImagemCategoria(arquivo: File): Promise<string | null> {
    return this.executar(async () => {
      const { uuid, uploadUrl } = await this.$categoriaHttp.solicitarImagem(arquivo.type, arquivo.size);
      const resposta = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": arquivo.type }, body: arquivo });
      if (!resposta.ok) {
        this.$q.notify({ type: "negative", message: "Falha ao enviar a imagem" });
        throw new Error("upload");
      }
      await this.$categoriaHttp.confirmarImagem(uuid);
      return uuid;
    });
  }

  async excluirCategoria(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir esta categoria? Esta ação não pode ser desfeita.")))
      return false;
    return (await this.executar(() => this.$categoriaHttp.deletar(uuid), "Categoria excluída")) !== null;
  }

  // Planos
  async listarPlanos() {
    return this.executar(async () => (await this.$planoHttp.listar()).data);
  }

  async salvarPlano(uuid: string | null, input: PlanoInput) {
    const r = await this.executar(
      () => (uuid ? this.$planoHttp.alterar(uuid, input) : this.$planoHttp.incluir(input)),
      "Plano salvo",
    );
    return r !== null;
  }

  async excluirPlano(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir este plano? Esta ação não pode ser desfeita.")))
      return false;
    return (await this.executar(() => this.$planoHttp.deletar(uuid), "Plano excluído")) !== null;
  }

  // Prestadores
  listarPrestadores(filtro: ListarPrestadoresFiltro) {
    return this.listar(() => this.$prestadorHttp.listar(filtro));
  }

  async buscarPrestador(uuid: string) {
    return this.executar(async () => (await this.$prestadorHttp.buscar(uuid)).data);
  }

  async aprovarPrestador(uuid: string, planoUuid: string) {
    return (await this.executar(() => this.$prestadorHttp.aprovar(uuid, planoUuid), "Prestador aprovado")) !== null;
  }

  async recusarPrestador(uuid: string, motivo: string) {
    return (await this.executar(() => this.$prestadorHttp.recusar(uuid, motivo), "Prestador recusado")) !== null;
  }

  async suspenderPrestador(uuid: string, motivo: string) {
    return (await this.executar(() => this.$prestadorHttp.suspender(uuid, motivo), "Prestador suspenso")) !== null;
  }

  async reativarPrestador(uuid: string) {
    if (!(await this.$confirmacao.execute("Reativar este prestador?"))) return false;
    return (await this.executar(() => this.$prestadorHttp.reativar(uuid), "Prestador reativado")) !== null;
  }

  async alterarPlanoPrestador(uuid: string, planoUuid: string) {
    return (await this.executar(() => this.$prestadorHttp.alterarPlano(uuid, planoUuid), "Plano alterado")) !== null;
  }

  /** URLs temporárias de leitura; arquivos que falham são omitidos. */
  async urlsDeArquivos(uuids: string[]) {
    const urls = await Promise.all(
      uuids.map(async (uuid) => {
        try {
          return { uuid, url: (await this.$prestadorHttp.urlArquivo(uuid)).url };
        } catch {
          return null;
        }
      }),
    );
    return urls.filter((u): u is { uuid: string; url: string } => u !== null);
  }

  // Pedidos
  listarPedidos(filtro: ListarPedidosFiltro) {
    return this.listar(() => this.$pedidoHttp.listar(filtro));
  }

  async buscarPedido(uuid: string) {
    return this.executar(async () => (await this.$pedidoHttp.buscar(uuid)).data);
  }

  // Ocorrências
  listarOcorrencias(filtro: { status?: OcorrenciaStatus | undefined; pagina?: number; porPagina?: number }) {
    return this.listar(() => this.$ocorrenciaHttp.listar(filtro));
  }

  async buscarOcorrencia(uuid: string) {
    return this.executar(async () => (await this.$ocorrenciaHttp.buscar(uuid)).data);
  }

  async resolverOcorrencia(uuid: string, observacao: string) {
    return (await this.executar(() => this.$ocorrenciaHttp.resolver(uuid, observacao), "Ocorrência resolvida")) !== null;
  }

  // Avaliações
  listarAvaliacoes(filtro: { pagina?: number; porPagina?: number }) {
    return this.listar(() => this.$avaliacaoHttp.listar(filtro));
  }

  async alternarComentario(uuid: string, ocultar: boolean) {
    const r = await this.executar(
      () => (ocultar ? this.$avaliacaoHttp.ocultarComentario(uuid) : this.$avaliacaoHttp.exibirComentario(uuid)),
      ocultar ? "Comentário ocultado" : "Comentário exibido",
    );
    return r !== null;
  }

  // Aparência
  async buscarAparencia() {
    return this.executar(async () => (await this.$aparenciaHttp.buscar()).data);
  }

  async salvarAparencia(input: AparenciaInput) {
    return this.executar(async () => (await this.$aparenciaHttp.salvar(input)).data, "Aparência salva");
  }

  /** solicitar -> PUT direto na URL presignada (sem Authorization) -> confirmar. Devolve o uuid do arquivo. */
  async enviarIcone(arquivo: File): Promise<string | null> {
    return this.executar(async () => {
      const { uuid, uploadUrl } = await this.$aparenciaHttp.solicitarIcone(arquivo.size);
      const resposta = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/png" },
        body: arquivo,
      });
      if (!resposta.ok) {
        this.$q.notify({ type: "negative", message: "Falha ao enviar o ícone" });
        throw new Error("upload");
      }
      await this.$aparenciaHttp.confirmarIcone(uuid);
      return uuid;
    });
  }
}
