import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export type AvisoPendente = {
  uuid: string;
  companyUuid: string;
  pedidoUuid: string;
  pessoaUuid: string;
  telefone: string | null;
  email: string | null;
  categoria: string;
  bairro: string;
};

export type ResultadoEnvio = { canal: "sms" | "email" | null; erro: string | null };

export class AvisosRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** Primeiro domínio ativo da empresa, já com esquema; null se não houver. */
  async urlApp(companyUuid: string): Promise<string | null> {
    const [d] = await this.hub.database!.query(
      `SELECT domain FROM auth_company_domains WHERE company_uuid = $1 AND active = true AND deleted_at IS NULL ORDER BY created_at LIMIT 1`,
      [companyUuid],
    );
    if (!d?.domain) return null;
    const dominio = String(d.domain).replace(/\/+$/, "");
    return /^https?:\/\//i.test(dominio) ? dominio : `https://${dominio}`;
  }

  /**
   * Numa transação curta, trava (`FOR UPDATE SKIP LOCKED`) até `lote` avisos vencidos e ainda não enviados e já os marca
   * `enviado_em = agora` (reivindica: nenhuma outra execução os pega, e nunca há segunda tentativa). Os de pedido que saiu
   * de `aberto` são descartados (sem canal). Devolve os reivindicados para envio, feito fora da transação.
   * `empresas` restringe a essas empresas (o cron não usa).
   */
  async reivindicar(agora: Date, lote: number, empresas?: string[]): Promise<AvisoPendente[]> {
    return this.hub.database!.transaction(async (m) => {
      const linhas = await m.query(
        `SELECT a.uuid, a.company_uuid, a.pedido_uuid, p.status AS pedido_status, pe.uuid AS pessoa_uuid, pe.telefone, pe.email,
                c.nome AS categoria, p.bairro
           FROM servico_avisos a
           JOIN servico_pedidos p ON p.uuid = a.pedido_uuid AND p.company_uuid = a.company_uuid
           JOIN servico_categorias c ON c.uuid = p.categoria_uuid
           JOIN servico_prestadores pr ON pr.uuid = a.prestador_uuid AND pr.company_uuid = a.company_uuid AND pr.status = 'aprovado' AND pr.deleted_at IS NULL
           JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = a.company_uuid AND pe.deleted_at IS NULL
          WHERE a.liberar_em <= $1 AND a.enviado_em IS NULL AND a.deleted_at IS NULL AND p.deleted_at IS NULL
            AND ($3::uuid[] IS NULL OR a.company_uuid = ANY($3::uuid[]))
          ORDER BY a.liberar_em
          LIMIT $2
          FOR UPDATE OF a SKIP LOCKED`,
        [agora, lote, empresas ?? null],
      );
      if (!linhas.length) return [];
      await m.query(`UPDATE servico_avisos SET enviado_em = $2, updated_at = now() WHERE uuid = ANY($1::uuid[])`, [linhas.map((l: any) => l.uuid), agora]);
      return linhas
        .filter((l: any) => l.pedido_status === "aberto")
        .map((l: any): AvisoPendente => ({
          uuid: l.uuid,
          companyUuid: l.company_uuid,
          pedidoUuid: l.pedido_uuid,
          pessoaUuid: l.pessoa_uuid,
          telefone: l.telefone,
          email: l.email,
          categoria: l.categoria,
          bairro: l.bairro,
        }));
    });
  }

  /** Grava o resultado do envio de um aviso já reivindicado. */
  async registrar(companyUuid: string, uuid: string, r: ResultadoEnvio): Promise<void> {
    await this.hub.database!.query(`UPDATE servico_avisos SET canal = $3, erro = $4, updated_at = now() WHERE uuid = $1 AND company_uuid = $2`, [uuid, companyUuid, r.canal, r.erro]);
  }
}
