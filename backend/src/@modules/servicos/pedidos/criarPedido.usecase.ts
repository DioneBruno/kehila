import { ApiError } from "src/@modules/shared/apiError";
import { Cidade, cidadePorIbge } from "../cidades/cidades";
import { Ponto } from "../cidades/perimetro";
import { PessoaServico } from "../pessoas/pessoas.repository";
import { distanciaKm } from "../shared/distancia";
import { PedidosRepository, TrajetoPedido } from "./pedidos.repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const opcional = (v: unknown, max: number, mensagem: string): string | null => {
  const t = texto(v);
  if (t.length > max) throw new ApiError(mensagem, 400);
  return t || null;
};

export const MSG_FORA_DA_AREA = "O local marcado fica fora da área atendida";
export const MSG_FORA_DA_AREA_PARTIDA = "O local de partida fica fora da área atendida";
export const MSG_SEM_PARTIDA = "Marque o local de partida no mapa";
export const MSG_SEM_CHEGADA = "Marque o local de chegada no mapa";
export const MSG_SEM_MIDIA = "Este serviço não aceita áudio, fotos ou vídeos";
export const MSG_SEM_DESCRICAO = "Descreva o que você precisa";

export type LocalizadorDeCidade = { execute(companyUuid: string, ponto: Ponto): Promise<Cidade | null> };

export class CriarPedidoUsecase {
  constructor(
    private readonly repository: PedidosRepository,
    /** Acha a cidade atendida cujo perímetro contém o ponto; sem ele, pedido com coordenadas fica fora da área. */
    private readonly localizarCidade?: LocalizadorDeCidade,
  ) {}

  async execute(companyUuid: string, cliente: PessoaServico, body: any): Promise<{ uuid: string }> {
    const servicoUuid = texto(body?.servicoUuid).toLowerCase();
    const servico = UUID.test(servicoUuid) ? await this.repository.servicoVisivel(companyUuid, servicoUuid) : null;
    if (!servico) throw new ApiError("Serviço inválido", 400);

    const titulo = opcional(body.titulo, 120, "Título muito longo") ?? servico.nome;
    const descricao = opcional(body.descricao, 5000, "Descrição muito longa");
    const quando = opcional(body.quando, 60, "Informe o quando em até 60 caracteres");

    const e = body.endereco ?? {};
    const { latitude, longitude } = coordenadasValidas(e.latitude, e.longitude);
    // Com o local marcado, a cidade vem do perímetro cadastrado no painel e o bairro é opcional;
    // sem ele, cidade e bairro são obrigatórios.
    const comLocal = latitude !== null && longitude !== null;
    // Com trajeto, o local do pedido é a partida: marcado no mapa, dentro da área (a cidade dele decide quem é avisado).
    if (servico.pedeTrajeto && !comLocal) throw new ApiError(MSG_SEM_PARTIDA, 400);
    let cidade: Cidade | null;
    if (comLocal) {
      cidade = (await this.localizarCidade?.execute(companyUuid, { latitude, longitude })) ?? null;
      if (!cidade) throw new ApiError(servico.pedeTrajeto ? MSG_FORA_DA_AREA_PARTIDA : MSG_FORA_DA_AREA, 400);
    } else {
      cidade = Number.isInteger(Number(e.cidadeIbge)) && String(e.cidadeIbge).trim() !== "" ? cidadePorIbge(Number(e.cidadeIbge)) : null;
      if (!cidade) throw new ApiError("Cidade inválida", 400);
    }
    const bairro = texto(e.bairro) || null;
    if (!bairro && !comLocal) throw new ApiError("Informe o bairro", 400);
    if (bairro && bairro.length > 80) throw new ApiError("Bairro muito longo", 400);
    const cep = texto(e.cep).replace(/\D/g, "");
    if (cep && cep.length !== 8) throw new ApiError("CEP inválido", 400);

    if (body.arquivosUuids !== undefined && !Array.isArray(body.arquivosUuids)) throw new ApiError(MSG_ARQUIVO, 400);
    const ids: unknown[] = body.arquivosUuids ?? [];
    if (ids.some((id) => typeof id !== "string" || !UUID.test(id))) throw new ApiError(MSG_ARQUIVO, 400);
    const arquivosUuids = [...new Set((ids as string[]).map((id) => id.toLowerCase()))];
    if (!servico.aceitaMidia && arquivosUuids.length) throw new ApiError(MSG_SEM_MIDIA, 400);

    // Chegada só em serviço com trajeto (num serviço sem trajeto, o que vier é ignorado); pode ficar fora da área.
    let trajeto: TrajetoPedido | null = null;
    if (servico.pedeTrajeto) {
      const d = body.destino ?? {};
      const destino = coordenadasValidas(d.latitude, d.longitude);
      if (destino.latitude === null || destino.longitude === null) throw new ApiError(MSG_SEM_CHEGADA, 400);
      const ponto = { latitude: destino.latitude, longitude: destino.longitude };
      const cidadeDestino = (await this.localizarCidade?.execute(companyUuid, ponto)) ?? null;
      trajeto = {
        destino: { ...ponto, cidade: cidadeDestino?.nome ?? null, uf: cidadeDestino?.uf ?? null },
        distanciaKm: distanciaKm({ latitude: latitude!, longitude: longitude! }, ponto),
      };
    }

    // O trajeto já diz o que é o pedido; sem ele, precisa de texto (ou de mídia, se o serviço aceita).
    if (!trajeto && !descricao) {
      if (!servico.aceitaMidia) throw new ApiError(MSG_SEM_DESCRICAO, 400);
      if (!arquivosUuids.length) throw new ApiError("Conte o que precisa por texto, áudio ou foto", 400);
    }

    const uuid = await this.repository.criar({
      companyUuid,
      clienteUuid: cliente.uuid,
      servicoUuid,
      categoriaUuid: servico.categoriaUuid,
      titulo,
      descricao,
      quando,
      endereco: {
        cep: cep || null,
        logradouro: opcional(e.logradouro, 150, "Logradouro muito longo"),
        numero: opcional(e.numero, 20, "Número muito longo"),
        complemento: opcional(e.complemento, 80, "Complemento muito longo"),
        bairro,
        cidade: cidade.nome,
        uf: cidade.uf,
        cidadeIbge: String(cidade.ibge),
        latitude,
        longitude,
      },
      arquivosUuids,
      trajeto,
    });
    return { uuid };
  }
}

const MSG_ARQUIVO = "Arquivo inválido";
export const MSG_COORDENADAS = "Localização inválida";

const vazio = (v: unknown) => v === undefined || v === null || v === "";

/** Latitude e longitude opcionais: as duas ou nenhuma, números nos limites, guardadas com 6 casas (~10 cm). */
export function coordenadasValidas(lat: unknown, lng: unknown): { latitude: number | null; longitude: number | null } {
  if (vazio(lat) && vazio(lng)) return { latitude: null, longitude: null };
  const latitude = typeof lat === "string" ? Number(lat.trim().replace(",", ".")) : lat;
  const longitude = typeof lng === "string" ? Number(lng.trim().replace(",", ".")) : lng;
  if (typeof latitude !== "number" || typeof longitude !== "number" || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new ApiError(MSG_COORDENADAS, 400);
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) throw new ApiError(MSG_COORDENADAS, 400);
  const seis = (n: number) => Math.round(n * 1e6) / 1e6;
  return { latitude: seis(latitude), longitude: seis(longitude) };
}
