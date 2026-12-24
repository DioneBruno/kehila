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
    // Fora de HTTPS (e de localhost) o navegador bloqueia a localização e responde como se a permissão fosse negada.
    if (!window.isSecureContext) return reject(new Error("A localização do aparelho só funciona com o app aberto em HTTPS. Marque o local no mapa."));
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

/*
 * Google Maps (Maps JavaScript API): o script só é carregado quando o layout traz a chave da empresa.
 * https://developers.google.com/maps/documentation/javascript/load-maps-js-api
 * Tipos mínimos do que o app usa, para não depender de @types/google.maps.
 */
export interface LatLngGoogle {
  lat(): number;
  lng(): number;
}

export interface MapaGoogle {
  getCenter(): LatLngGoogle | undefined;
  getZoom(): number | undefined;
  setCenter(c: { lat: number; lng: number }): void;
  setZoom(z: number): void;
  panTo(c: { lat: number; lng: number }): void;
  addListener(evento: string, fn: () => void): { remove(): void };
}

export interface OpcoesMapaGoogle {
  center: { lat: number; lng: number };
  zoom: number;
  gestureHandling?: "greedy" | "cooperative" | "none" | "auto";
  clickableIcons?: boolean;
  disableDefaultUI?: boolean;
  zoomControl?: boolean;
  mapTypeControl?: boolean;
  streetViewControl?: boolean;
  fullscreenControl?: boolean;
  keyboardShortcuts?: boolean;
  zoomControlOptions?: { position?: number };
}

export interface MarcadorGoogle {
  setMap(mapa: MapaGoogle | null): void;
}

export interface OpcoesMarcadorGoogle {
  map: MapaGoogle;
  position: { lat: number; lng: number };
  title?: string;
  clickable?: boolean;
  icon?: { path: number; scale: number; fillColor: string; fillOpacity: number; strokeColor: string; strokeWeight: number };
}

export interface BibliotecaMapsGoogle {
  Map: new (elemento: HTMLElement, opcoes: OpcoesMapaGoogle) => MapaGoogle;
  /** Marcador clássico (não pede Map ID, ao contrário do AdvancedMarkerElement). */
  Marker: new (opcoes: OpcoesMarcadorGoogle) => MarcadorGoogle;
  /** Posições dos controles (google.maps.ControlPosition). */
  ControlPosition: Record<"RIGHT_TOP" | "RIGHT_BOTTOM" | "LEFT_TOP" | "LEFT_BOTTOM", number>;
  /** Formas prontas de ícone (google.maps.SymbolPath). */
  SymbolPath: Record<"CIRCLE", number>;
}

interface GoogleMapsGlobal {
  maps?: {
    importLibrary?(nome: "maps" | "marker"): Promise<Partial<BibliotecaMapsGoogle>>;
    ControlPosition?: BibliotecaMapsGoogle["ControlPosition"];
    SymbolPath?: BibliotecaMapsGoogle["SymbolPath"];
  };
}

const CALLBACK_MAPS = "__servicosMapsPronto";
const URL_MAPS = "https://maps.googleapis.com/maps/api/js";
let carregandoMaps: { chave: string; promessa: Promise<BibliotecaMapsGoogle> } | null = null;
const avisosFalhaChave = new Set<() => void>();
let chaveRecusada = false;

function googleGlobal(): GoogleMapsGlobal | undefined {
  return (window as unknown as { google?: GoogleMapsGlobal }).google;
}

/**
 * Carrega a Maps JavaScript API uma vez por chave e devolve a biblioteca "maps".
 * Rejeita com mensagem em português se o script não carregar (rede, bloqueador) ou se a chave já foi recusada.
 */
export function carregarGoogleMaps(chave: string): Promise<BibliotecaMapsGoogle> {
  if (chaveRecusada) return Promise.reject(new Error("A chave do Google Maps foi recusada."));
  if (carregandoMaps?.chave === chave) return carregandoMaps.promessa;
  const promessa = new Promise<BibliotecaMapsGoogle>((resolve, reject) => {
    const falhar = () => {
      carregandoMaps = null;
      document.querySelector(`script[src^="${URL_MAPS}"]`)?.remove();
      delete (window as any)[CALLBACK_MAPS];
      reject(new Error("Não foi possível carregar o mapa do Google."));
    };
    const importar = () => {
      const importLibrary = googleGlobal()?.maps?.importLibrary;
      if (!importLibrary) return falhar();
      Promise.all([importLibrary("maps"), importLibrary("marker")]).then(([{ Map }, { Marker }]) => {
        const { ControlPosition, SymbolPath } = googleGlobal()?.maps ?? {};
        return Map && Marker && ControlPosition && SymbolPath ? resolve({ Map, Marker, ControlPosition, SymbolPath }) : falhar();
      }, falhar);
    };
    if (googleGlobal()?.maps?.importLibrary) return importar();
    // O Google chama esta função quando a chave é inválida, sem domínio autorizado ou sem a API ativada.
    (window as any).gm_authFailure = () => {
      chaveRecusada = true;
      avisosFalhaChave.forEach((fn) => fn());
    };
    (window as any)[CALLBACK_MAPS] = importar;
    const params = new URLSearchParams({ key: chave, loading: "async", callback: CALLBACK_MAPS, language: "pt-BR", region: "BR", v: "weekly" });
    const script = document.createElement("script");
    script.src = `${URL_MAPS}?${params}`;
    script.async = true;
    script.onerror = falhar;
    document.head.appendChild(script);
  });
  carregandoMaps = { chave, promessa };
  return promessa;
}

/** Avisa quando o Google recusar a chave (o mapa fica cinza com erro); devolve a função que cancela o aviso. */
export function aoRecusarChaveGoogleMaps(fn: () => void): () => void {
  avisosFalhaChave.add(fn);
  return () => avisosFalhaChave.delete(fn);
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
