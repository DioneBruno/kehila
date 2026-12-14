import { randomUUID } from "crypto";
import { ApiDate } from "src/@modules/shared/apiDate";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { ContaSicoob, MODALIDADE_SIMPLES_COM_REGISTRO, SicoobClient, emitidoPeloSicoob, seuNumeroSicoob } from "../shared/sicoobClient";
import { GerarBoletoPagamentoGateway } from "./gerarBoletoPagamentoGateway.interface";
import { PagamentoEntity } from "./pagamento.entity";

const CADASTRAR_PIX = 1;
const CLIENTE_EMITE = 2;
const CLIENTE_DISTRIBUI = 2;
const NAO_NEGATIVAR = 3;
const NAO_PROTESTAR = 3;
const DESCONTO = { isento: 0, valorFixoAteData: 1, percentualAteData: 2 };
const MULTA = { isento: 0, percentual: 2 };
const JUROS = { taxaMensal: 2, isento: 3 };
/** Multa e juros só valem até a data limite de pagamento, por isso ela vai sempre explícita. */
const DIAS_PARA_PAGAR_APOS_VENCIMENTO = 60;

type Endereco = { endereco: string; bairro: string; cidade: string; cep: string; uf: string };

export class GerarBoletoPagamentoGatewaySicoob implements GerarBoletoPagamentoGateway {
  private readonly sicoob: SicoobClient;

  constructor(readonly connectionHub: ConnectionHub) {
    this.sicoob = new SicoobClient(connectionHub);
  }

  async cancelarBoleto(pagamento: PagamentoEntity): Promise<void> {
    const conta = await this.sicoob.buscarConta(pagamento.companyUuid());
    if (!emitidoPeloSicoob(pagamento.bancoRef())) {
      throw new ApiError("O boleto atual não foi emitido pelo Sicoob. Cancele-o no gateway de origem antes de gerar um novo.", 400);
    }
    // Sem dados para emitir o novo boleto, o atual não pode ser baixado.
    await this.montarBoleto(pagamento, conta);
    await this.sicoob.cancelarBoleto(
      conta,
      pagamento.bancoRef(),
      "O boleto atual não está mais em aberto no Sicoob. Verifique o pagamento antes de gerar um novo.",
    );
  }

  async gerarBoleto(pagamento: PagamentoEntity): Promise<void> {
    const conta = await this.sicoob.buscarConta(pagamento.companyUuid());
    const body = await this.montarBoleto(pagamento, conta);
    const linkBoleto = this.novoLink(pagamento);

    const boleto = await this.sicoob.incluirBoleto(conta, body);
    if (!boleto?.nossoNumero) throw new ApiError("O Sicoob não devolveu o número do boleto gerado.", 400);
    // Sem QR Code o boleto continua válido; o motivo fica no log.
    if (body.codigoCadastrarPIX && !boleto.qrCode) console.log("Boleto do Sicoob sem Pix:", boleto.descricaoRejeicaoPix);

    pagamento.setDadosBanco({
      bancoRef: String(boleto.nossoNumero),
      nossoNumero: String(boleto.nossoNumero),
      linkBoleto,
      pix: boleto.qrCode || null,
      valor: pagamento.valor(),
      // O Sicoob não informa a tarifa na emissão.
      valorComDescGateway: pagamento.valor(),
      status: "pendente",
    });
  }

  /** O Sicoob devolve o PDF, e não um link: ele é buscado (2ª via) quando o pagador abre o link do boleto. */
  async buscarPdf(pagamento: PagamentoEntity): Promise<Buffer> {
    return this.sicoob.buscarPdf(await this.sicoob.buscarConta(pagamento.companyUuid()), pagamento.bancoRef());
  }

  /** Campos opcionais sem valor são omitidos: a API recusa propriedades vazias ou nulas. */
  private async montarBoleto(pagamento: PagamentoEntity, conta: ContaSicoob) {
    const vencimento = ApiDate.format(pagamento.vencimento(), "YYYY-MM-DD");
    const descricao = pagamento.encargos()?.descricao;
    return {
      numeroCliente: conta.numeroCliente,
      codigoModalidade: MODALIDADE_SIMPLES_COM_REGISTRO,
      numeroContaCorrente: conta.numeroContaCorrente,
      codigoEspecieDocumento: "DM",
      dataEmissao: ApiDate.now("YYYY-MM-DD"),
      seuNumero: seuNumeroSicoob(pagamento.uuid()),
      identificacaoBoletoEmpresa: pagamento.uuid().replace(/-/g, "").slice(0, 25),
      identificacaoEmissaoBoleto: CLIENTE_EMITE,
      identificacaoDistribuicaoBoleto: CLIENTE_DISTRIBUI,
      valor: Number(pagamento.valor()),
      dataVencimento: vencimento,
      dataLimitePagamento: ApiDate.addDay(vencimento, DIAS_PARA_PAGAR_APOS_VENCIMENTO, "YYYY-MM-DD"),
      numeroParcela: 1,
      aceite: true,
      codigoNegativacao: NAO_NEGATIVAR,
      codigoProtesto: NAO_PROTESTAR,
      ...(conta.credenciais.pix === true ? { codigoCadastrarPIX: CADASTRAR_PIX } : {}),
      ...this.encargosSicoob(pagamento, vencimento),
      pagador: {
        numeroCpfCnpj: this.documento(pagamento),
        nome: pagamento.pagadorNome().slice(0, 50),
        ...(await this.buscarEndereco(pagamento)),
        ...(pagamento.pagadorEmail() ? { email: pagamento.pagadorEmail() } : {}),
      },
      ...(descricao ? { mensagensInstrucao: [descricao.slice(0, 40)] } : {}),
    };
  }

