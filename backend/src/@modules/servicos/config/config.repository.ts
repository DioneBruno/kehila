import { randomUUID } from "crypto";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export type ConfigServicos = { nomeApp: string; corPrimaria: string | null; iconeArquivoUuid: string | null; googleClientId: string | null };
export type CategoriaPublica = { uuid: string; nome: string; icone: string | null; imagemUrl: string | null };
/** Como sai do banco: o caminho da imagem vira URL assinada em ConfigServicos.categoriasPublicas. */
export type CategoriaAtiva = Omit<CategoriaPublica, "imagemUrl"> & { imagemPath: string | null };

export class ConfigServicosRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async buscar(companyUuid: string): Promise<ConfigServicos | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT nome_app, cor_primaria, icone_arquivo_uuid, google_client_id FROM servico_config WHERE company_uuid = $1 AND deleted_at IS NULL`,
      [companyUuid],
    );
    if (!linha) return null;
    return { nomeApp: linha.nome_app, corPrimaria: linha.cor_primaria, iconeArquivoUuid: linha.icone_arquivo_uuid, googleClientId: linha.google_client_id };
  }

  async salvar(companyUuid: string, dados: ConfigServicos): Promise<void> {
    await this.hub.database!.query(
      `INSERT INTO servico_config (uuid, company_uuid, nome_app, cor_primaria, icone_arquivo_uuid, google_client_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (company_uuid) DO UPDATE
         SET nome_app = EXCLUDED.nome_app,
             cor_primaria = EXCLUDED.cor_primaria,
             icone_arquivo_uuid = EXCLUDED.icone_arquivo_uuid,
             google_client_id = EXCLUDED.google_client_id,
             deleted_at = NULL,
             updated_at = now()`,
      [randomUUID(), companyUuid, dados.nomeApp, dados.corPrimaria, dados.iconeArquivoUuid, dados.googleClientId],
    );
  }

  async nomeEmpresa(companyUuid: string): Promise<string> {
    const [linha] = await this.hub.database!.query(`SELECT name FROM auth_companies WHERE uuid = $1`, [companyUuid]);
    return linha?.name ?? "";
  }

  /** Ícone válido: arquivo `icone_app` confirmado da própria empresa. */
  async iconeValido(companyUuid: string, arquivoUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(
      `SELECT 1 FROM servico_arquivos WHERE uuid = $1 AND company_uuid = $2 AND dono_tipo = 'icone_app' AND confirmado AND deleted_at IS NULL`,
      [arquivoUuid, companyUuid],
    );
    return !!linha;
  }

  /** Ícone enviado pelo painel (sem pessoa dona), ainda que não confirmado. */
  async iconePendenteOuValido(companyUuid: string, arquivoUuid: string): Promise<boolean> {
    const [linha] = await this.hub.database!.query(
      `SELECT 1 FROM servico_arquivos WHERE uuid = $1 AND company_uuid = $2 AND dono_tipo = 'icone_app' AND enviado_por_pessoa_uuid IS NULL AND deleted_at IS NULL`,
      [arquivoUuid, companyUuid],
    );
    return !!linha;
  }

  async caminhoIcone(companyUuid: string, arquivoUuid: string): Promise<string | null> {
    const [linha] = await this.hub.database!.query(
      `SELECT path FROM servico_arquivos WHERE uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL`,
      [arquivoUuid, companyUuid],
    );
    return linha?.path ?? null;
  }

  /** Categorias ativas para o app, com o caminho da imagem confirmada (se houver). */
  async categoriasAtivas(companyUuid: string): Promise<CategoriaAtiva[]> {
    const linhas = await this.hub.database!.query(
      `SELECT c.uuid, c.nome, c.icone, a.path AS imagem_path
       FROM servico_categorias c
       LEFT JOIN servico_arquivos a ON a.uuid = c.imagem_arquivo_uuid AND a.company_uuid = c.company_uuid AND a.confirmado AND a.deleted_at IS NULL
       WHERE c.company_uuid = $1 AND c.deleted_at IS NULL AND c.ativa = true
       ORDER BY c.ordem, c.nome`,
      [companyUuid],
    );
    return linhas.map((l: any) => ({ uuid: l.uuid, nome: l.nome, icone: l.icone, imagemPath: l.imagem_path ?? null }));
  }
}
