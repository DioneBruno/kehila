import { ApiError } from "src/@modules/shared/apiError";
import {
  MSG_DONO_UNICO,
  MSG_INFORME_DONO,
  MSG_INFORME_NOME_DOCUMENTO,
  MSG_NOME_DOCUMENTO_LONGO,
  MSG_VALIDADE_INVALIDA,
  situacaoDocumento,
  somarDias,
  validarDadosDocumento,
} from "../documento.entity";
import { MSG_CONTRATO_NAO_ENCONTRADO, MSG_IMOVEL_NAO_ENCONTRADO } from "../../contratos/contrato.entity";

const IMOVEL = "11111111-1111-4111-8111-111111111111";
const PESSOA = "22222222-2222-4222-8222-222222222222";
const CONTRATO = "33333333-3333-4333-8333-333333333333";

function erro(fn: () => unknown): ApiError {
  try {
    fn();
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("não lançou");
}

describe("validarDadosDocumento", () => {
  it("aceita imóvel com nome e sem validade", () => {
    const d = validarDadosDocumento({ imovelUuid: IMOVEL, nome: "  Matrícula  " });
    expect(d).toEqual({ imovelUuid: IMOVEL, pessoaUuid: null, contratoUuid: null, nome: "Matrícula", validade: null, observacoes: null });
  });
  it("aceita contrato", () => {
    expect(validarDadosDocumento({ contratoUuid: CONTRATO, nome: "Contrato assinado" })).toMatchObject({
      imovelUuid: null,
      pessoaUuid: null,
      contratoUuid: CONTRATO,
    });
  });
  it("contrato junto com imóvel ou pessoa -> MSG_DONO_UNICO", () => {
    expect(erro(() => validarDadosDocumento({ contratoUuid: CONTRATO, imovelUuid: IMOVEL, nome: "X" })).message).toBe(MSG_DONO_UNICO);
    expect(erro(() => validarDadosDocumento({ contratoUuid: CONTRATO, pessoaUuid: PESSOA, nome: "X" })).message).toBe(MSG_DONO_UNICO);
  });
  it("uuid de contrato malformado -> 404", () => {
    expect(erro(() => validarDadosDocumento({ contratoUuid: "abc", nome: "X" }))).toMatchObject({
      message: MSG_CONTRATO_NAO_ENCONTRADO,
      statusCode: 404,
    });
  });
  it("sem dono -> MSG_INFORME_DONO", () => {
    expect(erro(() => validarDadosDocumento({ nome: "X" })).message).toBe(MSG_INFORME_DONO);
  });
  it("imóvel e pessoa -> MSG_DONO_UNICO", () => {
    expect(erro(() => validarDadosDocumento({ imovelUuid: IMOVEL, pessoaUuid: PESSOA, nome: "X" })).message).toBe(MSG_DONO_UNICO);
  });
  it("nome '   ' -> MSG_INFORME_NOME_DOCUMENTO; 121 chars -> MSG_NOME_DOCUMENTO_LONGO; 120 ok", () => {
    expect(erro(() => validarDadosDocumento({ pessoaUuid: PESSOA, nome: "   " })).message).toBe(MSG_INFORME_NOME_DOCUMENTO);
    expect(erro(() => validarDadosDocumento({ pessoaUuid: PESSOA, nome: "a".repeat(121) })).message).toBe(MSG_NOME_DOCUMENTO_LONGO);
    expect(validarDadosDocumento({ pessoaUuid: PESSOA, nome: "a".repeat(120) }).nome).toHaveLength(120);
  });
  it("validade '2026-02-30' -> MSG_VALIDADE_INVALIDA; '' -> null", () => {
    expect(erro(() => validarDadosDocumento({ imovelUuid: IMOVEL, nome: "X", validade: "2026-02-30" })).message).toBe(MSG_VALIDADE_INVALIDA);
    expect(validarDadosDocumento({ imovelUuid: IMOVEL, nome: "X", validade: "" }).validade).toBeNull();
  });
  it("uuid de imóvel malformado -> 404", () => {
    const e = erro(() => validarDadosDocumento({ imovelUuid: "abc", nome: "X" }));
    expect(e.message).toBe(MSG_IMOVEL_NAO_ENCONTRADO);
    expect(e.statusCode).toBe(404);
  });
});

describe("situacaoDocumento (hoje 2026-11-30)", () => {
  const hoje = "2026-11-30";
  it("null -> sem_validade", () => expect(situacaoDocumento(null, hoje)).toBe("sem_validade"));
  it("2026-11-29 -> vencido", () => expect(situacaoDocumento("2026-11-29", hoje)).toBe("vencido"));
  it("2026-11-30 e 2026-12-29 -> vence_em_breve", () => {
    expect(situacaoDocumento("2026-11-30", hoje)).toBe("vence_em_breve");
    expect(situacaoDocumento("2026-12-29", hoje)).toBe("vence_em_breve");
  });
  it("2026-12-30 -> em_dia", () => expect(situacaoDocumento("2026-12-30", hoje)).toBe("em_dia"));
});

describe("somarDias", () => {
  it("atravessa mês e ano", () => {
    expect(somarDias("2026-11-30", 29)).toBe("2026-12-29");
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
  });
});
