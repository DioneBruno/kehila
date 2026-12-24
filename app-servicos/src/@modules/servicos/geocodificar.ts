import type { Cidade } from "./cidade.http";
import { arredondar, type Coordenadas } from "./localizacao";

/** Endereço digitado pelo cliente para um ponto do pedido. */
export interface EnderecoDigitado {
  /** Só números; vazio se a pessoa não informou. */
  cep: string;
  cidade: Cidade;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
}

/** Ponto confirmado, com o endereço digitado que levou até ele (null se foi marcado só no mapa). */
export interface LocalEscolhido {
  ponto: Coordenadas;
  endereco: EnderecoDigitado | null;
}

export interface EnderecoLocalizado {
  ponto: Coordenadas;
  /** false: a rua não foi achada e o ponto é só o bairro ou a cidade. */
  achouRua: boolean;
}

const URL_BUSCA = "https://nominatim.openstreetmap.org/search";
// A política de uso do Nominatim pede no máximo uma consulta por segundo.
const INTERVALO_MS = 1000;

export function textoEndereco(e: EnderecoDigitado): string {
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  return [rua, e.complemento, e.bairro, `${e.cidade.nome} - ${e.cidade.uf}`].filter(Boolean).join(" · ");
}

async function consultar(partes: string[]): Promise<Coordenadas | null> {
  const params = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "br", q: partes.filter(Boolean).join(", ") });
  const resposta = await fetch(`${URL_BUSCA}?${params}`, { signal: AbortSignal.timeout(15000) });
  if (!resposta.ok) throw new Error(`Nominatim respondeu ${resposta.status}`);
  const [achado] = (await resposta.json()) as { lat: string; lon: string }[];
  return achado ? { latitude: arredondar(Number(achado.lat)), longitude: arredondar(Number(achado.lon)) } : null;
}

/**
 * Acha o ponto do endereço no OpenStreetMap, do mais exato para o mais amplo (rua com bairro, rua, bairro, cidade).
 * Devolve null se nada foi achado; rejeita se a busca não respondeu.
 */
export async function localizarEndereco(e: EnderecoDigitado): Promise<EnderecoLocalizado | null> {
  const cidade = [e.cidade.nome, e.cidade.uf];
  const rua = [e.logradouro, e.numero];
  const tentativas = [
    ...(e.bairro ? [{ partes: [...rua, e.bairro, ...cidade], achouRua: true }] : []),
    // Sem o bairro: o nome digitado pode não ser o do mapa, e aí a busca com ele não acha nada.
    { partes: [...rua, ...cidade], achouRua: true },
    ...(e.bairro ? [{ partes: [e.bairro, ...cidade], achouRua: false }] : []),
    { partes: cidade, achouRua: false },
  ];
  for (const [i, { partes, achouRua }] of tentativas.entries()) {
    if (i) await new Promise((ok) => setTimeout(ok, INTERVALO_MS));
    const ponto = await consultar(partes);
    if (ponto) return { ponto, achouRua };
  }
  return null;
}
