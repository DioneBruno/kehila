import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { criarServicosNasCategorias } from "../../__test__/arvore.fixture";
import { AvaliacoesRepository } from "../../avaliacoes/avaliacoes.repository";
import { AvaliarPedidoUsecase } from "../../avaliacoes/avaliacoes.usecases";
import { OcorrenciasRepository } from "../../ocorrencias/ocorrencias.repository";
import { RegistrarNaoRealizadoUsecase } from "../../ocorrencias/ocorrencias.usecases";
import { PessoaServico } from "../../pessoas/pessoas.repository";
import { ContratarPrestadorUsecase, FinalizarServicoUsecase } from "../acoesPedido.usecases";
import { ContatoPedidoUsecase } from "../consultasPedido.usecases";
import { CriarPedidoUsecase } from "../criarPedido.usecase";
import { PedidosRepository } from "../pedidos.repository";
import { PainelPedidosRepository } from "../painelPedidos.repository";
import { PainelPedidosUsecase } from "../painelPedidos.usecases";
import { PainelOcorrenciasRepository } from "../../ocorrencias/ocorrencias.repository";
import { PainelOcorrenciasUsecase } from "../../ocorrencias/ocorrencias.usecases";
import { MSG_CELULAR_NECESSARIO } from "../../pessoas/confirmarCelular";

const id = (n: number) => `b0e10000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const U = { cliente: id(11), p1: id(12), p2: id(13), p3: id(14), outro: id(15) };
const P = { cliente: id(21), p1: id(22), p2: id(23), p3: id(24), outro: id(25) };
const PR = { p1: id(32), p2: id(33), p3: id(34) };
const CAT = id(41);
const PLANO = id(51);

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

async function limpar() {
  await dataSource.query(`UPDATE servico_pessoas SET foto_arquivo_uuid = NULL WHERE company_uuid = $1`, [A]);
  for (const t of ["servico_ocorrencias", "servico_avaliacoes", "servico_mensagens", "servico_conversas", "servico_avisos", "servico_pedidos", "servico_prestador_cidades", "servico_prestador_servicos", "servico_prestadores", "servico_planos", "servico_servicos", "servico_grupos", "servico_categorias", "servico_pessoas"]) {
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = $1`, [A]);
  }
}

let SERVICO: string;

