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
