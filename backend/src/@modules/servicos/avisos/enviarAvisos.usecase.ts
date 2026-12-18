import { ServicosNotificador } from "../eventos/servicosEventos";
import { AvisoPendente, AvisosRepository, ResultadoEnvio } from "./avisos.repository";
import { emailAviso, textoSmsAviso } from "./templates";

type Enviador = { execute(input: any): Promise<unknown> };
type Layout = { layout(companyUuid: string): Promise<{ nomeApp: string }> };

export const LOTE_AVISOS = 200;

/** SMS do aviso de pedido novo ligado? `SERVICOS_AVISO_SMS=false` desliga (só estes avisos; login e demais SMS não dependem dela). */
export function avisoPorSmsLigado(): boolean {
  return (process.env.SERVICOS_AVISO_SMS ?? "").trim().toLowerCase() !== "false";
}

export type OpcoesEnvioAvisos = {
  lote?: number;
  /** Só estas empresas (testes; o cron não usa). */
  empresas?: string[];
  /** Instante de referência (testes); por padrão o `now()` do banco. */
  agora?: Date;
};

/** Envia os avisos vencidos (ondas por plano) por SMS e e-mail, uma tentativa por aviso. */
export class EnviarAvisosUsecase {
  constructor(
    private readonly repository: AvisosRepository,
    private readonly sms: Enviador,
    private readonly email: Enviador,
    private readonly config: Layout,
    private readonly notificador: ServicosNotificador,
  ) {}

  async execute(opcoes: OpcoesEnvioAvisos = {}): Promise<number> {
    const avisos = await this.repository.reivindicar(opcoes.lote ?? LOTE_AVISOS, opcoes.empresas, opcoes.agora);
    const comSms = avisoPorSmsLigado();
    const empresas = new Map<string, Promise<{ nomeApp: string; url: string | null }>>();
    const dadosDaEmpresa = (c: string) => {
      if (!empresas.has(c)) empresas.set(c, Promise.all([this.config.layout(c), this.repository.urlApp(c)]).then(([l, url]) => ({ nomeApp: l.nomeApp, url })));
      return empresas.get(c)!;
    };

    let enviados = 0;
    for (const a of avisos) {
      let resultado: ResultadoEnvio;
      try {
        const { nomeApp, url } = await dadosDaEmpresa(a.companyUuid);
        resultado = await this.enviar(a, comSms, { nomeApp, categoria: a.categoria, bairro: a.bairro, link: url ? `${url}/pedidos/${a.pedidoUuid}` : null });
      } catch (e: any) {
        resultado = { canal: null, erro: `aviso: ${e?.message ?? e}`.slice(0, 500) };
      }
      try {
        await this.repository.registrar(a.companyUuid, a.uuid, resultado);
      } catch (e: any) {
        console.error("[servicos] falha ao registrar aviso", e?.message ?? e);
      }
      if (resultado.canal) enviados++;
      // O pedido está liberado para essa pessoa independentemente do canal (ou da falha) do aviso.
      try {
        this.notificador.emitirParaPessoa(a.companyUuid, a.pessoaUuid, "pedido:liberado", { pedidoUuid: a.pedidoUuid });
      } catch (e: any) {
        console.error("[servicos] falha ao emitir pedido:liberado", e?.message ?? e);
      }
    }
    return enviados;
  }

  private async enviar(a: AvisoPendente, comSms: boolean, dados: Parameters<typeof textoSmsAviso>[0]): Promise<ResultadoEnvio> {
    const erros: string[] = [];
    let sms = false;
    let email = false;
    if (comSms && a.telefone) {
      try {
        await this.sms.execute({ companyUuid: a.companyUuid, destinatario: a.telefone, mensagem: textoSmsAviso(dados) });
        sms = true;
      } catch (e: any) {
        erros.push(`sms: ${e?.message ?? e}`);
      }
    }
    if (a.email) {
      try {
        const { titulo, mensagem } = emailAviso(dados);
        await this.email.execute({ companyUuid: a.companyUuid, destinatario: a.email, titulo, mensagem, nomeAmigavel: dados.nomeApp });
        email = true;
      } catch (e: any) {
        erros.push(`email: ${e?.message ?? e}`);
      }
    }
    return { canal: sms ? "sms" : email ? "email" : null, erro: erros.length ? erros.join("; ").slice(0, 500) : null };
  }
}
