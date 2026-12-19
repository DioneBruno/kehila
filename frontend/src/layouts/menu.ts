export type Modulo = "igreja" | "imoveis" | "servicos" | "admin";

export type MenuItem = {
  label: string;
  icon?: string;
  route?: string;
  type?: "section";
  curto?: string;
  modulo?: Modulo;
  /** Só para admin de empresa com pelo menos um destes módulos (item compartilhado). */
  algumModulo?: Modulo[];
};

export const MENU_ITEMS: MenuItem[] = [
  { label: "Início", icon: "home", route: "home" },
  { label: "Eventos", icon: "event", route: "eventos", modulo: "igreja" },
  { label: "BI", icon: "dashboard", route: "bi", algumModulo: ["igreja", "imoveis", "servicos", "admin"] },
  { label: "FINANCEIRO", type: "section", algumModulo: ["igreja", "imoveis"] },
  {
    label: "Contas Bancárias",
    icon: "account_balance",
    route: "financeiro.contas-bancarias",
    algumModulo: ["igreja", "imoveis"],
  },
  {
    label: "Cobranças",
    icon: "receipt_long",
    route: "financeiro.cobrancas",
    algumModulo: ["igreja", "imoveis"],
  },
  {
    label: "Pagamentos",
    icon: "payments",
    route: "financeiro.pagamentos",
    algumModulo: ["igreja", "imoveis"],
  },
  { label: "IMÓVEIS", type: "section", modulo: "imoveis" },
  { label: "Painel", icon: "space_dashboard", route: "imoveis.painel", modulo: "imoveis" },
  { label: "Agenda", icon: "event", route: "imoveis.agenda", modulo: "imoveis" },
  { label: "Proprietários", icon: "badge", route: "imoveis.proprietarios", modulo: "imoveis" },
  { label: "Imóveis", icon: "apartment", route: "imoveis.imoveis", modulo: "imoveis" },
  { label: "Contratos", icon: "description", route: "imoveis.contratos", modulo: "imoveis" },
  { label: "Aluguéis", icon: "payments", route: "imoveis.alugueis", modulo: "imoveis" },
  { label: "Contas", icon: "receipt_long", route: "imoveis.contas", modulo: "imoveis" },
  { label: "Documentos", icon: "folder_open", route: "imoveis.documentos", modulo: "imoveis" },
  { label: "Inquilinos", icon: "people", route: "imoveis.inquilinos", modulo: "imoveis" },
  { label: "SERVIÇOS", type: "section", modulo: "servicos" },
  { label: "Prestadores", icon: "engineering", route: "servicos.prestadores", modulo: "servicos" },
  { label: "Pedidos", icon: "assignment", route: "servicos.pedidos", modulo: "servicos" },
  { label: "Ocorrências", icon: "report", route: "servicos.ocorrencias", modulo: "servicos" },
  { label: "Avaliações", icon: "star", route: "servicos.avaliacoes", modulo: "servicos" },
  { label: "Categorias", icon: "category", route: "servicos.categorias", modulo: "servicos" },
  { label: "Cidades", icon: "location_city", route: "servicos.cidades", modulo: "servicos" },
  { label: "Planos", icon: "workspace_premium", route: "servicos.planos", modulo: "servicos" },
  { label: "Aparência do app", icon: "palette", route: "servicos.aparencia", modulo: "servicos" },
  { label: "ADMIN", type: "section", modulo: "admin" },
  { label: "Empresas", icon: "domain", route: "admin.empresas", modulo: "admin" },
  { label: "ADMINISTRAÇÃO", type: "section" },
  { label: "Minha Empresa", icon: "business", route: "empresa" },
  { label: "Membros", icon: "diversity_3", route: "membros", modulo: "igreja" },
  { label: "Apriscos", icon: "holiday_village", route: "apriscos", modulo: "igreja" },
  { label: "Usuários", icon: "group", route: "usuarios" },
  { label: "Notificações", icon: "email", route: "notificacao" },
];

function itemVisivel(
  item: MenuItem,
  modulos: string[],
  isAdmin: boolean,
  isInterno: boolean,
): boolean {
  if (item.algumModulo) return isAdmin && item.algumModulo.some((m) => modulos.includes(m));
  if (item.modulo === "imoveis") return modulos.includes("imoveis") && isInterno;
  if (item.modulo === "servicos") return modulos.includes("servicos") && isInterno;
  if (item.modulo === "admin") return modulos.includes("admin") && isAdmin;
  if (item.modulo === "igreja") return modulos.includes("igreja") && isAdmin;
  return isAdmin || item.route === "home";
}

/** Filtra o menu pelos módulos da empresa e pelo perfil. Seções sem itens visíveis somem. */
export function filtrarMenu(
  itens: MenuItem[],
  modulos: string[],
  isAdmin: boolean,
  isInterno: boolean,
): MenuItem[] {
  const resultado: MenuItem[] = [];
  let secao: MenuItem | null = null;
  let secaoEmitida = false;
  for (const item of itens) {
    if (item.type === "section") {
      secao = item;
      secaoEmitida = false;
      continue;
    }
    if (!itemVisivel(item, modulos, isAdmin, isInterno)) continue;
    if (secao && !secaoEmitida) {
      resultado.push(secao);
      secaoEmitida = true;
    }
    resultado.push(item);
  }
  return resultado;
}
