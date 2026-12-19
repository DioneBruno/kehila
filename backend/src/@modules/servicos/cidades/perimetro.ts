import { ApiError } from "src/@modules/shared/apiError";

export type Ponto = { latitude: number; longitude: number };
export type Poligono = Ponto[];

export const MAX_POLIGONOS = 50;
export const MAX_PONTOS_POLIGONO = 1000;
export const MSG_POLIGONOS_INVALIDOS = "Perímetro inválido";

/**
 * Ponto dentro do polígono (ray casting, em graus: para áreas do tamanho de uma cidade a distorção não importa).
 * Ponto exatamente na borda pode cair de qualquer lado.
 */
export function pontoNoPoligono(p: Ponto, poligono: Poligono): boolean {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i];
    const b = poligono[j];
    const cruza = a.latitude > p.latitude !== b.latitude > p.latitude;
    if (cruza && p.longitude < ((b.longitude - a.longitude) * (p.latitude - a.latitude)) / (b.latitude - a.latitude) + a.longitude) dentro = !dentro;
  }
  return dentro;
}

export function pontoNosPoligonos(p: Ponto, poligonos: Poligono[]): boolean {
  return poligonos.some((poligono) => pontoNoPoligono(p, poligono));
}

const seis = (n: number) => Math.round(n * 1e6) / 1e6;

/** Lista de polígonos vinda do painel: cada um com 3+ pontos válidos (lat ±90, lng ±180), 6 casas. */
export function validarPoligonos(valor: unknown): Poligono[] {
  if (!Array.isArray(valor) || valor.length > MAX_POLIGONOS) throw new ApiError(MSG_POLIGONOS_INVALIDOS, 400);
  return valor.map((poligono) => {
    if (!Array.isArray(poligono) || poligono.length < 3 || poligono.length > MAX_PONTOS_POLIGONO) {
      throw new ApiError("Cada perímetro precisa de pelo menos 3 pontos", 400);
    }
    return poligono.map((ponto: any) => {
      const latitude = ponto?.latitude;
      const longitude = ponto?.longitude;
      if (typeof latitude !== "number" || typeof longitude !== "number" || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        throw new ApiError(MSG_POLIGONOS_INVALIDOS, 400);
      }
      if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) throw new ApiError(MSG_POLIGONOS_INVALIDOS, 400);
      return { latitude: seis(latitude), longitude: seis(longitude) };
    });
  });
}
