import dataSource from "src/@infra/database/datasource";
import { criarServicosNasCategorias } from "../../__test__/arvore.fixture";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PessoaServico } from "../../pessoas/pessoas.repository";
import { DetalharPedidoPrestadorUsecase, ListarPedidosPrestadorUsecase, ListarTrabalhosPrestadorUsecase } from "../consultasPedido.usecases";
import { CriarPedidoUsecase } from "../criarPedido.usecase";
import { PedidosRepository } from "../pedidos.repository";

const id = (n: number) => `b0da0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const U = { cliente: id(11), ouro: id(12), prata: id(13), suspenso: id(14), outroCliente: id(15), outraEmp: id(16) };
const P = { cliente: id(21), ouro: id(22), prata: id(23), suspenso: id(24), outroCliente: id(25), outraEmp: id(26) };
const PR = { ouro: id(42), prata: id(43), suspenso: id(44), cliente: id(45), outraEmp: id(46) };
const PLANO = { ouro: id(61), prata: id(62), outraEmp: id(63) };
const CAT = id(71);
const CAT_B = id(72);
const SP = 3550308;

const cliente = (uuid = P.cliente) => ({ uuid }) as PessoaServico;

async function erro(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

async function limpar() {
  for (const t of ["servico_arquivos", "servico_conversas", "servico_avisos", "servico_pedidos", "servico_prestador_cidades", "servico_prestador_servicos", "servico_prestadores", "servico_planos", "servico_servicos", "servico_grupos", "servico_categorias", "servico_pessoas"]) {
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = ANY($1)`, [[A, B]]);
  }
}

let SERVICO: Record<string, string>;

