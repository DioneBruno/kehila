import { ApiError } from "src/@modules/shared/apiError";
import { ArvoreRepository, CatalogoBase, CatalogoItem, ResultadoCatalogo } from "../arvore/arvore.repository";
import catalogoArquivo from "../categorias/seed-service-catalog.json";

export type { CatalogoBase, ResultadoCatalogo } from "../arvore/arvore.repository";

const NOME_MAXIMO = 80;
const ORDEM_MINIMA = -32768;
const ORDEM_MAXIMA = 32767;
/** Nome do Material Icons: minúsculas, dígitos e _. */
const ICONE = /^[a-z0-9_]{1,60}$/;

function invalido(motivo: string): never {
  throw new ApiError(`Catálogo base inválido: ${motivo}`, 500);
}

function lerItem(bruto: any, onde: string): CatalogoItem {
  const nome = typeof bruto?.name === "string" ? bruto.name.trim() : "";
  if (nome.length < 1 || nome.length > NOME_MAXIMO) invalido(`nome entre 1 e ${NOME_MAXIMO} caracteres em ${onde}`);
  const ordem = bruto.sortOrder;
  if (!Number.isInteger(ordem) || ordem < ORDEM_MINIMA || ordem > ORDEM_MAXIMA) invalido(`sortOrder em ${nome}`);
  if (typeof bruto.isActive !== "boolean") invalido(`isActive em ${nome}`);
  const icone = bruto.icon ?? null;
  if (icone !== null && (typeof icone !== "string" || !ICONE.test(icone))) invalido(`icon em ${nome}`);
  return { nome, icone, ordem, ativo: bruto.isActive };
}

function lerLista<T>(bruto: unknown, onde: string, ler: (item: any, onde: string) => T & { nome: string }): T[] {
  if (!Array.isArray(bruto)) invalido(`lista ausente em ${onde}`);
  const vistos = new Set<string>();
  return bruto.map((item) => {
    const lido = ler(item, onde);
    const chave = lido.nome.toLowerCase();
    if (vistos.has(chave)) invalido(`nome repetido "${lido.nome}" em ${onde}`);
    vistos.add(chave);
    return lido;
  });
}

/** Valida o JSON do catálogo (formato de seed-service-catalog.json) e converte para nome, ícone, ordem e ativo; id, code, slug e description são ignorados. */
export function lerCatalogo(bruto: any): CatalogoBase {
  return {
    categorias: lerLista(bruto?.categories, "categorias", (c) => ({
      ...lerItem(c, "categorias"),
      grupos: lerLista(c.groups, c.name, (g) => ({
        ...lerItem(g, c.name),
        servicos: lerLista(g.services, g.name, (s) => lerItem(s, g.name)),
      })),
    })),
  };
}

/** Cadastra o catálogo base na empresa, só acrescentando o que falta (casa por nome sem diferenciar maiúsculas, dentro do mesmo pai). */
export class ImportarCatalogoBaseUsecase {
  constructor(
    readonly repo: ArvoreRepository,
    private readonly catalogo?: CatalogoBase,
  ) {}

  async execute(companyUuid: string): Promise<ResultadoCatalogo> {
    if (!companyUuid) throw new ApiError("Empresa não identificada", 401);
    return this.repo.importarCatalogo(companyUuid, this.catalogo ?? lerCatalogo(catalogoArquivo));
  }
}
