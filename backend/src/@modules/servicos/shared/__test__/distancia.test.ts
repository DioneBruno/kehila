import { distanciaKm } from "../distancia";

describe("distanciaKm (linha reta)", () => {
  test("mesmo ponto → 0", () => {
    expect(distanciaKm({ latitude: -15.6, longitude: -56.1 }, { latitude: -15.6, longitude: -56.1 })).toBe(0);
  });

  test("Praça da Sé (SP) → Cristo Redentor (RJ) ≈ 357 km, simétrica", () => {
    const se = { latitude: -23.55052, longitude: -46.633308 };
    const cristo = { latitude: -22.951916, longitude: -43.210487 };
    expect(distanciaKm(se, cristo)).toBeCloseTo(357, -1);
    expect(distanciaKm(cristo, se)).toBe(distanciaKm(se, cristo));
  });

  test("um grau de latitude ≈ 111,2 km, arredondado em uma casa", () => {
    expect(distanciaKm({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBe(111.2);
  });
});
