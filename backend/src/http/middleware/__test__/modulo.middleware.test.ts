// Os módulos importam SDKs ESM (Vonage) que o Jest não transforma; só precisamos do configure().
jest.mock("@vonage/server-sdk", () => ({ Vonage: class {} }));
jest.mock("@vonage/messages", () => ({}));

import { validarModulos } from "src/@modules/empresa/modulos/modulos";
import {
  exigirModulo,
  ModuloAdminMiddleware,
  ModuloBiMiddleware,
  ModuloFinanceiroMiddleware,
  ModuloIgrejaMiddleware,
  ModuloImoveisMiddleware,
  ModuloServicosMiddleware,
} from "src/http/middleware/modulo.middleware";
import { ApriscoModule } from "src/http/aprisco/aprisco.module";
import { MembresiaModule } from "src/http/membresia/membresia.module";
import { BiModule } from "src/http/bi/bi.module";
import { FinanceiroModule } from "src/http/financeiro/financeiro.module";
import { ContasBancariasController } from "src/http/financeiro/contasBancarias.controller";
import { CobrancasController } from "src/http/financeiro/cobrancas.controller";
import { PagamentosController } from "src/http/financeiro/pagamentos.controller";
import { CartaoCreditoController } from "src/http/financeiro/cartaoCredito.controller";
import { PortalEventosModule } from "src/http/portalEventos/portalEventos.module";
import { NotificacaoModule } from "src/http/notificacao/notificacao.module";
import { UsuarioModule } from "src/http/usuario/usuario.module";
import { EmpresaModule } from "src/http/empresa/empresa.module";
import { AuthModule } from "src/http/auth/auth.module";
import { PublicModule } from "src/http/public/public.module";
import { ApriscoController } from "src/http/aprisco/aprisco.controller";
import { MembresiaController } from "src/http/membresia/membresia.controller";
import { BiController } from "src/http/bi/bi.controller";
import { ImoveisModule } from "src/http/imoveis/imoveis.module";
import { PessoasController } from "src/http/imoveis/pessoas.controller";
import { ImoveisController } from "src/http/imoveis/imoveis.controller";
import { ContratosController } from "src/http/imoveis/contratos.controller";
import { PainelController } from "src/http/imoveis/painel.controller";
import { ContasController } from "src/http/imoveis/contas.controller";
import { DocumentosController } from "src/http/imoveis/documentos.controller";
import { AlugueisController } from "src/http/imoveis/alugueis.controller";
import { JwtAuthMiddleware } from "src/http/middleware/jwtAuth.middleware";
import { AdminMiddleware, InternoMiddleware } from "src/http/middleware/perfil.middleware";
import { AdminModule } from "src/http/admin/admin.module";
import { AdminEmpresaController } from "src/http/admin/adminEmpresa.controller";

const fakeCache = () => {
  const store: Record<string, any> = {};
  return {
    store,
    saveObject: jest.fn(async (k: string, o: any) => {
      store[k] = o;
    }),
    findKey: jest.fn(async (k: string) => store[k] ?? null),
    deleteKey: jest.fn(),
    incrementar: jest.fn(),
  };
};

