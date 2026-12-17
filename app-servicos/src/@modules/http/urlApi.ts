/** URL da API: `window.__env` (gerado em runtime pelo container) e, em dev, a variável URL_API. */
export function urlApi(): string {
  const runtime = (window as any).__env?.URL_API as string | undefined;
  return (runtime || process.env.URL_API || "http://localhost:3007").replace(/\/+$/, "");
}
