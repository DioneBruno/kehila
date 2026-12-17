const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type DadosAviso = { nomeApp: string; categoria: string; bairro: string; link: string | null };

export function textoSmsAviso(d: DadosAviso): string {
  const base = `${d.nomeApp}: novo pedido de ${d.categoria} em ${d.bairro}.`;
  return d.link ? `${base} Veja: ${d.link}` : base;
}

export function emailAviso(d: DadosAviso): { titulo: string; mensagem: string } {
  const texto = `Novo pedido de ${d.categoria} em ${d.bairro}.`;
  const link = d.link ? `<p><a href="${escapar(d.link)}">Ver o pedido</a></p>` : "";
  return { titulo: `${d.nomeApp}: novo pedido de ${d.categoria}`, mensagem: `<p>${escapar(texto)}</p>${link}` };
}
