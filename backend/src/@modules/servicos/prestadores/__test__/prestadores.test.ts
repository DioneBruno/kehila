import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PessoasRepository } from "../../pessoas/pessoas.repository";
import { ServicosAvisosPessoa } from "../../avisos/avisarPessoa";
import { PrestadoresRepository } from "../prestadores.repository";
import { PainelPrestadoresUsecase, SalvarPerfilPrestadorUsecase } from "../prestadores.usecases";
import { MSG_CELULAR_NECESSARIO } from "../../pessoas/confirmarCelular";
import { criarArvore } from "../../__test__/arvore.fixture";

const A = "b0d70000-0000-4000-8000-000000000881";
const B = "b0d70000-0000-4000-8000-000000000882";
const IBGE = 3550308; // São Paulo
const CPF1 = "52998224725";
const CPF2 = "11144477735";
const NOME_USER = "Usuário Servicos Prestadores";

const TABELAS = [
  "servico_prestador_cidades",
  "servico_prestador_servicos",
  "servico_prestadores",
  "servico_arquivos",
  "servico_pessoas",
  "servico_planos",
  "servico_servicos",
  "servico_grupos",
  "servico_categorias",
];

async function limpar() {
  for (const t of TABELAS) {
    if (t === "servico_arquivos")
      await dataSource.query(`UPDATE servico_pessoas SET foto_arquivo_uuid = NULL WHERE company_uuid IN ($1, $2)`, [A, B]);
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid IN ($1, $2)`, [A, B]);
  }
}

async function erro(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

describe("prestadores", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const repo = new PrestadoresRepository(hub);
  const pessoas = new PessoasRepository(hub);
  const avisar = jest.fn(async (..._a: any[]) => undefined);
  const storage = { remover: jest.fn(async (_path: string) => undefined) };
  const salvar = new SalvarPerfilPrestadorUsecase(repo, pessoas, storage);
  const painel = new PainelPrestadoresUsecase(repo, { avisar });
  let n = 0;

  async function novaPessoa(company = A) {
    const user = randomUUID();
    const id = randomUUID();
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, $2)`, [user, NOME_USER]);
    await dataSource.query(
      `INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, eh_cliente) VALUES ($1, $2, $3, 'PF', 'Fulano', $4, true)`,
      [id, company, user, `1198800${String(++n).padStart(4, "0")}`],
    );
    return (await pessoas.porUsuario(company, user))!;
  }
  async function servico(company = A) {
    return (await criarArvore(company)).servicosUuids[0];
  }
  async function plano(company = A, ativo = true) {
    const id = randomUUID();
    await dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, ativo) VALUES ($1, $2, 'P', $3, $4)`, [
      id,
      company,
      ++n,
      ativo,
    ]);
    return id;
  }
  async function arquivo(pessoaUuid: string, donoTipo: string, confirmado = true, company = A) {
    const id = randomUUID();
    await dataSource.query(
      `INSERT INTO servico_arquivos (uuid, company_uuid, dono_tipo, dono_uuid, midia, path, enviado_por_pessoa_uuid, confirmado) VALUES ($1, $2, $3, $4, 'foto', $5, $6, $7)`,
      [id, company, donoTipo, donoTipo === "foto_pessoa" ? pessoaUuid : null, `servicos/${id}.jpg`, pessoaUuid, confirmado],
    );
    return id;
  }
  const corpo = (servicoUuid: string, extra: any = {}) => ({
    tipo: "PF",
    documento: CPF1,
    nome: "João Eletricista",
    servicosUuids: [servicoUuid],
    cidadesIbge: [IBGE],
    ...extra,
  });
  const status = async (uuid: string) => (await dataSource.query(`SELECT status, motivo_status FROM servico_prestadores WHERE uuid = $1`, [uuid]))[0];

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [id, tenant] of [
      [A, "test-serv-prest-a"],
      [B, "test-serv-prest-b"],
    ]) {
      await dataSource.query(
        `INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Servicos Prestadores', '00000000000000') ON CONFLICT DO NOTHING`,
        [id, tenant],
      );
    }
  });
  afterEach(async () => {
    avisar.mockClear();
    storage.remover.mockClear();
    await limpar();
  });
  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE name = $1`, [NOME_USER]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid IN ($1, $2)`, [A, B]);
    await dataSource.destroy();
  });

  describe("perfil", () => {
    test("primeira vez cria pendente, liga eh_prestador e grava documento, serviços e cidades", async () => {
      const p = await novaPessoa();
      const servicoUuid = await servico();
      const { prestador } = await salvar.execute(A, p, corpo(servicoUuid, { nomeFantasia: "João Luz", descricao: "Faço instalações" }));
      expect(prestador).toMatchObject({ status: "pendente", descricao: "Faço instalações", nomeFantasia: "João Luz", plano: null });
      expect(prestador!.servicos.map((s: any) => s.uuid)).toEqual([servicoUuid]);
      expect(prestador!.cidades).toEqual([{ ibge: IBGE, nome: "São Paulo", uf: "SP" }]);
      const depois = await pessoas.porUsuario(A, p.userUuid);
      expect(depois).toMatchObject({ ehPrestador: true, documento: CPF1, nome: "João Eletricista" });
    });

    test("pessoa sem telefone (entrou pelo Google) → 409 CELULAR_NECESSARIO, nenhum servico_prestadores criado", async () => {
      const p = await novaPessoa();
      await dataSource.query(`UPDATE servico_pessoas SET telefone = NULL WHERE uuid = $1`, [p.uuid]);
      const semTelefone = (await pessoas.porUsuario(A, p.userUuid))!;
      expect(semTelefone.telefone).toBeNull();
      let capturado: any = null;
      try {
        await salvar.execute(A, semTelefone, corpo(await servico()));
      } catch (e) {
        capturado = e;
      }
      expect(capturado).toMatchObject({ statusCode: 409, message: MSG_CELULAR_NECESSARIO, data: { codigo: "CELULAR_NECESSARIO" } });
      expect(await dataSource.query(`SELECT 1 FROM servico_prestadores WHERE pessoa_uuid = $1`, [p.uuid])).toHaveLength(0);
      const [pe] = await dataSource.query(`SELECT eh_prestador, documento FROM servico_pessoas WHERE uuid = $1`, [p.uuid]);
      expect(pe).toEqual({ eh_prestador: false, documento: null });
    });

    test("valida tipo, documento, serviços, cidades", async () => {
      const p = await novaPessoa();
      const servicoUuid = await servico();
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { tipo: "X" })))).toMatchObject({ status: 400, message: "Tipo inválido" });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { documento: "" })))).toMatchObject({ status: 400 });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { documento: "12345678900" })))).toMatchObject({
        status: 400,
        message: "CPF inválido",
      });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { tipo: "PJ" })))).toMatchObject({ status: 400, message: "CNPJ inválido" });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { servicosUuids: [] })))).toEqual({
        status: 400,
        message: "Escolha ao menos um serviço",
      });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { servicosUuids: undefined })))).toEqual({
        status: 400,
        message: "Escolha ao menos um serviço",
      });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { cidadesIbge: [] })))).toMatchObject({ status: 400 });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { cidadesIbge: [1] })))).toMatchObject({
        status: 400,
        message: "Cidade inválida",
      });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { servicosUuids: [randomUUID()] })))).toEqual({
        status: 400,
        message: "Serviço inválido",
      });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { servicosUuids: ["x"] })))).toEqual({
        status: 400,
        message: "Serviço inválido",
      });
      const muitos = Array.from({ length: 301 }, () => randomUUID());
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { servicosUuids: muitos })))).toEqual({
        status: 400,
        message: "Escolha no máximo 300 serviços",
      });
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { cidadesIbge: Array.from({ length: 51 }, () => IBGE) })))).toEqual({
        status: 400,
        message: "Escolha no máximo 50",
      });
      expect(await pessoas.prestadorDaPessoa(A, p.uuid)).toBeNull();
    });

    test("aceita até 300 serviços visíveis", async () => {
      const p = await novaPessoa();
      const { servicosUuids } = await criarArvore(A, { servicos: 300 });
      const { prestador } = await salvar.execute(A, p, { ...corpo(servicosUuids[0]), servicosUuids });
      expect(prestador!.servicos).toHaveLength(300);
    });

    test("serviço oculto (serviço, grupo ou categoria inativos), excluído ou de outra empresa → 400 Serviço inválido", async () => {
      const p = await novaPessoa();
      const servicoInativo = await criarArvore(A);
      await dataSource.query(`UPDATE servico_servicos SET ativo = false WHERE uuid = $1`, [servicoInativo.servicosUuids[0]]);
      const grupoInativo = await criarArvore(A);
      await dataSource.query(`UPDATE servico_grupos SET ativo = false WHERE uuid = $1`, [grupoInativo.grupoUuid]);
      const categoriaInativa = await criarArvore(A);
      await dataSource.query(`UPDATE servico_categorias SET ativa = false WHERE uuid = $1`, [categoriaInativa.categoriaUuid]);
      const excluido = await criarArvore(A);
      await dataSource.query(`UPDATE servico_servicos SET deleted_at = now() WHERE uuid = $1`, [excluido.servicosUuids[0]]);
      const visivel = await servico();
      const ocultos = [servicoInativo, grupoInativo, categoriaInativa, excluido].map((a) => a.servicosUuids[0]);
      for (const oculto of [...ocultos, await servico(B)]) {
        expect(await erro(() => salvar.execute(A, p, corpo(visivel, { servicosUuids: [visivel, oculto] })))).toEqual({
          status: 400,
          message: "Serviço inválido",
        });
      }
      expect(await pessoas.prestadorDaPessoa(A, p.uuid)).toBeNull();
    });

    test("preserva marcação oculta: salvar troca só as visíveis e a oculta volta quando o grupo é reativado", async () => {
      const p = await novaPessoa();
      const [s1] = (await criarArvore(A)).servicosUuids;
      const arvoreS2 = await criarArvore(A);
      const [s2] = arvoreS2.servicosUuids;
      const [s3] = (await criarArvore(A)).servicosUuids;
      const { prestador } = await salvar.execute(A, p, corpo(s1, { servicosUuids: [s1, s2] }));
      const marcados = async () =>
        (
          await dataSource.query(`SELECT servico_uuid FROM servico_prestador_servicos WHERE prestador_uuid = $1 AND deleted_at IS NULL`, [
            prestador!.uuid,
          ])
        )
          .map((l: any) => l.servico_uuid)
          .sort();
      const doPerfil = async () => ((await pessoas.prestadorDaPessoa(A, p.uuid))!.servicos.map((s: any) => s.uuid) as string[]).sort();
      await dataSource.query(`UPDATE servico_grupos SET ativo = false WHERE uuid = $1`, [arvoreS2.grupoUuid]);
      expect((await salvar.execute(A, p, corpo(s1))).prestador!.servicos.map((s: any) => s.uuid)).toEqual([s1]);
      expect(await marcados()).toEqual([s1, s2].sort());
      expect((await painel.obter(A, prestador!.uuid)).servicos.map((s) => s.uuid)).toEqual([s1]);
      await dataSource.query(`UPDATE servico_grupos SET ativo = true WHERE uuid = $1`, [arvoreS2.grupoUuid]);
      expect(await doPerfil()).toEqual([s1, s2].sort());
      await dataSource.query(`UPDATE servico_grupos SET ativo = false WHERE uuid = $1`, [arvoreS2.grupoUuid]);
      await salvar.execute(A, p, corpo(s3));
      expect(await marcados()).toEqual([s2, s3].sort());
      expect(await doPerfil()).toEqual([s3]);
    });

    test("documento duplicado na empresa → 409 e nada é gravado", async () => {
      const servicoUuid = await servico();
      await salvar.execute(A, await novaPessoa(), corpo(servicoUuid));
      const p2 = await novaPessoa();
      expect(await erro(() => salvar.execute(A, p2, corpo(servicoUuid)))).toMatchObject({
        status: 409,
        message: "Já existe um cadastro com este documento",
      });
      expect(await pessoas.prestadorDaPessoa(A, p2.uuid)).toBeNull();
      expect((await pessoas.porUsuario(A, p2.userUuid))!.ehPrestador).toBe(false);
    });

    test("aprovado que muda documento ou nome volta a pendente com motivo limpo", async () => {
      const p = await novaPessoa();
      const servicoUuid = await servico();
      const pl = await plano();
      const { prestador } = await salvar.execute(A, p, corpo(servicoUuid));
      await painel.aprovar(A, prestador!.uuid, p.userUuid, pl);
      expect((await salvar.execute(A, p, corpo(servicoUuid, { nome: "Outro Nome" }))).prestador!.status).toBe("pendente");
      await painel.aprovar(A, prestador!.uuid, p.userUuid, pl);
      expect((await salvar.execute(A, p, corpo(servicoUuid, { nome: "Outro Nome", documento: CPF2 }))).prestador!.status).toBe("pendente");
    });

    test("aprovado que muda só serviços, cidades, descrição continua aprovado", async () => {
      const p = await novaPessoa();
      const servicoUuid = await servico();
      const outroServico = await servico();
      const pl = await plano();
      const { prestador } = await salvar.execute(A, p, corpo(servicoUuid));
      await painel.aprovar(A, prestador!.uuid, p.userUuid, pl);
      const r = await salvar.execute(A, p, corpo(outroServico, { descricao: "nova", cidadesIbge: [3304557] }));
      expect(r.prestador).toMatchObject({ status: "aprovado", descricao: "nova", plano: { uuid: pl } });
      expect(r.prestador!.servicos.map((s: any) => s.uuid)).toEqual([outroServico]);
      expect(r.prestador!.cidades.map((c: any) => c.ibge)).toEqual([3304557]);
    });

    test("PATCH /eu (pessoas.atualizar): aprovado que muda nome/documento/tipo volta a pendente; e-mail/endereço não; cliente não é afetado", async () => {
      const p = await novaPessoa();
      const cliente = await novaPessoa();
      const servicoUuid = await servico();
      const pl = await plano();
      const { prestador } = await salvar.execute(A, p, corpo(servicoUuid));
      const reaprovar = async () => {
        await dataSource.query(`UPDATE servico_prestadores SET status = 'aprovado', motivo_status = 'm', plano_uuid = $2 WHERE uuid = $1`, [
          prestador!.uuid,
          pl,
        ]);
      };
      await reaprovar();
      await pessoas.atualizar(A, p.uuid, { email: "novo@teste.com", cep: "01001000" });
      expect((await status(prestador!.uuid)).status).toBe("aprovado");
      await pessoas.atualizar(A, p.uuid, { nome: "Nome Novo" });
      expect(await status(prestador!.uuid)).toEqual({ status: "pendente", motivo_status: null });
      await reaprovar();
      await pessoas.atualizar(A, p.uuid, { documento: CPF2 });
      expect((await status(prestador!.uuid)).status).toBe("pendente");
      await reaprovar();
      await pessoas.atualizar(A, p.uuid, { tipo: "PJ" });
      expect((await status(prestador!.uuid)).status).toBe("pendente");
      await pessoas.atualizar(A, cliente.uuid, { nome: "Cliente Novo" });
      expect((await pessoas.porUsuario(A, cliente.userUuid))!.nome).toBe("Cliente Novo");
      expect(await pessoas.prestadorDaPessoa(A, cliente.uuid)).toBeNull();
    });

    test("recusado que reenvia vira pendente sem motivo; suspenso continua suspenso", async () => {
      const p = await novaPessoa();
      const servicoUuid = await servico();
      const pl = await plano();
      const { prestador } = await salvar.execute(A, p, corpo(servicoUuid));
      await painel.recusar(A, prestador!.uuid, "Documento ilegível");
      expect(await status(prestador!.uuid)).toEqual({ status: "recusado", motivo_status: "Documento ilegível" });
      expect((await salvar.execute(A, p, corpo(servicoUuid))).prestador).toMatchObject({ status: "pendente", motivoStatus: null });
      await painel.aprovar(A, prestador!.uuid, p.userUuid, pl);
      await painel.suspender(A, prestador!.uuid, "Reclamações");
      expect((await salvar.execute(A, p, corpo(servicoUuid, { nome: "Novo" }))).prestador!.status).toBe("suspenso");
    });

    test("foto e portfólio: só arquivos confirmados da própria pessoa com o tipo certo; portfólio substitui", async () => {
      const p = await novaPessoa();
      const outra = await novaPessoa();
      const servicoUuid = await servico();
      const foto = await arquivo(p.uuid, "foto_pessoa");
      const fotoPendente = await arquivo(p.uuid, "foto_pessoa", false);
      const fotoDeOutra = await arquivo(outra.uuid, "foto_pessoa");
      const port1 = await arquivo(p.uuid, "portfolio");
      const port2 = await arquivo(p.uuid, "portfolio");
      for (const f of [fotoPendente, fotoDeOutra, port1, randomUUID()]) {
        expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { fotoArquivoUuid: f })))).toMatchObject({
          status: 400,
          message: "Arquivo inválido",
        });
      }
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { portfolioUuids: [foto] })))).toMatchObject({
        status: 400,
        message: "Arquivo inválido",
      });
      const portDeOutra = await arquivo(outra.uuid, "portfolio");
      expect(await erro(() => salvar.execute(A, p, corpo(servicoUuid, { portfolioUuids: [portDeOutra] })))).toMatchObject({ status: 400 });

      const r = await salvar.execute(A, p, corpo(servicoUuid, { fotoArquivoUuid: foto, portfolioUuids: [port1, port2] }));
      expect(r.prestador!.fotoArquivoUuid).toBe(foto);
      expect([...r.prestador!.portfolioUuids].sort()).toEqual([port1, port2].sort());
      const [dono] = await dataSource.query(`SELECT dono_uuid FROM servico_arquivos WHERE uuid = $1`, [port1]);
      expect(dono.dono_uuid).toBe(r.prestador!.uuid);

      const r2 = await salvar.execute(A, p, corpo(servicoUuid, { portfolioUuids: [port2] }));
      expect(r2.prestador!.portfolioUuids).toEqual([port2]);
      const [apagado] = await dataSource.query(`SELECT deleted_at FROM servico_arquivos WHERE uuid = $1`, [port1]);
      expect(apagado.deleted_at).not.toBeNull();
      // sem a chave, não mexe
      expect((await salvar.execute(A, p, corpo(servicoUuid))).prestador!.portfolioUuids).toEqual([port2]);
      expect((await salvar.execute(A, p, corpo(servicoUuid, { portfolioUuids: [] }))).prestador!.portfolioUuids).toEqual([]);
      expect((await salvar.execute(A, p, corpo(servicoUuid, { fotoArquivoUuid: null }))).prestador!.fotoArquivoUuid).toBeNull();
    });

    test("foto de perfil: a anterior só sai quando o perfil é salvo com a nova; salvar com a antiga continua valendo", async () => {
      const p = await novaPessoa();
      const servicoUuid = await servico();
      const antiga = await arquivo(p.uuid, "foto_pessoa");
      await salvar.execute(A, p, corpo(servicoUuid, { fotoArquivoUuid: antiga }));
      const nova = await arquivo(p.uuid, "foto_pessoa"); // confirmada, mas o perfil ainda não foi salvo
      const ativas = async () =>
        (
          await dataSource.query(`SELECT uuid FROM servico_arquivos WHERE dono_tipo = 'foto_pessoa' AND dono_uuid = $1 AND deleted_at IS NULL`, [
            p.uuid,
          ])
        )
          .map((l: any) => l.uuid)
          .sort();
      expect(await ativas()).toEqual([antiga, nova].sort());

      // Desistiu da nova: o PUT com a antiga passa e a nova (não escolhida) sai.
      expect((await salvar.execute(A, p, corpo(servicoUuid, { fotoArquivoUuid: antiga }))).prestador!.fotoArquivoUuid).toBe(antiga);
      expect(await ativas()).toEqual([antiga]);
      expect(storage.remover).toHaveBeenCalledWith(`servicos/${nova}.jpg`);

      // Troca de verdade: a anterior sai do banco e do storage.
      const outra = await arquivo(p.uuid, "foto_pessoa");
      storage.remover.mockClear();
      expect((await salvar.execute(A, p, corpo(servicoUuid, { fotoArquivoUuid: outra }))).prestador!.fotoArquivoUuid).toBe(outra);
      expect(await ativas()).toEqual([outra]);
      expect(storage.remover).toHaveBeenCalledWith(`servicos/${antiga}.jpg`);

      // Sem a chave não mexe; null remove.
      storage.remover.mockClear();
      await salvar.execute(A, p, corpo(servicoUuid));
      expect(await ativas()).toEqual([outra]);
      expect(storage.remover).not.toHaveBeenCalled();
      await salvar.execute(A, p, corpo(servicoUuid, { fotoArquivoUuid: null }));
      expect(await ativas()).toEqual([]);
    });
  });

  describe("painel", () => {
    async function prestadorPendente(documento = CPF1) {
      const p = await novaPessoa();
      const servicoUuid = await servico();
      const { prestador } = await salvar.execute(A, p, corpo(servicoUuid, { documento }));
      return { p, uuid: prestador!.uuid, servicoUuid };
    }

    test("aprovar exige plano ativo da empresa e avisa com o texto de aprovado", async () => {
      const { p, uuid } = await prestadorPendente();
      expect(await erro(() => painel.aprovar(A, uuid, p.userUuid, undefined))).toMatchObject({
        status: 400,
        message: "Escolha o plano do prestador",
      });
      const inativo = await plano(A, false);
      const deOutra = await plano(B);
      expect(await erro(() => painel.aprovar(A, uuid, p.userUuid, inativo))).toMatchObject({ status: 400, message: "Plano inválido" });
      expect(await erro(() => painel.aprovar(A, uuid, p.userUuid, deOutra))).toMatchObject({ status: 400, message: "Plano inválido" });
      expect(avisar).not.toHaveBeenCalled();

      const pl = await plano();
      await painel.aprovar(A, uuid, p.userUuid, pl);
      expect(avisar).toHaveBeenCalledWith(A, p.uuid, expect.objectContaining({ texto: "seu cadastro de prestador foi aprovado!" }));
      const [l] = await dataSource.query(`SELECT status, plano_uuid, aprovado_em, aprovado_por_uuid FROM servico_prestadores WHERE uuid = $1`, [
        uuid,
      ]);
      expect(l).toMatchObject({ status: "aprovado", plano_uuid: pl, aprovado_por_uuid: p.userUuid });
      expect(l.aprovado_em).not.toBeNull();
    });

    test("transições válidas e inválidas", async () => {
      const { p, uuid } = await prestadorPendente();
      const pl = await plano();
      const nao = (s: string) => ({ status: 409, message: `Ação não permitida para prestador ${s}` });
      expect(await erro(() => painel.suspender(A, uuid, "x"))).toMatchObject(nao("pendente"));
      expect(await erro(() => painel.reativar(A, uuid, p.userUuid))).toMatchObject(nao("pendente"));

      await painel.aprovar(A, uuid, p.userUuid, pl);
      expect(await erro(() => painel.aprovar(A, uuid, p.userUuid, pl))).toMatchObject(nao("aprovado"));
      expect(await erro(() => painel.recusar(A, uuid, "x"))).toMatchObject(nao("aprovado"));
      expect(await erro(() => painel.reativar(A, uuid, p.userUuid))).toMatchObject(nao("aprovado"));

      expect(await erro(() => painel.suspender(A, uuid, " "))).toMatchObject({ status: 400, message: "Informe o motivo" });
      await painel.suspender(A, uuid, "Reclamações");
      expect(avisar).toHaveBeenLastCalledWith(
        A,
        p.uuid,
        expect.objectContaining({ texto: "seu cadastro de prestador foi suspenso. Motivo: Reclamações" }),
      );
      expect(await erro(() => painel.recusar(A, uuid, "x"))).toMatchObject(nao("suspenso"));
      await painel.reativar(A, uuid, p.userUuid);
      expect(avisar).toHaveBeenLastCalledWith(A, p.uuid, expect.objectContaining({ texto: "seu cadastro de prestador foi aprovado!" }));
      expect((await status(uuid)).status).toBe("aprovado");
      expect((await status(uuid)).motivo_status).toBeNull();
    });

    test("transição obsoleta (status mudou depois da leitura) → false no repositório, 409 e sem aviso", async () => {
      const { p, uuid } = await prestadorPendente();
      const pl = await plano();
      expect(await repo.mudarStatus(A, uuid, "pendente", "aprovado", { planoUuid: pl, aprovadoPorUuid: p.userUuid })).toBe(true);
      expect(await repo.mudarStatus(A, uuid, "pendente", "recusado", { motivo: "x" })).toBe(false);
      expect((await status(uuid)).status).toBe("aprovado");

      // Duas ações simultâneas sobre o mesmo prestador: só uma passa e só ela avisa.
      await painel.suspender(A, uuid, "Primeiro");
      avisar.mockClear();
      const r = await Promise.allSettled([painel.reativar(A, uuid, p.userUuid), painel.reativar(A, uuid, p.userUuid)]);
      expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
      const falha = r.find((x) => x.status === "rejected") as PromiseRejectedResult;
      expect(falha.reason.statusCode).toBe(409);
      expect(avisar).toHaveBeenCalledTimes(1);
    });

    test("recusar exige motivo, grava e avisa; recusado não muda sem reenvio", async () => {
      const { uuid } = await prestadorPendente();
      expect(await erro(() => painel.recusar(A, uuid, undefined))).toMatchObject({ status: 400, message: "Informe o motivo" });
      await painel.recusar(A, uuid, "Foto inadequada");
      expect(avisar).toHaveBeenCalledWith(
        A,
        expect.any(String),
        expect.objectContaining({ texto: "seu cadastro de prestador foi recusado. Motivo: Foto inadequada" }),
      );
      expect(await erro(() => painel.recusar(A, uuid, "x"))).toMatchObject({ status: 409, message: "Ação não permitida para prestador recusado" });
    });

    test("prestador de outra empresa ou inexistente → 404", async () => {
      const { uuid } = await prestadorPendente();
      expect(await erro(() => painel.recusar(B, uuid, "x"))).toMatchObject({ status: 404 });
      expect(await erro(() => painel.obter(B, uuid))).toMatchObject({ status: 404 });
      expect(await erro(() => painel.obter(A, "xx"))).toMatchObject({ status: 404 });
    });

    test("trocar plano exige plano ativo da empresa", async () => {
      const { uuid } = await prestadorPendente();
      expect(await erro(() => painel.alterarPlano(A, uuid, undefined))).toMatchObject({ status: 400, message: "Escolha o plano do prestador" });
      const deOutra = await plano(B);
      expect(await erro(() => painel.alterarPlano(A, uuid, deOutra))).toMatchObject({ status: 400, message: "Plano inválido" });
      const pl = await plano();
      await painel.alterarPlano(A, uuid, pl);
      expect((await painel.obter(A, uuid)).plano!.uuid).toBe(pl);
    });

    test("lista com filtros, paginação e meta.total; detalhe traz perfil e avaliações", async () => {
      const x = await prestadorPendente();
      const y = await prestadorPendente(CPF2);
      await painel.recusar(A, y.uuid, "m");
      const z = await novaPessoa(B);
      await salvar.execute(B, z, corpo(await servico(B), { documento: CPF1 }));

      const todos = await painel.listar(A, {});
      expect(todos.meta.total).toBe(2);
      expect(todos.data[0]).toMatchObject({ status: "pendente", nome: "João Eletricista" });
      expect((await painel.listar(A, { status: "recusado" })).data.map((d) => d.uuid)).toEqual([y.uuid]);
      expect((await painel.listar(A, { servico: x.servicoUuid })).data.map((d) => d.uuid)).toEqual([x.uuid]);
      expect((await painel.listar(A, { servico: y.servicoUuid })).data.map((d) => d.uuid)).toEqual([y.uuid]);
      expect((await painel.listar(A, { servico: randomUUID() })).meta.total).toBe(0);
      expect(await erro(() => painel.listar(A, { servico: "x" }))).toEqual({ status: 400, message: "Serviço inválido" });
      const [categoriaDeX] = await dataSource.query(
        `SELECT g.categoria_uuid FROM servico_servicos s JOIN servico_grupos g ON g.uuid = s.grupo_uuid WHERE s.uuid = $1`,
        [x.servicoUuid],
      );
      expect((await painel.listar(A, { categoria: categoriaDeX.categoria_uuid })).data.map((d) => d.uuid)).toEqual([x.uuid]);
      expect(await erro(() => painel.listar(A, { categoria: "x" }))).toEqual({ status: 400, message: "Categoria inválida" });
      expect((await painel.listar(A, { cidadeIbge: String(IBGE) })).meta.total).toBe(2);
      expect((await painel.listar(A, { cidadeIbge: "3304557" })).meta.total).toBe(0);
      expect((await painel.listar(A, { busca: "eletric" })).meta.total).toBe(2);
      expect((await painel.listar(A, { busca: "529.982" })).meta.total).toBe(1);
      expect((await painel.listar(A, { busca: "zzz" })).meta.total).toBe(0);
      const pag = await painel.listar(A, { pagina: "2", porPagina: "1" });
      expect(pag.data).toHaveLength(1);
      expect(pag.meta.total).toBe(2);
      expect((await painel.listar(A, { porPagina: "5000" })).data).toHaveLength(2);
      expect(await erro(() => painel.listar(A, { status: "zzz" }))).toMatchObject({ status: 400 });

      const det = await painel.obter(A, x.uuid);
      expect(det).toMatchObject({ uuid: x.uuid, status: "pendente", avaliacoes: [], pessoa: { documento: CPF1, nome: "João Eletricista" } });
      expect(det.servicos).toEqual([{ uuid: x.servicoUuid, nome: `Servico ${x.servicoUuid}` }]);
    });

    test("prestador com telefone null (cadastro antigo) aparece na lista e no detalhe com telefone null", async () => {
      const x = await prestadorPendente();
      await dataSource.query(`UPDATE servico_pessoas SET telefone = NULL WHERE uuid = $1`, [x.p.uuid]);
      expect((await painel.listar(A, {})).data[0]).toMatchObject({ uuid: x.uuid, telefone: null });
      expect((await painel.listar(A, { busca: "eletric" })).meta.total).toBe(1);
      expect((await painel.obter(A, x.uuid)).pessoa).toMatchObject({ telefone: null });
    });
  });

  describe("avisarPessoa", () => {
    async function comPessoa(email: string | null) {
      const p = await novaPessoa();
      await dataSource.query(`UPDATE servico_pessoas SET email = $2 WHERE uuid = $1`, [p.uuid, email]);
      return p;
    }
    const config = { layout: async () => ({ nomeApp: "UnTrampo" }) };

    test("envia e-mail (se houver) e SMS com o nome do app", async () => {
      const sms = { execute: jest.fn(async () => undefined) };
      const email = { execute: jest.fn(async () => undefined) };
      const p = await comPessoa("a@teste.com");
      await new ServicosAvisosPessoa(hub, sms, email, config).avisar(A, p.uuid, { titulo: "T", texto: "seu cadastro de prestador foi aprovado!" });
      expect(sms.execute).toHaveBeenCalledWith({
        companyUuid: A,
        destinatario: p.telefone,
        mensagem: "UnTrampo: seu cadastro de prestador foi aprovado!",
      });
      expect(email.execute).toHaveBeenCalledWith(expect.objectContaining({ destinatario: "a@teste.com", titulo: "T" }));
    });

    test("sem e-mail só SMS; falha de envio não lança", async () => {
      const sms = { execute: jest.fn(async () => Promise.reject(new Error("fora"))) };
      const email = { execute: jest.fn(async () => undefined) };
      const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
      const p = await comPessoa(null);
      await expect(new ServicosAvisosPessoa(hub, sms, email, config).avisar(A, p.uuid, { titulo: "T", texto: "x" })).resolves.toBeUndefined();
      expect(email.execute).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalled();
      log.mockRestore();
    });
  });
});
