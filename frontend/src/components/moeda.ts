/**
 * Valores monetários digitados pelo usuário (pt-BR).
 *
 * Aceita "1500", "1500,5", "1.500,50", "1500.50" e "R$ 1.500,50". Com vírgula, a vírgula é o
 * separador decimal e os pontos são de milhar. Sem vírgula, um único ponto seguido de 1 ou 2
 * dígitos é decimal ("1500.50"); qualquer outro ponto é de milhar ("1.500").
 */

/** Texto digitado -> "1500.50" (ponto decimal, até 2 casas); "" se vazio; null se inválido. */
export function lerMoeda(texto: string | number | null | undefined): string | null {
  if (texto === null || texto === undefined) return "";
  if (typeof texto === "number") return Number.isFinite(texto) ? normalizar(String(texto)) : null;

  let t = texto.replace(/R\$/gi, "").replace(/\s/g, "");
  if (t === "") return "";
  const negativo = t.startsWith("-");
  if (negativo) t = t.slice(1);
  if (!/^[\d.,]+$/.test(t)) return null;

  if (t.includes(",")) {
    if (t.indexOf(",") !== t.lastIndexOf(",")) return null;
    const [inteiro = "", decimal = ""] = t.split(",");
    if (!milharValido(inteiro)) return null;
    t = `${inteiro.replace(/\./g, "")}.${decimal}`;
  } else {
    const pontos = t.split(".").length - 1;
    if (pontos === 1 && /\.\d{1,2}$/.test(t)) {
      // "1500.50": ponto decimal
    } else if (pontos >= 1) {
      if (!milharValido(t)) return null;
      t = t.replace(/\./g, "");
    }
  }
  const valor = normalizar(t);
  return valor === null ? null : negativo ? `-${valor}` : valor;
}

/** Número/texto canônico -> "1.500,50" para exibir no campo. */
export function exibirMoeda(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "";
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return String(valor);
  return numero.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "1234.5" -> "1234.50"; rejeita mais de 2 casas decimais ou formato estranho. */
function normalizar(t: string): string | null {
  const m = /^(\d*)(?:\.(\d*))?$/.exec(t);
  if (!m) return null;
  const inteiro = m[1] || "0";
  const decimal = m[2] ?? "";
  if (decimal.length > 2) return null;
  if (m[1] === "" && decimal === "") return null;
  return `${String(Number(inteiro))}.${decimal.padEnd(2, "0")}`;
}

/** "1.500.000" ou "1500": grupos de milhar com 3 dígitos quando há pontos. */
function milharValido(inteiro: string): boolean {
  if (!inteiro.includes(".")) return /^\d*$/.test(inteiro);
  return /^\d{1,3}(\.\d{3})+$/.test(inteiro);
}
