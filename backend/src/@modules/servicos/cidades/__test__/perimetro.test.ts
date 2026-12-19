import { pontoNoPoligono, pontoNosPoligonos, validarPoligonos } from "../perimetro";

const quadrado = [
  { latitude: -15.5, longitude: -56.2 },
  { latitude: -15.5, longitude: -56.0 },
  { latitude: -15.7, longitude: -56.0 },
  { latitude: -15.7, longitude: -56.2 },
];
// "L": o canto vazio (nordeste) fica dentro do contorno externo, mas fora do polígono.
const emL = [
  { latitude: 0, longitude: 0 },
  { latitude: 0, longitude: 2 },
  { latitude: 1, longitude: 2 },
  { latitude: 1, longitude: 1 },
  { latitude: 2, longitude: 1 },
  { latitude: 2, longitude: 0 },
];

describe("perímetro", () => {
  test("ponto dentro e fora de um quadrado", () => {
    expect(pontoNoPoligono({ latitude: -15.6, longitude: -56.1 }, quadrado)).toBe(true);
    expect(pontoNoPoligono({ latitude: -15.4, longitude: -56.1 }, quadrado)).toBe(false);
    expect(pontoNoPoligono({ latitude: -15.6, longitude: -55.9 }, quadrado)).toBe(false);
  });

  test("polígono côncavo: o recorte do L fica fora", () => {
    expect(pontoNoPoligono({ latitude: 0.5, longitude: 1.5 }, emL)).toBe(true);
    expect(pontoNoPoligono({ latitude: 1.5, longitude: 0.5 }, emL)).toBe(true);
    expect(pontoNoPoligono({ latitude: 1.5, longitude: 1.5 }, emL)).toBe(false);
  });

  test("vários polígonos: basta estar em um", () => {
    expect(pontoNosPoligonos({ latitude: 1.5, longitude: 0.5 }, [quadrado, emL])).toBe(true);
    expect(pontoNosPoligonos({ latitude: 50, longitude: 50 }, [quadrado, emL])).toBe(false);
    expect(pontoNosPoligonos({ latitude: 0, longitude: 0 }, [])).toBe(false);
  });

  test("validação: 3+ pontos, números nos limites, 6 casas; lista vazia vale", () => {
    expect(validarPoligonos([])).toEqual([]);
    expect(validarPoligonos([[{ latitude: 1.12345678, longitude: 2 }, { latitude: 3, longitude: 4 }, { latitude: 5, longitude: 6 }]])[0][0]).toEqual({
      latitude: 1.123457,
      longitude: 2,
    });
    expect(() => validarPoligonos([[{ latitude: 1, longitude: 2 }, { latitude: 3, longitude: 4 }]])).toThrow("Cada perímetro precisa de pelo menos 3 pontos");
    expect(() => validarPoligonos([[{ latitude: 91, longitude: 0 }, { latitude: 0, longitude: 0 }, { latitude: 1, longitude: 1 }]])).toThrow("Perímetro inválido");
    expect(() => validarPoligonos([[{ latitude: "1", longitude: 0 }, { latitude: 0, longitude: 0 }, { latitude: 1, longitude: 1 }]])).toThrow("Perímetro inválido");
    expect(() => validarPoligonos("x")).toThrow("Perímetro inválido");
  });
});