describe("contratar, finalizar, avaliar, não realizado e contato", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const repo = new PedidosRepository(hub);
  const notificador = { emitirParaPessoa: jest.fn(), estaOnline: jest.fn(() => false) };
  const avisos = { avisar: jest.fn(async () => {}) };
  const criar = new CriarPedidoUsecase(repo);
  const contratar = new ContratarPrestadorUsecase(repo, notificador, avisos);
  const finalizar = new FinalizarServicoUsecase(repo, notificador, avisos);
  const contato = new ContatoPedidoUsecase(repo);
  const avaliar = new AvaliarPedidoUsecase(new AvaliacoesRepository(hub));
  const naoRealizado = new RegistrarNaoRealizadoUsecase(new OcorrenciasRepository(hub));
  const painelPedidos = new PainelPedidosUsecase(new PainelPedidosRepository(hub));
  const painelOcorrencias = new PainelOcorrenciasUsecase(new PainelOcorrenciasRepository(hub));
  const semTelefone = (pessoa: string) => dataSource.query(`UPDATE servico_pessoas SET telefone = NULL WHERE uuid = $1`, [pessoa]);
  const cliente = { uuid: P.cliente } as PessoaServico;

  let contador = 0;
  /** Pedido aberto do cliente, com conversa para cada prestador informado. */
  async function pedido(prestadores: string[] = [PR.p1, PR.p2]) {
    const { uuid } = await criar.execute(A, cliente, { servicoUuid: SERVICO, descricao: "Preciso", endereco: { bairro: "Centro", cidadeIbge: 3550308, logradouro: "Rua X", numero: "10", complemento: "ap 3" } });
    const conversas: Record<string, string> = {};
    for (const pr of prestadores) {
      conversas[pr] = id(900 + ++contador);
      await dataSource.query(`INSERT INTO servico_conversas (uuid, company_uuid, pedido_uuid, prestador_uuid, status) VALUES ($1, $2, $3, $4, 'ativa')`, [conversas[pr], A, uuid, pr]);
    }
    return { uuid, conversas };
  }
  const status = async (uuid: string) => (await dataSource.query(`SELECT status FROM servico_pedidos WHERE uuid = $1`, [uuid]))[0].status;
  const contratado = async (prestador = PR.p1) => {
    const p = await pedido();
    await contratar.execute(A, P.cliente, p.uuid, { prestadorUuid: prestador });
    return p;
  };
  const finalizado = async () => {
    const p = await contratado();
    await finalizar.execute(A, P.p1, p.uuid);
    return p;
  };

  beforeAll(async () => {
    await dataSource.initialize();
    await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, 'test-serv-contr', 'Empresa Teste Servicos Contratacao', '00000000000000') ON CONFLICT DO NOTHING`, [A]);
    let n = 0;
    for (const u of Object.values(U)) {
      await dataSource.query(`INSERT INTO auth_users (uuid, name, phone) VALUES ($1, 'Teste Servicos Contratacao', $2) ON CONFLICT DO NOTHING`, [u, `9997900${String(++n).padStart(4, "0")}`]);
    }
  });

  beforeEach(async () => {
    await limpar();
    jest.clearAllMocks();
    let n = 0;
    for (const [k, nome] of [["cliente", "Cliente Teste"], ["p1", "Prestador Um"], ["p2", "Prestador Dois"], ["p3", "Prestador Tres"], ["outro", "Outro Cliente"]] as const) {
      await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone) VALUES ($1, $2, $3, 'PF', $4, $5)`, [P[k], A, U[k], nome, `1199790${String(++n).padStart(4, "0")}`]);
    }
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, ativa) VALUES ($1, $2, 'Cat Contr', true)`, [CAT, A]);
    SERVICO = (await criarServicosNasCategorias([CAT]))[CAT];
    await dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, atraso_aviso_minutos, ativo) VALUES ($1, $2, 'Ouro', 1, 0, true)`, [PLANO, A]);
    for (const k of ["p1", "p2", "p3"] as const) {
      await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, plano_uuid) VALUES ($1, $2, $3, 'aprovado', $4)`, [PR[k], A, P[k], PLANO]);
    }
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [Object.values(U)]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = $1`, [A]);
    await dataSource.destroy();
  });

  describe("contratar", () => {
    test("duas contratações paralelas: uma passa, a outra recebe 409 e o estado fica consistente", async () => {
      const p = await pedido();
      // Uma conexão segura o lock do pedido enquanto as duas contratações chegam: sem FOR UPDATE ambas passariam direto.
      const trava = dataSource.createQueryRunner();
      await trava.connect();
      await trava.startTransaction();
      await trava.query(`SELECT 1 FROM servico_pedidos WHERE uuid = $1 FOR UPDATE`, [p.uuid]);
      const paralelas = Promise.all([PR.p1, PR.p2].map((pr) => erro(() => contratar.execute(A, P.cliente, p.uuid, { prestadorUuid: pr }))));
      await new Promise((r) => setTimeout(r, 300));
      await trava.commitTransaction();
      await trava.release();
      const resultados = await paralelas;
      expect(resultados.filter((r) => r === null)).toHaveLength(1);
      expect(resultados.find((r) => r !== null)).toEqual({ status: 409, message: "Pedido não está mais aberto" });

      const [ped] = await dataSource.query(`SELECT status, prestador_contratado_uuid, contratado_em FROM servico_pedidos WHERE uuid = $1`, [p.uuid]);
      expect(ped.status).toBe("contratado");
      expect(ped.contratado_em).not.toBeNull();
      const vencedor = ped.prestador_contratado_uuid as string;
      const perdedor = vencedor === PR.p1 ? PR.p2 : PR.p1;
      const msgs = async (pr: string) =>
        dataSource.query(`SELECT cv.status AS cstatus, m.texto, m.sistema, m.autor_pessoa_uuid FROM servico_conversas cv JOIN servico_mensagens m ON m.conversa_uuid = cv.uuid WHERE cv.uuid = $1`, [p.conversas[pr]]);
      expect(await msgs(vencedor)).toEqual([{ cstatus: "ativa", texto: "Prestador contratado! Agora vocês podem ver o telefone um do outro.", sistema: true, autor_pessoa_uuid: P.cliente }]);
      expect(await msgs(perdedor)).toEqual([{ cstatus: "somente_leitura", texto: "O cliente fechou com outro prestador", sistema: true, autor_pessoa_uuid: P.cliente }]);
      expect(avisos.avisar).toHaveBeenCalledTimes(1);
    });

    test("avisa depois do commit: SMS ao contratado e pedido:atualizado para todos com conversa", async () => {
      const p = await pedido();
      expect(await contratar.execute(A, P.cliente, p.uuid, { prestadorUuid: PR.p2 })).toEqual({ status: "contratado" });
      expect(avisos.avisar).toHaveBeenCalledWith(A, P.p2, expect.objectContaining({ texto: "você foi contratado para Servico!" }));
      const emitidos = notificador.emitirParaPessoa.mock.calls.map((c: any[]) => [c[1], c[2], c[3]]);
      expect(emitidos).toEqual(expect.arrayContaining([[P.p1, "pedido:atualizado", { pedidoUuid: p.uuid, status: "contratado" }], [P.p2, "pedido:atualizado", { pedidoUuid: p.uuid, status: "contratado" }]]));
      expect(emitidos).toHaveLength(2);
    });

    test("prestador sem conversa → 400 e nada muda", async () => {
      const p = await pedido();
      expect(await erro(() => contratar.execute(A, P.cliente, p.uuid, { prestadorUuid: PR.p3 }))).toEqual({ status: 400, message: "Converse com o prestador antes de contratar" });
      expect(await status(p.uuid)).toBe("aberto");
      expect(avisos.avisar).not.toHaveBeenCalled();
    });

    test("prestador que deixou de ser aprovado → 409 'Prestador indisponível' e rollback", async () => {
      const p = await pedido();
      await dataSource.query(`UPDATE servico_prestadores SET status = 'suspenso' WHERE uuid = $1`, [PR.p1]);
      expect(await erro(() => contratar.execute(A, P.cliente, p.uuid, { prestadorUuid: PR.p1 }))).toEqual({ status: 409, message: "Prestador indisponível" });
      expect(await status(p.uuid)).toBe("aberto");
      expect(await dataSource.query(`SELECT 1 FROM servico_mensagens WHERE company_uuid = $1`, [A])).toHaveLength(0);
    });

    test("só o dono contrata (404), prestadorUuid inválido → 400, pedido não aberto → 409", async () => {
      const p = await pedido();
      expect(await erro(() => contratar.execute(A, P.outro, p.uuid, { prestadorUuid: PR.p1 }))).toEqual({ status: 404, message: "Pedido não encontrado" });
      expect(await erro(() => contratar.execute(A, P.cliente, p.uuid, {}))).toEqual({ status: 400, message: "Prestador inválido" });
      await contratar.execute(A, P.cliente, p.uuid, { prestadorUuid: PR.p1 });
      expect(await erro(() => contratar.execute(A, P.cliente, p.uuid, { prestadorUuid: PR.p1 }))).toEqual({ status: 409, message: "Pedido não está mais aberto" });
    });
  });

  describe("celular necessário", () => {
    test("cliente sem telefone (entrou pelo Google) → 409 CELULAR_NECESSARIO, pedido segue aberto e nada é avisado", async () => {
      const p = await pedido();
      await semTelefone(P.cliente);
      let capturado: any = null;
      try {
        await contratar.execute(A, P.cliente, p.uuid, { prestadorUuid: PR.p1 });
      } catch (e) {
        capturado = e;
      }
      expect(capturado).toMatchObject({ statusCode: 409, message: MSG_CELULAR_NECESSARIO, data: { codigo: "CELULAR_NECESSARIO" } });
      expect(MSG_CELULAR_NECESSARIO).toBe("Confirme seu celular para continuar");
      expect(await status(p.uuid)).toBe("aberto");
      expect(await dataSource.query(`SELECT 1 FROM servico_mensagens WHERE company_uuid = $1`, [A])).toHaveLength(0);
      expect(avisos.avisar).not.toHaveBeenCalled();
      expect(notificador.emitirParaPessoa).not.toHaveBeenCalled();
    });

    test("o portão vem depois da posse: quem não é dono continua 404", async () => {
      const p = await pedido();
      await semTelefone(P.outro);
      expect(await erro(() => contratar.execute(A, P.outro, p.uuid, { prestadorUuid: PR.p1 }))).toEqual({ status: 404, message: "Pedido não encontrado" });
    });

    test("painel: listar/detalhar pedido e ocorrência com cliente sem telefone devolvem telefone null", async () => {
      const p = await contratado();
      await dataSource.query(`UPDATE servico_pedidos SET contratado_em = now() - interval '8 days' WHERE uuid = $1`, [p.uuid]);
      await naoRealizado.execute(A, P.cliente, p.uuid, {});
      await semTelefone(P.cliente);
      await semTelefone(P.p1);
      const aberto = await pedido();

      const lista = await painelPedidos.listar(A, {});
      expect(lista.data.map((x: any) => x.uuid)).toEqual(expect.arrayContaining([p.uuid, aberto.uuid]));
      const det = await painelPedidos.obter(A, p.uuid);
      expect(det.cliente).toMatchObject({ uuid: P.cliente, telefone: null });
      expect(det.contratado).toMatchObject({ telefone: null });
      expect((await painelPedidos.obter(A, aberto.uuid)).cliente.telefone).toBeNull();

      const ocorrencias = await painelOcorrencias.listar(A, {});
      expect(ocorrencias.data).toHaveLength(1);
      const oc = await painelOcorrencias.obter(A, ocorrencias.data[0].uuid);
      expect(oc.cliente).toMatchObject({ uuid: P.cliente, telefone: null });
      expect(oc.prestador).toMatchObject({ telefone: null });
    });

    test("contato e trabalhos com telefone null (cadastro antigo): telefone e whatsappUrl null, sem quebrar", async () => {
      const p = await contratado(PR.p1);
      await semTelefone(P.cliente);
      await semTelefone(P.p1);
      expect(await contato.execute(A, P.cliente, p.uuid)).toEqual({ nome: "Prestador Um", telefone: null, whatsappUrl: null });
      expect(await contato.execute(A, P.p1, p.uuid)).toMatchObject({ nome: "Cliente Teste", telefone: null, whatsappUrl: null });
      const trabalhos = await repo.trabalhos(A, P.p1);
      expect(trabalhos[0].cliente).toEqual({ nome: "Cliente Teste", telefone: null });
    });
  });

  describe("contato", () => {
    test("antes de contratar: ninguém vê (cliente e prestador com conversa → 404)", async () => {
      const p = await pedido();
      for (const pessoa of [P.cliente, P.p1]) {
        expect(await erro(() => contato.execute(A, pessoa, p.uuid))).toEqual({ status: 404, message: "Pedido não encontrado" });
      }
    });

    test("depois de contratar: cliente vê o prestador sem endereço; prestador vê o cliente com endereço completo", async () => {
      const p = await contratado(PR.p1);
      const [pessoas] = [await dataSource.query(`SELECT uuid, telefone FROM servico_pessoas WHERE company_uuid = $1`, [A])];
      const tel = (u: string) => pessoas.find((x: any) => x.uuid === u).telefone;

      const doCliente = await contato.execute(A, P.cliente, p.uuid);
      expect(doCliente).toEqual({ nome: "Prestador Um", telefone: tel(P.p1), whatsappUrl: `https://wa.me/55${tel(P.p1)}` });
      expect(doCliente).not.toHaveProperty("endereco");

      const doPrestador = await contato.execute(A, P.p1, p.uuid);
      expect(doPrestador).toEqual({
        nome: "Cliente Teste",
        telefone: tel(P.cliente),
        whatsappUrl: `https://wa.me/55${tel(P.cliente)}`,
        endereco: { cep: null, logradouro: "Rua X", numero: "10", complemento: "ap 3", bairro: "Centro", cidade: "São Paulo", uf: "SP" },
      });
    });

    test("quem não foi contratado e terceiros → 404; continua liberado depois de finalizar", async () => {
      const p = await contratado(PR.p1);
      for (const pessoa of [P.p2, P.p3, P.outro]) {
        expect(await erro(() => contato.execute(A, pessoa, p.uuid))).toEqual({ status: 404, message: "Pedido não encontrado" });
      }
      await finalizar.execute(A, P.p1, p.uuid);
      expect((await contato.execute(A, P.cliente, p.uuid)).nome).toBe("Prestador Um");
    });
  });

  describe("finalizar", () => {
    test("só o prestador contratado; avisa o cliente e emite pedido:atualizado", async () => {
      const p = await contratado(PR.p1);
      for (const pessoa of [P.p2, P.cliente]) {
        expect(await erro(() => finalizar.execute(A, pessoa, p.uuid))).toEqual({ status: 404, message: "Pedido não encontrado" });
      }
      jest.clearAllMocks();
      expect(await finalizar.execute(A, P.p1, p.uuid)).toEqual({ status: "finalizado" });
      const [ped] = await dataSource.query(`SELECT status, finalizado_em FROM servico_pedidos WHERE uuid = $1`, [p.uuid]);
      expect(ped.status).toBe("finalizado");
      expect(ped.finalizado_em).not.toBeNull();
      expect(avisos.avisar).toHaveBeenCalledWith(A, P.cliente, expect.objectContaining({ texto: "Prestador Um informou que terminou o serviço. Avalie!" }));
      expect(notificador.emitirParaPessoa).toHaveBeenCalledWith(A, P.cliente, "pedido:atualizado", { pedidoUuid: p.uuid, status: "finalizado" });
      expect(await erro(() => finalizar.execute(A, P.p1, p.uuid))).toEqual({ status: 409, message: "Ação não permitida para pedido finalizado" });
    });
  });

  describe("avaliar", () => {
    test("antes de finalizar → 409; só o dono; nota fora de 1..5 e comentário longo → 400", async () => {
      const p = await contratado();
      expect(await erro(() => avaliar.execute(A, P.cliente, p.uuid, { nota: 5 }))).toEqual({ status: 409, message: "Ação não permitida para pedido contratado" });
      await finalizar.execute(A, P.p1, p.uuid);
      expect(await erro(() => avaliar.execute(A, P.outro, p.uuid, { nota: 5 }))).toEqual({ status: 404, message: "Pedido não encontrado" });
      for (const nota of [0, 6, 4.5, "5", undefined]) {
        expect((await erro(() => avaliar.execute(A, P.cliente, p.uuid, { nota })))?.status).toBe(400);
      }
      expect((await erro(() => avaliar.execute(A, P.cliente, p.uuid, { nota: 5, comentario: "a".repeat(1001) })))?.status).toBe(400);
      expect(await status(p.uuid)).toBe("finalizado");
    });

    test("média de 5 e 4 → 4.50 com 2 avaliações; avaliar de novo → 409", async () => {
      const p1 = await finalizado();
      const p2 = await finalizado();
      expect(await avaliar.execute(A, P.cliente, p1.uuid, { nota: 5, comentario: "Ótimo" })).toEqual({ status: "avaliado" });
      expect(await avaliar.execute(A, P.cliente, p2.uuid, { nota: 4 })).toEqual({ status: "avaliado" });
      const [pr] = await dataSource.query(`SELECT nota_media, avaliacoes_qtd FROM servico_prestadores WHERE uuid = $1`, [PR.p1]);
      expect(Number(pr.nota_media)).toBe(4.5);
      expect(pr.avaliacoes_qtd).toBe(2);
      expect(await erro(() => avaliar.execute(A, P.cliente, p1.uuid, { nota: 1 }))).toEqual({ status: 409, message: "Ação não permitida para pedido avaliado" });
      const [av] = await dataSource.query(`SELECT nota, comentario, prestador_uuid, cliente_uuid FROM servico_avaliacoes WHERE pedido_uuid = $1`, [p1.uuid]);
      expect(av).toEqual({ nota: 5, comentario: "Ótimo", prestador_uuid: PR.p1, cliente_uuid: P.cliente });
    });

    test("avaliações simultâneas do mesmo prestador não perdem nenhuma na média", async () => {
      const pedidos = [await finalizado(), await finalizado(), await finalizado()];
      await Promise.all(pedidos.map((p, i) => avaliar.execute(A, P.cliente, p.uuid, { nota: [5, 4, 3][i] })));
      const [pr] = await dataSource.query(`SELECT nota_media, avaliacoes_qtd FROM servico_prestadores WHERE uuid = $1`, [PR.p1]);
      expect(Number(pr.nota_media)).toBe(4);
      expect(pr.avaliacoes_qtd).toBe(3);
    });

    test("comentário oculto continua na média", async () => {
      const p1 = await finalizado();
      const p2 = await finalizado();
      await avaliar.execute(A, P.cliente, p1.uuid, { nota: 1, comentario: "ruim" });
      await dataSource.query(`UPDATE servico_avaliacoes SET comentario_oculto = true WHERE pedido_uuid = $1`, [p1.uuid]);
      await avaliar.execute(A, P.cliente, p2.uuid, { nota: 5 });
      const [pr] = await dataSource.query(`SELECT nota_media, avaliacoes_qtd FROM servico_prestadores WHERE uuid = $1`, [PR.p1]);
      expect(Number(pr.nota_media)).toBe(3);
      expect(pr.avaliacoes_qtd).toBe(2);
    });
  });

  describe("não realizado", () => {
    const envelhecer = (uuid: string, dias: number) =>
      dataSource.query(`UPDATE servico_pedidos SET contratado_em = now() - $2 * interval '1 day' WHERE uuid = $1`, [uuid, dias]);

    test("antes de 7 dias → 409; só o dono; relato > 2000 → 400; só contratado", async () => {
      const p = await contratado();
      await envelhecer(p.uuid, 6);
      expect(await erro(() => naoRealizado.execute(A, P.cliente, p.uuid, {}))).toEqual({ status: 409, message: "Só é possível informar após 7 dias da contratação" });
      await envelhecer(p.uuid, 8);
      expect(await erro(() => naoRealizado.execute(A, P.outro, p.uuid, {}))).toEqual({ status: 404, message: "Pedido não encontrado" });
      expect(await erro(() => naoRealizado.execute(A, P.p1, p.uuid, {}))).toEqual({ status: 404, message: "Pedido não encontrado" });
      expect((await erro(() => naoRealizado.execute(A, P.cliente, p.uuid, { relato: "a".repeat(2001) })))?.status).toBe(400);
      const aberto = await pedido();
      expect((await erro(() => naoRealizado.execute(A, P.cliente, aberto.uuid, {})))?.status).toBe(409);
      expect(await status(p.uuid)).toBe("contratado");
    });

    test("depois de 7 dias cria ocorrência aberta e não mexe na nota", async () => {
      const avaliado = await finalizado();
      await avaliar.execute(A, P.cliente, avaliado.uuid, { nota: 5 });
      const p = await contratado();
      await envelhecer(p.uuid, 8);
      expect(await naoRealizado.execute(A, P.cliente, p.uuid, { relato: "Não apareceu" })).toEqual({ status: "nao_realizado" });
      const [o] = await dataSource.query(`SELECT status, tipo, relato, prestador_uuid, cliente_uuid FROM servico_ocorrencias WHERE pedido_uuid = $1`, [p.uuid]);
      expect(o).toEqual({ status: "aberta", tipo: "nao_realizado", relato: "Não apareceu", prestador_uuid: PR.p1, cliente_uuid: P.cliente });
      expect(await status(p.uuid)).toBe("nao_realizado");
      const [pr] = await dataSource.query(`SELECT nota_media, avaliacoes_qtd FROM servico_prestadores WHERE uuid = $1`, [PR.p1]);
      expect(Number(pr.nota_media)).toBe(5);
      expect(pr.avaliacoes_qtd).toBe(1);
      expect(await dataSource.query(`SELECT 1 FROM servico_avaliacoes WHERE pedido_uuid = $1`, [p.uuid])).toHaveLength(0);
      expect(await erro(() => naoRealizado.execute(A, P.cliente, p.uuid, {}))).toEqual({ status: 409, message: "Ação não permitida para pedido nao_realizado" });
    });
  });
});
