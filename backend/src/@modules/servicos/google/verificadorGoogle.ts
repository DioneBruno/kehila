import { OAuth2Client } from "google-auth-library";

export type ContaGoogle = { sub: string; email: string; emailVerificado: boolean; nome: string };

/** Valida o ID token do Google (Google Identity Services) contra o Client ID da empresa; lança se inválido. */
export interface VerificadorGoogle {
  verificar(idToken: string, clientId: string): Promise<ContaGoogle>;
}

/** Token de injeção do verificador (os testes trocam pela implementação falsa). */
export const VERIFICADOR_GOOGLE = "VerificadorGoogle";

export class VerificadorGoogleOAuth implements VerificadorGoogle {
  private readonly client = new OAuth2Client();

  async verificar(idToken: string, clientId: string): Promise<ContaGoogle> {
    const ticket = await this.client.verifyIdToken({ idToken, audience: clientId });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) throw new Error("ID token do Google sem sub ou e-mail");
    return {
      sub: payload.sub,
      email: payload.email,
      emailVerificado: payload.email_verified === true,
      nome: payload.name ?? "",
    };
  }
}
