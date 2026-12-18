import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export const MSG_PLANO_NAO_ENCONTRADO = "Plano não encontrado";
export const MSG_PLANO_PRIORIDADE_DUPLICADA = "Já existe um plano com esta prioridade";
export const MSG_PLANO_EM_USO = "Plano em uso";

export type Plano = {
  uuid: string;
  nome: string;
  prioridade: number;
  atrasoAvisoMinutos: number;
  valorMensal: number;
  diasGratis: number;
  ativo: boolean;
};
export type PlanoDados = Omit<Plano, "uuid">;

const COLUNAS = `uuid, nome, prioridade, atraso_aviso_minutos, valor_mensal, dias_gratis, ativo`;

function mapear(l: any): Plano {
  return {
    uuid: l.uuid,
    nome: l.nome,
    prioridade: l.prioridade,
    atrasoAvisoMinutos: l.atraso_aviso_minutos,
    valorMensal: Number(l.valor_mensal),
    diasGratis: l.dias_gratis,
    ativo: l.ativo,
  };
}

function traduzirErro(e: any): never {
  if (e?.code === "23505") throw new ApiError(MSG_PLANO_PRIORIDADE_DUPLICADA, 409);
  throw e;
}

export class PlanosRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async listar(companyUuid: string): Promise<Plano[]> {
    const linhas = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_planos WHERE company_uuid = $1 AND deleted_at IS NULL ORDER BY prioridade, nome`,
      [companyUuid],
    );
    return linhas.map(mapear);
  }

  async buscar(companyUuid: string, uuid: string): Promise<Plano | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_planos WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return linha ? mapear(linha) : null;
  }

  async incluir(companyUuid: string, dados: PlanoDados): Promise<Plano> {
    const uuid = randomUUID();
    try {
      await this.hub.database!.query(
        `INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, atraso_aviso_minutos, valor_mensal, dias_gratis, ativo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [uuid, companyUuid, dados.nome, dados.prioridade, dados.atrasoAvisoMinutos, dados.valorMensal, dados.diasGratis, dados.ativo],
      );
    } catch (e) {
      traduzirErro(e);
    }
    return { uuid, ...dados };
  }

  async alterar(companyUuid: string, uuid: string, dados: PlanoDados): Promise<void> {
    let linhas: any[] | undefined;
    try {
      // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
      [linhas] = await this.hub.database!.query(
        `UPDATE servico_planos
         SET nome = $3, prioridade = $4, atraso_aviso_minutos = $5, valor_mensal = $6, dias_gratis = $7, ativo = $8, updated_at = now()
         WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL RETURNING uuid`,
        [companyUuid, uuid, dados.nome, dados.prioridade, dados.atrasoAvisoMinutos, dados.valorMensal, dados.diasGratis, dados.ativo],
      );
    } catch (e) {
      traduzirErro(e);
    }
    if (!linhas?.length) throw new ApiError(MSG_PLANO_NAO_ENCONTRADO, 404);
  }

  /** Numa transação: trava o plano, recusa se há prestador nele e faz o soft delete. */
  async deletar(companyUuid: string, uuid: string): Promise<void> {
    await this.hub.database!.transaction(async (manager) => {
      const [plano] = await manager.query(`SELECT uuid FROM servico_planos WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR UPDATE`, [
        companyUuid,
        uuid,
      ]);
      if (!plano) throw new ApiError(MSG_PLANO_NAO_ENCONTRADO, 404);
      const [uso] = await manager.query(
        `SELECT 1 FROM servico_prestadores WHERE company_uuid = $1 AND plano_uuid = $2 AND deleted_at IS NULL LIMIT 1`,
        [companyUuid, uuid],
      );
      if (uso) throw new ApiError(MSG_PLANO_EM_USO, 409);
      await manager.query(
        `UPDATE servico_planos SET deleted_at = now(), updated_at = now() WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
        [companyUuid, uuid],
      );
    });
  }
}