describe("exigirModulo", () => {
  test("bloqueia empresa sem o módulo", async () => {
    const repo = { listarModulos: jest.fn().mockResolvedValue(["imoveis"]) };
    const promise = exigirModulo(repo, undefined, "c1", "igreja");
    await expect(promise).rejects.toThrow("Módulo não habilitado para esta empresa");
    await expect(promise).rejects.toMatchObject({ statusCode: 403 });
  });

  test("módulo admin: libera com admin e bloqueia sem", async () => {
    await expect(exigirModulo({ listarModulos: jest.fn().mockResolvedValue(["admin"]) }, undefined, "c1", "admin")).resolves.toBeUndefined();
    const promise = exigirModulo({ listarModulos: jest.fn().mockResolvedValue(["igreja"]) }, undefined, "c1", "admin");
    await expect(promise).rejects.toMatchObject({ statusCode: 403 });
  });

  test("servicos libera empresa com servicos", async () => {
    const repo = { listarModulos: jest.fn().mockResolvedValue(["servicos"]) };
    await expect(exigirModulo(repo, undefined, "c1", "servicos")).resolves.toBeUndefined();
  });

  test("servicos bloqueia empresa só com imoveis", async () => {
    const repo = { listarModulos: jest.fn().mockResolvedValue(["imoveis"]) };
    const promise = exigirModulo(repo, undefined, "c1", "servicos");
    await expect(promise).rejects.toThrow("Módulo não habilitado para esta empresa");
    await expect(promise).rejects.toMatchObject({ statusCode: 403 });
  });

  test("libera empresa com o módulo", async () => {
    const repo = { listarModulos: jest.fn().mockResolvedValue(["igreja"]) };
    await expect(exigirModulo(repo, undefined, "c1", "igreja")).resolves.toBeUndefined();
  });

  test("usa o cache na segunda chamada", async () => {
    const repo = { listarModulos: jest.fn().mockResolvedValue(["igreja", "imoveis"]) };
    const cache = fakeCache();
    await exigirModulo(repo, cache, "c1", "igreja");
    await exigirModulo(repo, cache, "c1", "imoveis");
    expect(repo.listarModulos).toHaveBeenCalledTimes(1);
    expect(cache.saveObject).toHaveBeenCalledWith("modulos:c1", expect.anything(), 300);
  });

  test("funciona sem cache", async () => {
    const repo = { listarModulos: jest.fn().mockResolvedValue(["igreja"]) };
    await exigirModulo(repo, undefined, "c1", "igreja");
    await exigirModulo(repo, undefined, "c1", "igreja");
    expect(repo.listarModulos).toHaveBeenCalledTimes(2);
  });

  test("erro no cache consulta direto", async () => {
    const repo = { listarModulos: jest.fn().mockResolvedValue(["igreja"]) };
    const cache = {
      saveObject: jest.fn().mockRejectedValue(new Error("x")),
      findKey: jest.fn().mockRejectedValue(new Error("x")),
      deleteKey: jest.fn(),
      incrementar: jest.fn(),
    };
    await expect(exigirModulo(repo, cache, "c1", "igreja")).resolves.toBeUndefined();
  });

  test("companyUuid ausente retorna 403", async () => {
    const repo = { listarModulos: jest.fn() };
    await expect(exigirModulo(repo, undefined, "", "igreja")).rejects.toMatchObject({ statusCode: 403 });
    expect(repo.listarModulos).not.toHaveBeenCalled();
  });
});

describe("validarModulos", () => {
  test("aceita servicos", () => {
    expect(validarModulos(["servicos"])).toEqual(["servicos"]);
  });
});

