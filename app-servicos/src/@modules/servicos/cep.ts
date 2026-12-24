import type { Cidade } from "./cidade.http";

export interface EnderecoDoCep {
  cidade: Cidade;
  /** Rua e bairro vêm vazios nos CEPs que valem para a cidade inteira. */
  logradouro: string;
  bairro: string;
}

interface RespostaViaCep {
  erro?: boolean | string;
  logradouro?: string;
  bairro?: string;
  localidade: string;
  uf: string;
  ibge: string;
}

/** Só os números do CEP. */
export function digitosCep(cep: string | null | undefined): string {
  return (cep ?? "").replace(/\D/g, "");
}

/** Endereço do CEP (8 números) no ViaCEP; null se ele não existe. Rejeita se o serviço não respondeu. */
export async function buscarCep(cep: string): Promise<EnderecoDoCep | null> {
  const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(10000) });
  if (!resposta.ok) throw new Error(`ViaCEP respondeu ${resposta.status}`);
  const r = (await resposta.json()) as RespostaViaCep;
  if (r.erro) return null;
  return {
    cidade: { ibge: Number(r.ibge), nome: r.localidade, uf: r.uf },
    logradouro: r.logradouro ?? "",
    bairro: r.bairro ?? "",
  };
}