  /** Desconto vale até o vencimento; multa e juros, a partir do dia seguinte. */
  private encargosSicoob(pagamento: PagamentoEntity, vencimento: string) {
    const e = pagamento.encargos();
    const diaSeguinte = ApiDate.addDay(vencimento, 1, "YYYY-MM-DD");
    return {
      ...(e?.desconto && e.desconto > 0
        ? {
            tipoDesconto: e.descontoTipo === "valor" ? DESCONTO.valorFixoAteData : DESCONTO.percentualAteData,
            dataPrimeiroDesconto: vencimento,
            valorPrimeiroDesconto: e.desconto,
          }
        : { tipoDesconto: DESCONTO.isento }),
      ...(e && e.multaPct > 0 ? { tipoMulta: MULTA.percentual, dataMulta: diaSeguinte, valorMulta: e.multaPct } : { tipoMulta: MULTA.isento }),
      ...(e && e.jurosMesPct > 0
        ? { tipoJurosMora: JUROS.taxaMensal, dataJurosMora: diaSeguinte, valorJurosMora: e.jurosMesPct }
        : { tipoJurosMora: JUROS.isento }),
    };
  }

  /** O Sicoob exige o endereço do pagador, que a cobrança não guarda: vem do cadastro da empresa com o mesmo documento. */
  private async buscarEndereco(pagamento: PagamentoEntity): Promise<Endereco> {
    const cadastros = await this.connectionHub.database.query(
      `SELECT 1 AS ordem, endereco_logradouro AS logradouro, endereco_numero AS numero, endereco_bairro AS bairro,
              endereco_cidade AS cidade, endereco_cep AS cep, endereco_uf AS uf
         FROM imovel_pessoas
        WHERE deleted_at IS NULL AND company_uuid = $1 AND regexp_replace(documento, '\\W', '', 'g') = $2
       UNION ALL
       SELECT 2, endereco_logradouro, endereco_numero, endereco_bairro, endereco_cidade, endereco_cep, endereco_uf
         FROM auth_pessoas
        WHERE deleted_at IS NULL AND company_uuid = $1 AND regexp_replace(cpf, '\\W', '', 'g') = $2
       UNION ALL
       SELECT 3, u.endereco, u.endereco_numero, u.bairro, u.cidade, u.cep, u.uf
         FROM auth_users u
        WHERE regexp_replace(u.cpf, '\\W', '', 'g') = $2
          AND EXISTS (SELECT 1 FROM auth_users_companies v WHERE v.user_uuid = u.uuid AND v.company_uuid = $1 AND v.deleted_at IS NULL)
       ORDER BY ordem`,
      [pagamento.companyUuid(), this.documento(pagamento)],
    );
    const c = cadastros.find((it: any) => it.logradouro && it.bairro && it.cidade && it.cep && it.uf);
    if (!c) {
      throw new ApiError(
        `O Sicoob exige o endereço do pagador. Complete logradouro, bairro, cidade, CEP e UF no cadastro de ${pagamento.pagadorNome()}.`,
        400,
      );
    }
    const numero = c.numero ? `, ${c.numero}` : "";
    return {
      endereco: `${c.logradouro.slice(0, 40 - numero.length)}${numero}`.slice(0, 40),
      bairro: c.bairro.slice(0, 30),
      cidade: c.cidade.slice(0, 40),
      cep: c.cep.replace(/\D/g, ""),
      uf: c.uf,
    };
  }

  private documento(pagamento: PagamentoEntity): string {
    return (pagamento.pagadorDocumento() ?? "").replace(/\W/g, "");
  }

  /** Rota pública `GET /boletos/:pagamentoUuid/:chave`; a chave aleatória muda a cada boleto. */
  private novoLink(pagamento: PagamentoEntity): string {
    const api = process.env.SYSTEM_URL_API?.replace(/\/+$/, "");
    if (!api) throw new ApiError("SYSTEM_URL_API não configurada: não é possível montar o link do boleto.", 400);
    return `${api}/boletos/${pagamento.uuid()}/${randomUUID()}`;
  }
}
