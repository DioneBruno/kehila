export interface Coordenadas {
  latitude: number;
  longitude: number;
}

/** Aceita vírgula ou ponto; devolve null para vazio ou texto que não é número. */
export function lerCoordenada(texto: string | number | null | undefined): number | null {
  if (texto === null || texto === undefined) return null;
  const t = String(texto).trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function latitudeValida(n: number | null): boolean {
  return n !== null && n >= -90 && n <= 90;
}

export function longitudeValida(n: number | null): boolean {
  return n !== null && n >= -180 && n <= 180;
}

/** 6 casas (~10 cm), o mesmo que o backend guarda. */
export function arredondar(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export function formatarCoordenadas(c: Coordenadas): string {
  return `${c.latitude.toFixed(6)}, ${c.longitude.toFixed(6)}`;
}

/** Abre o ponto exato no Google Maps (app no celular, site no computador). */
export function linkMapaCoordenadas(c: Coordenadas): string {
  return `https://www.google.com/maps/search/?api=1&query=${c.latitude},${c.longitude}`;
}

/** Localização do aparelho (pede permissão). Rejeita com mensagem em português. */
export function localizacaoDoAparelho(): Promise<Coordenadas> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("Este aparelho não informa a localização."));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: arredondar(pos.coords.latitude), longitude: arredondar(pos.coords.longitude) }),
      (erro) =>
        reject(
          new Error(
            erro.code === erro.PERMISSION_DENIED
              ? "Permita o acesso à localização para usar esta opção."
              : "Não foi possível obter sua localização. Tente de novo ou marque no mapa.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

/** Distância em linha reta (haversine), em km com uma casa: a mesma conta do backend, só para mostrar antes de enviar. */
export function distanciaKm(a: Coordenadas, b: Coordenadas): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return Math.round(2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h))) * 10) / 10;
}

export function formatarKm(km: number): string {
  return `${km.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}

/** Rota de carro entre dois pontos no Google Maps. */
export function linkRota(partida: Coordenadas, chegada: Coordenadas): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${partida.latitude},${partida.longitude}&destination=${chegada.latitude},${chegada.longitude}`;
}
