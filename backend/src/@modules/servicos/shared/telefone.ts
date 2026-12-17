// Celular brasileiro: só dígitos com DDD, 10 ou 11 dígitos (sem o 55).
export function normalizarTelefone(valor: string | null | undefined): string | null {
  if (!valor) return null;
  let digitos = String(valor).replace(/\D/g, "");
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith("55")) digitos = digitos.slice(2);
  if (digitos.length < 10 || digitos.length > 11) return null;
  return digitos;
}
