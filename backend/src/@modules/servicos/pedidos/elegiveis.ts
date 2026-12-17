/** Executor de SQL (a conexão ou o manager de uma transação). */
export type Sql = { query(sql: string, params?: any[]): Promise<any> };

export type PedidoParaAvisos = { uuid: string; companyUuid: string; categoriaUuid: string; cidadeIbge: string; clienteUuid: string };

/**
 * Grava um aviso por prestador elegível: aprovado, com plano ativo, que atende a categoria e a cidade do pedido
 * e não é o próprio cliente. `liberar_em` = criação do pedido + atraso do plano (a onda).
 * Rodar na mesma transação que cria o pedido (now() é o mesmo instante do created_at).
 */
export async function gerarAvisos(m: Sql, pedido: PedidoParaAvisos): Promise<number> {
  const linhas = await m.query(
    `INSERT INTO servico_avisos (uuid, company_uuid, pedido_uuid, prestador_uuid, liberar_em)
     SELECT gen_random_uuid(), $1, $2, pr.uuid, now() + pl.atraso_aviso_minutos * interval '1 minute'
       FROM servico_prestadores pr
       JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = pr.company_uuid AND pe.deleted_at IS NULL
       JOIN servico_planos pl ON pl.uuid = pr.plano_uuid AND pl.company_uuid = pr.company_uuid AND pl.ativo AND pl.deleted_at IS NULL
      WHERE pr.company_uuid = $1 AND pr.deleted_at IS NULL AND pr.status = 'aprovado'
        AND pr.pessoa_uuid <> $5
        AND EXISTS (SELECT 1 FROM servico_prestador_categorias pc
                     WHERE pc.prestador_uuid = pr.uuid AND pc.company_uuid = $1 AND pc.categoria_uuid = $3 AND pc.deleted_at IS NULL)
        AND EXISTS (SELECT 1 FROM servico_prestador_cidades pci
                     WHERE pci.prestador_uuid = pr.uuid AND pci.company_uuid = $1 AND pci.cidade_ibge = $4 AND pci.deleted_at IS NULL)
     RETURNING uuid`,
    [pedido.companyUuid, pedido.uuid, pedido.categoriaUuid, pedido.cidadeIbge, pedido.clienteUuid],
  );
  return linhas.length;
}