describe("middlewares de módulo", () => {
  const hubCom = (modulos: string[]) =>
    ({ cache: undefined, database: { query: jest.fn().mockResolvedValue(modulos.map((modulo) => ({ modulo }))) } }) as any;

  test("bloqueia sem chamar next", async () => {
    const next = jest.fn();
    await expect(new ModuloIgrejaMiddleware(hubCom(["imoveis"])).use({ companyUuid: "c1" }, {}, next)).rejects.toMatchObject({ statusCode: 403 });
    expect(next).not.toHaveBeenCalled();
  });

  test("libera chamando next uma vez", async () => {
    const next = jest.fn();
    await new ModuloImoveisMiddleware(hubCom(["imoveis"])).use({ companyUuid: "c1" }, {}, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  test.each([[["igreja"]], [["imoveis"]], [["servicos"]], [["admin"]], [["igreja", "imoveis"]]])("BI: libera empresa com %j", async (modulos) => {
    const next = jest.fn();
    await new ModuloBiMiddleware(hubCom(modulos)).use({ companyUuid: "c1" }, {}, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  test.each([[["igreja"]], [["imoveis"]]])("Financeiro: libera empresa com %j", async (modulos) => {
    const next = jest.fn();
    await new ModuloFinanceiroMiddleware(hubCom(modulos)).use({ companyUuid: "c1" }, {}, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  test("Financeiro: bloqueia empresa só com admin", async () => {
    const next = jest.fn();
    await expect(new ModuloFinanceiroMiddleware(hubCom(["admin"])).use({ companyUuid: "c1" }, {}, next)).rejects.toMatchObject({ statusCode: 403 });
    expect(next).not.toHaveBeenCalled();
  });

  test("Servicos: libera empresa com servicos e bloqueia só com imoveis", async () => {
    const next = jest.fn();
    await new ModuloServicosMiddleware(hubCom(["servicos"])).use({ companyUuid: "c1" }, {}, next);
    expect(next).toHaveBeenCalledTimes(1);
    await expect(new ModuloServicosMiddleware(hubCom(["imoveis"])).use({ companyUuid: "c1" }, {}, jest.fn())).rejects.toMatchObject({ statusCode: 403 });
  });

  test("BI: bloqueia empresa sem nenhum módulo", async () => {
    const next = jest.fn();
    await expect(new ModuloBiMiddleware(hubCom([])).use({ companyUuid: "c1" }, {}, next)).rejects.toMatchObject({ statusCode: 403 });
    expect(next).not.toHaveBeenCalled();
  });
});

describe("matriz de rotas", () => {
  const configurar = (modulo: any) => {
    const aplicados: { middlewares: any[]; rotas: any[] }[] = [];
    const consumer: any = {
      apply: (...middlewares: any[]) => ({
        forRoutes: (...rotas: any[]) => {
          aplicados.push({ middlewares, rotas });
          return consumer;
        },
      }),
    };
    new modulo().configure(consumer);
    return aplicados;
  };
  const protegido = (modulo: any, controller: any) => {
    const entrada = configurar(modulo).find((a) => a.rotas.includes(controller));
    return !!entrada && entrada.middlewares.includes(ModuloIgrejaMiddleware);
  };

  const nomes = (modulo: any) => configurar(modulo).flatMap((a) => a.rotas.map((r) => (typeof r === "string" ? r : r.name)));

  test.each([
    ["ApriscoController", ApriscoModule, ApriscoController],
    ["MembresiaController", MembresiaModule, MembresiaController],
  ])("%s exige módulo igreja, depois de JwtAuth", (_n, modulo, controller) => {
    expect(protegido(modulo, controller)).toBe(true);
  });

  test("financeiro: contas, cobranças e pagamentos só para admin com igreja ou imóveis; cartão continua igreja", () => {
    const aplicados = configurar(FinanceiroModule);
    const de = (controller: any) => aplicados.find((a) => a.rotas.includes(controller))?.middlewares;
    for (const controller of [ContasBancariasController, CobrancasController, PagamentosController]) {
      expect(de(controller)).toEqual([JwtAuthMiddleware, AdminMiddleware, ModuloFinanceiroMiddleware]);
    }
    expect(de(CartaoCreditoController)).toEqual([JwtAuthMiddleware, ModuloIgrejaMiddleware]);
  });

  test("financeiro e portalEventos: todas as rotas exigem módulo", () => {
    for (const modulo of [FinanceiroModule, PortalEventosModule]) {
      const aplicados = configurar(modulo);
      expect(aplicados.length).toBeGreaterThan(0);
      for (const a of aplicados) expect(a.middlewares.some((m) => [ModuloIgrejaMiddleware, ModuloFinanceiroMiddleware].includes(m))).toBe(true);
    }
    expect(nomes(FinanceiroModule)).toEqual(
      expect.arrayContaining(["ContasBancariasController", "CobrancasController", "PagamentosController", "CartaoCreditoController"]),
    );
    expect(nomes(PortalEventosModule)).toEqual(
      expect.arrayContaining(["PublicoController", "PedidosController", "EventosController", "LotesController"]),
    );
  });

  test("módulo igreja vem depois de Dominio/JwtAuth", () => {
    for (const modulo of [FinanceiroModule, PortalEventosModule, ApriscoModule, MembresiaModule]) {
      for (const a of configurar(modulo)) {
        const i = a.middlewares.findIndex((m) => [ModuloIgrejaMiddleware, ModuloFinanceiroMiddleware].includes(m));
        expect(i).toBeGreaterThan(0);
        expect(a.middlewares[i - 1].name).toMatch(/Middleware$/);
      }
    }
  });

  test.each([
    ["NotificacaoModule", NotificacaoModule],
    ["UsuarioModule", UsuarioModule],
    ["EmpresaModule", EmpresaModule],
    ["AuthModule", AuthModule],
    ["PublicModule", PublicModule],
  ])("%s não exige módulo", (_n, modulo) => {
    for (const a of configurar(modulo)) expect(a.middlewares).not.toContain(ModuloIgrejaMiddleware);
  });

  test("BiModule aplica JwtAuth, Interno e ModuloBi, nessa ordem, no BiController", () => {
    const aplicados = configurar(BiModule);
    expect(aplicados).toHaveLength(1);
    expect(aplicados[0].middlewares).toEqual([JwtAuthMiddleware, InternoMiddleware, ModuloBiMiddleware]);
    expect(aplicados[0].rotas).toEqual([BiController]);
  });

  test("ImoveisModule aplica JwtAuth, Interno e ModuloImoveis, nessa ordem, nos sete controllers", () => {
    const aplicados = configurar(ImoveisModule);
    expect(aplicados).toHaveLength(1);
    expect(aplicados[0].middlewares).toEqual([JwtAuthMiddleware, InternoMiddleware, ModuloImoveisMiddleware]);
    expect(aplicados[0].rotas).toEqual([
      PessoasController,
      ImoveisController,
      ContratosController,
      PainelController,
      ContasController,
      AlugueisController,
      DocumentosController,
    ]);
  });

  test("AdminModule aplica JwtAuth, Admin e ModuloAdmin, nessa ordem, no AdminEmpresaController", () => {
    const aplicados = configurar(AdminModule);
    expect(aplicados).toHaveLength(1);
    expect(aplicados[0].middlewares).toEqual([JwtAuthMiddleware, AdminMiddleware, ModuloAdminMiddleware]);
    expect(aplicados[0].rotas).toEqual([AdminEmpresaController]);
  });
});
