import { ArquivoServico, ArquivosRepository } from "./arquivos.repository";

export type ContextoAcesso = { companyUuid: string; pessoaUuid: string | null; interno: boolean };

/** Quem pode ler o arquivo. Pedidos ainda não liberados para o prestador ficam invisíveis (aviso com `liberar_em` futuro). */
export async function podeVerArquivo(repository: ArquivosRepository, ctx: ContextoAcesso, arquivo: ArquivoServico): Promise<boolean> {
  if (arquivo.companyUuid !== ctx.companyUuid) return false;
  if (ctx.interno) return true;
  if (!ctx.pessoaUuid) return false;
  switch (arquivo.donoTipo) {
    case "pedido":
      // Sem pedido associado ainda: só quem enviou.
      if (!arquivo.donoUuid) return arquivo.enviadoPorPessoaUuid === ctx.pessoaUuid;
      return repository.pedidoVisivel(ctx.companyUuid, arquivo.donoUuid, ctx.pessoaUuid);
    case "mensagem":
      return !!arquivo.donoUuid && repository.participaDaConversa(ctx.companyUuid, arquivo.donoUuid, ctx.pessoaUuid);
    case "portfolio":
    case "foto_pessoa":
    case "icone_app":
    case "categoria":
    case "grupo":
    case "servico":
      return true;
    default:
      return false;
  }
}