describe("pedidos para o prestador", () => {
  const repo = new PedidosRepository(new ConnectionHub({ database: dataSource }));
  const criar = new CriarPedidoUsecase(repo);
  const listar = new ListarPedidosPrestadorUsecase(repo);
  const detalhar = new DetalharPedidoPrestadorUsecase(repo);
  const trabalhos = new ListarTrabalhosPrestadorUsecase(repo);

  /** Pedido criado há `minutos` minutos (created_at e liberar_em recuados juntos). */
  async function pedidoHa(minutos: number, extra: { descricao?: string } = {}) {
    const { uuid } = await criar.execute(A, cliente(), { servicoUuid: SERVICO[CAT], descricao: extra.descricao ?? "Preciso de ajuda", endereco: { bairro: "Centro", cidadeIbge: SP, logradouro: "Rua Secreta", numero: "123" } });
    await dataSource.query(`UPDATE servico_pedidos SET created_at = now() - $2 * interval '1 minute' WHERE uuid = $1`, [uuid, minutos]);
    await dataSource.query(`UPDATE servico_avisos a SET liberar_em = p.created_at + pl.atraso_aviso_minutos * interval '1 minute'
        FROM servico_pedidos p, servico_prestadores pr, servico_planos pl
       WHERE a.pedido_uuid = p.uuid AND p.uuid = $1 AND pr.uuid = a.prestador_uuid AND pl.uuid = pr.plano_uuid`, [uuid]);
    return uuid;
  }

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [u, t] of [[A, "test-serv-pp-a"], [B, "test-serv-pp-b"]]) {
      await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos PP', '00000000000000') ON CONFLICT DO NOTHING`, [u, t]);
    }
    await limpar();
    let n = 0;
    for (const u of Object.values(U)) {
      await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, 'Teste Servicos PP', $2) ON CONFLICT DO NOTHING`, [u, `9997900${String(++n).padStart(4, "0")}`]);
    }
  });

  beforeEach(async () => {
    await limpar();
    let n = 0;
    for (const [k, p] of Object.entries(P)) {
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', $4, $5)`, [p, k === "outraEmp" ? B : A, (U as any)[k], `Pessoa ${k}`, `9997900${String(++n).padStart(4, "0")}`]);
    }
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, ativa) VALUES ($1, $3, 'Cat PP', true), ($2, $4, 'Cat B', true)`, [CAT, CAT_B, A, B]);
    SERVICO = await criarServicosNasCategorias([CAT, CAT_B]);
    await dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, atraso_aviso_minutos, ativo) VALUES ($1, $4, 'Ouro', 1, 0, true), ($2, $4, 'Prata', 2, 30, true), ($3, $5, 'Ouro B', 1, 0, true)`, [PLANO.ouro, PLANO.prata, PLANO.outraEmp, A, B]);
    const prestadores: [string, string, string, string, string, string][] = [
      [PR.ouro, P.ouro, A, PLANO.ouro, "aprovado", CAT],
      [PR.prata, P.prata, A, PLANO.prata, "aprovado", CAT],
      [PR.suspenso, P.suspenso, A, PLANO.ouro, "aprovado", CAT],
      [PR.cliente, P.cliente, A, PLANO.ouro, "aprovado", CAT],
      [PR.outraEmp, P.outraEmp, B, PLANO.outraEmp, "aprovado", CAT_B],
    ];
    for (const [pr, pessoa, c, plano, status, cat] of prestadores) {
      await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, plano_uuid) VALUES ($1, $2, $3, $4, $5)`, [pr, c, pessoa, status, plano]);
      await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES (gen_random_uuid(), $1, $2, $3)`, [c, pr, SERVICO[cat]]);
      await dataSource.query(`INSERT INTO servico_prestador_cidades (uuid, company_uuid, prestador_uuid, cidade_ibge, cidade, uf) VALUES (gen_random_uuid(), $1, $2, $3, 'São Paulo', 'SP')`, [c, pr, String(SP)]);
    }
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [Object.values(U)]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  test("plano de 30 min: não vê aos 29 min (lista e detalhe), vê aos 30", async () => {
    const aos29 = await pedidoHa(29);
    expect(await listar.execute(A, P.prata)).toEqual([]);
    expect(await erro(() => detalhar.execute(A, P.prata, aos29))).toEqual({ status: 404, message: "Pedido não encontrado" });

    const aos30 = await pedidoHa(30);
    const lista = await listar.execute(A, P.prata);
    expect(lista.map((p: any) => p.uuid)).toEqual([aos30]);
    expect((await detalhar.execute(A, P.prata, aos30)).uuid).toBe(aos30);
  });

  test("plano ouro vê na hora; mais recentes primeiro; traz categoria, bairro, cidade e mídias", async () => {
    const velho = await pedidoHa(10);
    const novo = await pedidoHa(0);
    await dataSource.query(`INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, dono_uuid, midia, path, confirmado, enviado_por_pessoa_uuid)
      VALUES (gen_random_uuid(), $1, 'pedido', $2, 'foto', 'a', true, $3), (gen_random_uuid(), $1, 'pedido', $2, 'foto', 'b', true, $3), (gen_random_uuid(), $1, 'pedido', $2, 'audio', 'c', true, $3)`, [A, novo, P.cliente]);
    const lista = await listar.execute(A, P.ouro);
    expect(lista.map((p: any) => p.uuid)).toEqual([novo, velho]);
    expect(lista[0]).toMatchObject({ categoria: "Cat PP", servico: "Servico", bairro: "Centro", cidade: "São Paulo", midias: { fotos: 2, videos: 0, audios: 1 }, jaConversando: false });
  });

  test("pedido com trajeto: antes de contratar, lista e detalhe mostram só km e cidade de chegada, sem o ponto", async () => {
    const uuid = await pedidoHa(0);
    await dataSource.query(
      `UPDATE servico_pedidos SET destino_latitude = -22.123456, destino_longitude = -43.654321, destino_cidade = 'Rio de Janeiro', destino_uf = 'RJ', distancia_km = 357.4 WHERE uuid = $1`,
      [uuid],
    );
    const esperado = { distanciaKm: 357.4, destino: { cidade: "Rio de Janeiro", uf: "RJ" } };
    expect((await listar.execute(A, P.ouro))[0].trajeto).toEqual(esperado);
    const d: any = await detalhar.execute(A, P.ouro, uuid);
    expect(d.trajeto).toEqual(esperado);
    expect(JSON.stringify(d)).not.toContain("22.123456");
  });

  test("detalhe mostra só bairro, cidade e uf, com os arquivos", async () => {
    const uuid = await pedidoHa(0);
    await dataSource.query(`INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, dono_uuid, midia, path, confirmado, enviado_por_pessoa_uuid) VALUES ($4, $1, 'pedido', $2, 'foto', 'a', true, $3)`, [A, uuid, P.cliente, id(900)]);
    const d: any = await detalhar.execute(A, P.ouro, uuid);
    expect(d).toMatchObject({ bairro: "Centro", cidade: "São Paulo", uf: "SP", arquivos: [{ uuid: id(900), midia: "foto" }] });
    const texto = JSON.stringify(d);
    expect(texto).not.toContain("Rua Secreta");
    expect(Object.keys(d).sort()).toEqual(["arquivos", "bairro", "categoria", "cidade", "criadoEm", "descricao", "jaConversando", "quando", "servico", "titulo", "trajeto", "uf", "uuid"]);
    expect(texto).not.toContain("telefone");
    expect(d.trajeto).toBeNull();
  });

  test("jaConversando aparece na lista e no detalhe", async () => {
    const uuid = await pedidoHa(0);
    await dataSource.query(`INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid, status) VALUES ($1, $2, $3, $4, 'ativa')`, [id(901), A, uuid, PR.ouro]);
    expect((await listar.execute(A, P.ouro))[0].jaConversando).toBe(true);
    expect((await detalhar.execute(A, P.ouro, uuid)).jaConversando).toBe(true);
    await expect(listar.execute(A, P.prata)).resolves.toEqual([]);
  });

  test("o próprio cliente-prestador nunca vê o pedido", async () => {
    const uuid = await pedidoHa(60);
    expect(await listar.execute(A, P.cliente)).toEqual([]);
    expect(await erro(() => detalhar.execute(A, P.cliente, uuid))).toMatchObject({ status: 404 });
    // mesmo que exista um aviso (dado inconsistente), a regra segura
    await dataSource.query(`INSERT INTO servico_avisos (uuid, company_uuid, pedido_uuid, prestador_uuid, liberar_em) VALUES (gen_random_uuid(), $1, $2, $3, now() - interval '1 hour')`, [A, uuid, PR.cliente]);
    expect(await listar.execute(A, P.cliente)).toEqual([]);
  });

  test("prestador suspenso, pedido fechado, outra empresa e quem não é prestador não veem", async () => {
    const uuid = await pedidoHa(60);
    await dataSource.query(`UPDATE servico_prestadores SET status = 'suspenso' WHERE uuid = $1`, [PR.suspenso]);
    expect(await listar.execute(A, P.suspenso)).toEqual([]);
    expect(await erro(() => detalhar.execute(A, P.suspenso, uuid))).toMatchObject({ status: 404 });
    expect(await listar.execute(A, P.outroCliente)).toEqual([]);
    expect(await listar.execute(B, P.ouro)).toEqual([]);
    expect(await erro(() => detalhar.execute(B, P.outraEmp, uuid))).toMatchObject({ status: 404 });

    await dataSource.query(`UPDATE servico_pedidos SET status = 'cancelado' WHERE uuid = $1`, [uuid]);
    expect(await listar.execute(A, P.ouro)).toEqual([]);
    expect(await erro(() => detalhar.execute(A, P.ouro, uuid))).toMatchObject({ status: 404 });
  });

  test("trabalhos: só os contratados do prestador, com endereço completo e telefone do cliente", async () => {
    const contratado = await pedidoHa(0);
    const naoRealizado = await pedidoHa(0);
    const aberto = await pedidoHa(0);
    const deOutro = await pedidoHa(0);
    await dataSource.query(`UPDATE servico_pedidos SET status = 'contratado', prestador_contratado_uuid = $2, contratado_em = now() WHERE uuid = $1`, [contratado, PR.ouro]);
    await dataSource.query(`UPDATE servico_pedidos SET status = 'nao_realizado', prestador_contratado_uuid = $2, contratado_em = now() - interval '8 day' WHERE uuid = $1`, [naoRealizado, PR.ouro]);
    await dataSource.query(`UPDATE servico_pedidos SET status = 'contratado', prestador_contratado_uuid = $2, contratado_em = now() WHERE uuid = $1`, [deOutro, PR.prata]);

    const lista: any[] = await trabalhos.execute(A, P.ouro);
    expect(lista.map((t) => t.uuid).sort()).toEqual([contratado, naoRealizado].sort());
    expect(lista.find((t) => t.uuid === contratado)).toMatchObject({
      status: "contratado",
      endereco: { logradouro: "Rua Secreta", numero: "123", bairro: "Centro", latitude: null, longitude: null },
      cliente: { nome: "Pessoa cliente", telefone: expect.stringMatching(/^\d{10,11}$/), email: null },
    });
    expect(lista.map((t) => t.uuid)).not.toContain(aberto);
    expect(await trabalhos.execute(A, P.suspenso)).toEqual([]);
  });
});
