import { PedidoStatus } from "../../shared/servicos.tipos";
import { AcaoPedido, PedidoEntity } from "../pedido.entity";

const DIA = 24 * 60 * 60 * 1000;
const AGORA = new Date("2026-12-17T12:00:00Z");

const pedido = (status: PedidoStatus, contratadoEm: Date | null = null) => new PedidoEntity(status, contratadoEm);

function erro(fn: () => unknown): { status: number; message: string } | null {
  try {
    fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

describe("PedidoEntity.transicionar", () => {
  test.each<[PedidoStatus, AcaoPedido, PedidoStatus]>([
    ["aberto", "contratar", "contratado"],
    ["aberto", "cancelar", "cancelado"],
    ["aberto", "expirar", "expirado"],
    ["contratado", "finalizar", "finalizado"],
    ["finalizado", "avaliar", "avaliado"],
  ])("%s + %s → %s", (de, acao, para) => {
    expect(pedido(de, AGORA).transicionar(acao, AGORA)).toBe(para);
  });

  test("contratado + nao_realizado em exatamente 7 dias → nao_realizado", () => {
    expect(pedido("contratado", new Date(AGORA.getTime() - 7 * DIA)).transicionar("nao_realizado", AGORA)).toBe("nao_realizado");
  });

  test("contratado + nao_realizado em 6 dias e 23 h → 409", () => {
    const contratadoEm = new Date(AGORA.getTime() - 7 * DIA + 60 * 60 * 1000);
    expect(erro(() => pedido("contratado", contratadoEm).transicionar("nao_realizado", AGORA))).toEqual({
      status: 409,
      message: "Só é possível informar após 7 dias da contratação",
    });
  });

  test.each<PedidoStatus>(["contratado", "finalizado", "avaliado", "cancelado", "nao_realizado", "expirado"])("contratar/cancelar em %s → 409 'não está mais aberto'", (status) => {
    for (const acao of ["contratar", "cancelar"] as AcaoPedido[]) {
      expect(erro(() => pedido(status, AGORA).transicionar(acao, AGORA))).toEqual({ status: 409, message: "Pedido não está mais aberto" });
    }
  });

  test.each<[PedidoStatus, AcaoPedido]>([
    ["aberto", "finalizar"],
    ["aberto", "avaliar"],
    ["aberto", "nao_realizado"],
    ["contratado", "avaliar"],
    ["contratado", "expirar"],
    ["finalizado", "finalizar"],
    ["finalizado", "nao_realizado"],
    ["finalizado", "expirar"],
    ["avaliado", "avaliar"],
    ["cancelado", "finalizar"],
    ["expirado", "expirar"],
    ["nao_realizado", "finalizar"],
  ])("%s + %s → 409 genérico", (status, acao) => {
    expect(erro(() => pedido(status, AGORA).transicionar(acao, AGORA))).toEqual({ status: 409, message: `Ação não permitida para pedido ${status}` });
  });
});
