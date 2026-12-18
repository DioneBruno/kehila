// Sem Vue/Quasar de propósito: dá para testar com node direto (o import abaixo é só de tipo).
import type { CategoriaPublica, GrupoPublico } from "./categoria.http";

/** Mesmo limite do backend (conta só os serviços visíveis). */
export const MAX_SERVICOS = 300;
export const MSG_MAX_SERVICOS = "Escolha no máximo 300 serviços";

/** `true` = todos marcados, `false` = nenhum, `null` = parte (a caixa fica em estado parcial). */
export type EstadoCaixa = boolean | null;

export function servicosDoGrupo(grupo: Pick<GrupoPublico, "servicos">): string[] {
  return grupo.servicos.map((s) => s.uuid);
}

export function servicosDaCategoria(categoria: Pick<CategoriaPublica, "grupos">): string[] {
  return categoria.grupos.flatMap(servicosDoGrupo);
}

export function servicosDaArvore(arvore: Pick<CategoriaPublica, "grupos">[]): string[] {
  return arvore.flatMap(servicosDaCategoria);
}

export function contarMarcados(uuids: string[], marcados: string[]): number {
  const s = new Set(marcados);
  return uuids.filter((u) => s.has(u)).length;
}

export function estadoCaixa(uuids: string[], marcados: string[]): EstadoCaixa {
  const n = contarMarcados(uuids, marcados);
  if (n === 0) return false;
  return n === uuids.length ? true : null;
}

/**
 * Caixa de categoria/grupo: tudo marcado → desmarca tudo abaixo; nada ou parte → marca tudo abaixo.
 * Se marcar tudo passaria do limite, não marca nada e devolve `passou: true` (a tela mostra o aviso).
 */
export function alternarTodos(marcados: string[], uuids: string[], limite = MAX_SERVICOS): { marcados: string[]; passou: boolean } {
  if (estadoCaixa(uuids, marcados) === true) {
    const tirar = new Set(uuids);
    return { marcados: marcados.filter((u) => !tirar.has(u)), passou: false };
  }
  const ja = new Set(marcados);
  const novos = uuids.filter((u) => !ja.has(u));
  if (marcados.length + novos.length > limite) return { marcados, passou: true };
  return { marcados: [...marcados, ...novos], passou: false };
}

/** Caixa de um serviço; no limite, não marca mais (desmarcar sempre pode). */
export function alternarServico(marcados: string[], uuid: string, limite = MAX_SERVICOS): { marcados: string[]; passou: boolean } {
  if (marcados.includes(uuid)) return { marcados: marcados.filter((u) => u !== uuid), passou: false };
  if (marcados.length >= limite) return { marcados, passou: true };
  return { marcados: [...marcados, uuid], passou: false };
}
