import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

/** Primeiro domínio ativo da empresa, já com esquema; null se não houver. */
export async function urlApp(hub: ConnectionHub, companyUuid: string): Promise<string | null> {
  const [d] = await hub.database!.query(
    `SELECT domain FROM auth_company_domains WHERE company_uuid = $1 AND active = true AND deleted_at IS NULL ORDER BY created_at LIMIT 1`,
    [companyUuid],
  );
  if (!d?.domain) return null;
  const dominio = String(d.domain).replace(/\/+$/, "");
  return /^https?:\/\//i.test(dominio) ? dominio : `https://${dominio}`;
}
