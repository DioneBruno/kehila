// Sem Vue/Quasar de propósito: dá para testar com node direto (o import abaixo é só de tipo).
import type { CategoriaPublica } from "./categoria.http";

export interface ResultadoBusca {
  servicoUuid: string;
  servicoNome: string;
  /** "Categoria › Grupo" */
  caminho: string;
  /** Ícone do serviço, ou o do grupo, ou o da categoria. */
  icone: string;
}

export function normalizarBusca(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Procura no nome do serviço, do grupo e da categoria (sem acento/maiúscula). Casar um grupo ou uma categoria
 * traz todos os serviços dele. Quem casou pelo nome do serviço vem primeiro; o resto, na ordem da árvore.
 */
export function buscarServicos(
  arvore: (Pick<CategoriaPublica, "nome" | "grupos"> & { icone?: string | null })[],
  termo: string,
): ResultadoBusca[] {
  const t = normalizarBusca(termo ?? "");
  if (t.length < 2) return [];
  const peloNome: ResultadoBusca[] = [];
  const peloCaminho: ResultadoBusca[] = [];
  for (const categoria of arvore) {
    const casaCategoria = normalizarBusca(categoria.nome).includes(t);
    for (const grupo of categoria.grupos) {
      const casaGrupo = casaCategoria || normalizarBusca(grupo.nome).includes(t);
      for (const servico of grupo.servicos) {
        const resultado = {
          servicoUuid: servico.uuid,
          servicoNome: servico.nome,
          caminho: `${categoria.nome} › ${grupo.nome}`,
          icone: servico.icone || grupo.icone || categoria.icone || "build",
        };
        if (normalizarBusca(servico.nome).includes(t)) peloNome.push(resultado);
        else if (casaGrupo) peloCaminho.push(resultado);
      }
    }
  }
  return [...peloNome, ...peloCaminho];
}
