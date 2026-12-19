export function soDigitos(valor: string | null | undefined): string {
  return (valor ?? "").replace(/\D/g, "");
}

export function formatarTelefone(telefone: string | null | undefined): string {
  if (!telefone) return "Sem celular";
  const d = soDigitos(telefone);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return telefone;
}

export function formatarDataHora(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function formatarData(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function formatarNota(nota: number | null | undefined): string {
  return nota == null ? "Novo" : nota.toFixed(1).replace(".", ",");
}

/** Link do WhatsApp: o que o backend devolveu ou, na falta, o montado com o DDI 55 e os dígitos. */
export function linkWhatsapp(contato: { telefone: string | null; whatsappUrl?: string | null }): string {
  return contato.whatsappUrl || `https://wa.me/55${soDigitos(contato.telefone)}`;
}
