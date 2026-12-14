import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";

export class ContaBancariaQuery {
  constructor(readonly connections: ConnectionHub) {}

  listaDeBancos() {
    return [
      {
        "Nome Reduzido": "BCO DO BRASIL S.A.",
        NúmeroCódigo: "001",
        "Nome Extenso": "Banco do Brasil S.A.",
      },
      {
        "Nome Reduzido": "BRB - BCO DE BRASILIA S.A.",
        NúmeroCódigo: "070",
        "Nome Extenso": "BRB - BANCO DE BRASILIA S.A.",
      },
      {
        "Nome Reduzido": "Selic",
        NúmeroCódigo: "n/a",
        "Nome Extenso": "Banco Central do Brasil - Selic",
      },
      {
        "Nome Reduzido": "Bacen",
        NúmeroCódigo: "n/a",
        "Nome Extenso": "Banco Central do Brasil",
      },
      {
        "Nome Reduzido": "SANTINVEST S.A. - CFI",
        NúmeroCódigo: "539",
        "Nome Extenso": "SANTINVEST S.A. - CREDITO, FINANCIAMENTO E INVESTIMENTOS",
      },
      {
        "Nome Reduzido": "CCR SEARA",
        NúmeroCódigo: "430",
        "Nome Extenso": "COOPERATIVA DE CREDITO RURAL SEARA - CREDISEARA",
      },
      {
        "Nome Reduzido": "AGK CC S.A.",
        NúmeroCódigo: "272",
        "Nome Extenso": "AGK CORRETORA DE CAMBIO S.A.",
      },
      {
        "Nome Reduzido": "UNICRED DO BRASIL",
        NúmeroCódigo: "136",
        "Nome Extenso": "COOPERATIVA CENTRAL DE CRÉDITO UNICRED DO BRASIL - UNICRED DO BRASIL",
      },
      {
        "Nome Reduzido": "SEFER INVESTIMENTOS DTVM LTDA - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "407",
        "Nome Extenso": "SEFER INVESTIMENTOS DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "CAIXA ECONOMICA FEDERAL",
        NúmeroCódigo: "104",
        "Nome Extenso": "CAIXA ECONOMICA FEDERAL",
      },
      {
        "Nome Reduzido": "STN",
        NúmeroCódigo: "009",
        "Nome Extenso": "Secretaria do Tesouro Nacional - STN",
      },
      {
        "Nome Reduzido": "FINAMAX S.A. CFI",
        NúmeroCódigo: "714",
        "Nome Extenso": "FINAMAX S.A. - CREDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "BANCO INTER",
        NúmeroCódigo: "077",
        "Nome Extenso": "Banco Inter S.A.",
      },
      {
        "Nome Reduzido": "COLUNA S.A. DTVM",
        NúmeroCódigo: "423",
        "Nome Extenso": "COLUNA S/A DISTRIBUIDORA DE TITULOS E VALORES MOBILIÁRIOS",
      },
      {
        "Nome Reduzido": "BCO RIBEIRAO PRETO S.A.",
        NúmeroCódigo: "741",
        "Nome Extenso": "BANCO RIBEIRAO PRETO S.A.",
      },
      {
        "Nome Reduzido": "BANCO BARI S.A.",
        NúmeroCódigo: "330",
        "Nome Extenso": "BANCO BARI DE INVESTIMENTOS E FINANCIAMENTOS S.A.",
      },
      {
        "Nome Reduzido": "EWALLY IP S.A.",
        NúmeroCódigo: "534",
        "Nome Extenso": "EWALLY INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "BANCO SEMEAR",
        NúmeroCódigo: "743",
        "Nome Extenso": "Banco Semear S.A.",
      },
      {
        "Nome Reduzido": "PLANNER CV S.A.",
        NúmeroCódigo: "100",
        "Nome Extenso": "Planner Corretora de Valores S.A.",
      },
      {
        "Nome Reduzido": "FDO GARANTIDOR CRÉDITOS",
        NúmeroCódigo: "541",
        "Nome Extenso": "FUNDO GARANTIDOR DE CREDITOS - FGC",
      },
      {
        "Nome Reduzido": "BCO B3 S.A.",
        NúmeroCódigo: "096",
        "Nome Extenso": "Banco B3 S.A.",
      },
      {
        "Nome Reduzido": "BCO RABOBANK INTL BRASIL S.A.",
        NúmeroCódigo: "747",
        "Nome Extenso": "Banco Rabobank International Brasil S.A.",
      },
      {
        "Nome Reduzido": "CIELO IP S.A.",
        NúmeroCódigo: "362",
        "Nome Extenso": "CIELO S.A. - INSTITUIÇÃO DE PAGAMENTO",
      },
      {
        "Nome Reduzido": "CCR DE ABELARDO LUZ",
        NúmeroCódigo: "322",
        "Nome Extenso": "Cooperativa de Crédito Rural de Abelardo Luz - Sulcredi/Crediluz",
      },
      {
        "Nome Reduzido": "BANCO COOPERATIVO SICREDI",
        NúmeroCódigo: "748",
        "Nome Extenso": "BANCO COOPERATIVO SICREDI S.A.",
      },
      {
        "Nome Reduzido": "COOPERATIVA DE CRÉDITO POPULAR DO BRASIL",
        NúmeroCódigo: "350",
        "Nome Extenso": "COOPERATIVA DE CRÉDITO POPULAR DO BRASIL - CREHNOR",
      },
      {
        "Nome Reduzido": "BCO BNP PARIBAS BRASIL S A",
        NúmeroCódigo: "752",
        "Nome Extenso": "Banco BNP Paribas Brasil S.A.",
      },
      {
        "Nome Reduzido": "NSTECH IP S.A.",
        NúmeroCódigo: "798",
        "Nome Extenso": "NSTECH IP INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "COOP COOPERFORTE LTDA.",
        NúmeroCódigo: "379",
        "Nome Extenso": "COOPERFORTE COOPERATIVA DE CRÉDITO E INVESTIMENTOS LTDA",
      },
      {
        "Nome Reduzido": "Kirton Bank",
        NúmeroCódigo: "399",
        "Nome Extenso": "Kirton Bank S.A. - Banco Múltiplo",
      },
      {
        "Nome Reduzido": "BCO BRASILEIRO DE CRÉDITO S.A.",
        NúmeroCódigo: "378",
        "Nome Extenso": "BANCO BRASILEIRO DE CRÉDITO SOCIEDADE ANÔNIMA",
      },
      {
        "Nome Reduzido": "BCO BV S.A.",
        NúmeroCódigo: "413",
        "Nome Extenso": "BANCO BV S.A.",
      },
      {
        "Nome Reduzido": "BANCO SICOOB S.A.",
        NúmeroCódigo: "756",
        "Nome Extenso": "BANCO COOPERATIVO SICOOB S.A. - BANCO SICOOB",
      },
      {
        "Nome Reduzido": "TRINUS CAPITAL DTVM",
        NúmeroCódigo: "360",
        "Nome Extenso": "TRINUS CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "BCO KEB HANA DO BRASIL S.A.",
        NúmeroCódigo: "757",
        "Nome Extenso": "BANCO KEB HANA DO BRASIL S.A.",
      },
      {
        "Nome Reduzido": "XP INVESTIMENTOS CCTVM S/A",
        NúmeroCódigo: "102",
        "Nome Extenso": "XP INVESTIMENTOS CORRETORA DE CÂMBIO,TÍTULOS E VALORES MOBILIÁRIOS S/A",
      },
      {
        "Nome Reduzido": "SISPRIME DO BRASIL - COOP",
        NúmeroCódigo: "084",
        "Nome Extenso": "SISPRIME DO BRASIL - COOPERATIVA DE CRÉDITO",
      },
      {
        "Nome Reduzido": "BANVOX DTVM - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "591",
        "Nome Extenso": "BANVOX DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "PAN FINAN",
        NúmeroCódigo: "555",
        "Nome Extenso": "PAN FINANCEIRA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTOS",
      },
      {
        "Nome Reduzido": "CM CAPITAL MARKETS CCTVM LTDA",
        NúmeroCódigo: "180",
        "Nome Extenso": "CM CAPITAL MARKETS CORRETORA DE CÂMBIO, TÍTULOS E VALORES MOBILIÁRIOS LTDA",
      },
      {
        "Nome Reduzido": "BCO MORGAN STANLEY S.A.",
        NúmeroCódigo: "066",
        "Nome Extenso": "BANCO MORGAN STANLEY S.A.",
      },
      {
        "Nome Reduzido": "UBS BB CCTVM S.A.",
        NúmeroCódigo: "015",
        "Nome Extenso": "UBS BB CORRETORA DE CÂMBIO, TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "INTEX BANK BCO DE CÂMBIO S.A.",
        NúmeroCódigo: "143",
        "Nome Extenso": "INTEX BANK BANCO DE CÂMBIO S.A.",
      },
      {
        "Nome Reduzido": "CIP SA Siloc",
        NúmeroCódigo: "n/a",
        "Nome Extenso": "CIP S.A",
      },
      {
        "Nome Reduzido": "BCO. J.SAFRA S.A.",
        NúmeroCódigo: "074",
        "Nome Extenso": "Banco J. Safra S.A.",
      },
      {
        "Nome Reduzido": "UNIPRIME COOPCENTRAL LTDA.",
        NúmeroCódigo: "099",
        "Nome Extenso": "UNIPRIME CENTRAL NACIONAL - CENTRAL NACIONAL DE COOPERATIVA DE CREDITO",
      },
      {
        "Nome Reduzido": "MEUTUDO SCFI",
        NúmeroCódigo: "326",
        "Nome Extenso": "MEUTUDO S.A - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "BCO ALFA S.A.",
        NúmeroCódigo: "025",
        "Nome Extenso": "Banco Alfa S.A.",
      },
      {
        "Nome Reduzido": "BANCO ABN AMRO CLEARING S.A.",
        NúmeroCódigo: "075",
        "Nome Extenso": "BANCO ABN AMRO CLEARING S.A.",
      },
      {
        "Nome Reduzido": "BCO CARGILL S.A.",
        NúmeroCódigo: "040",
        "Nome Extenso": "Banco Cargill S.A.",
      },
      {
        "Nome Reduzido": "TERRA INVESTIMENTOS DTVM",
        NúmeroCódigo: "307",
        "Nome Extenso": "Terra Investimentos Distribuidora de Títulos e Valores Mobiliários Ltda.",
      },
      {
        "Nome Reduzido": "PAGUEVELOZ IP LTDA.",
        NúmeroCódigo: "517",
        "Nome Extenso": "PAGUEVELOZ INSTITUIÇÃO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "CECM DOS TRAB.PORT. DA G.VITOR",
        NúmeroCódigo: "385",
        "Nome Extenso": "COOPERATIVA DE ECONOMIA E CREDITO MUTUO DOS TRABALHADORES PORTUARIOS DA GRANDE VITORIA - CREDESTIVA.",
      },
      {
        "Nome Reduzido": "SOCINAL S.A. CFI",
        NúmeroCódigo: "425",
        "Nome Extenso": "SOCINAL S.A. - CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "SERVICOOP",
        NúmeroCódigo: "190",
        "Nome Extenso": "SERVICOOP - COOPERATIVA DE CRÉDITO DOS SERVIDORES PÚBLICOS ESTADUAIS E MUNICIPAIS DO RIO GRANDE DO SUL",
      },
      {
        "Nome Reduzido": "OZ CÂMBIO",
        NúmeroCódigo: "296",
        "Nome Extenso": "OZ SOCIEDADE CORRETORA DE CÂMBIO S.A.",
      },
      {
        "Nome Reduzido": "BANCO BRADESCARD",
        NúmeroCódigo: "063",
        "Nome Extenso": "Banco Bradescard S.A.",
      },
      {
        "Nome Reduzido": "NOVA FUTURA CTVM LTDA.",
        NúmeroCódigo: "191",
        "Nome Extenso": "Nova Futura Corretora de Títulos e Valores Mobiliários Ltda.",
      },
      {
        "Nome Reduzido": "INDEPENDÊNCIA CC",
        NúmeroCódigo: "764",
        "Nome Extenso": "INDEPENDÊNCIA COOPERATIVA DE CRÉDITO E INVESTIMENTO - INDEPENDÊNCIA COOPERATIVA DE CRÉDITO",
      },
      {
        "Nome Reduzido": "FIDUCIA SCMEPP LTDA",
        NúmeroCódigo: "382",
        "Nome Extenso": "FIDÚCIA SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LIMITADA.",
      },
      {
        "Nome Reduzido": "GOLDMAN SACHS DO BRASIL BM S.A",
        NúmeroCódigo: "064",
        "Nome Extenso": "GOLDMAN SACHS DO BRASIL BANCO MULTIPLO S.A.",
      },
      {
        "Nome Reduzido": "CIP SA Sitraf",
        NúmeroCódigo: "n/a",
        "Nome Extenso": "CIP S.A",
      },
      {
        "Nome Reduzido": "CREDISIS - CENTRAL DE COOPERATIVAS DE CRÉDITO",
        NúmeroCódigo: "097",
        "Nome Extenso": "CREDISIS - CENTRAL DE COOPERATIVAS DE CRÉDITO",
      },
      {
        "Nome Reduzido": "CCM DESP TRÂNS SC E RS",
        NúmeroCódigo: "016",
        "Nome Extenso": "COOPERATIVA DE CRÉDITO MÚTUO DOS DESPACHANTES DE TRÂNSITO DE SANTA CATARINA E RIO GRANDE DO SUL - SICOOB CREDITRAN",
      },
      {
        "Nome Reduzido": "BCO AFINZ S.A. - BM",
        NúmeroCódigo: "299",
        "Nome Extenso": "BANCO AFINZ S.A. - BANCO MÚLTIPLO",
      },
      {
        "Nome Reduzido": "HBI SCD",
        NúmeroCódigo: "540",
        "Nome Extenso": "HBI SOCIEDADE DE CRÉDITO DIRETO S/A.",
      },
      {
        "Nome Reduzido": "PORTOSEG S.A. CFI",
        NúmeroCódigo: "468",
        "Nome Extenso": "PORTOSEG S.A. - CREDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "BANCO INBURSA",
        NúmeroCódigo: "012",
        "Nome Extenso": "Banco Inbursa S.A.",
      },
      {
        "Nome Reduzido": "BCO DA AMAZONIA S.A.",
        NúmeroCódigo: "003",
        "Nome Extenso": "BANCO DA AMAZONIA S.A.",
      },
      {
        "Nome Reduzido": "CONFIDENCE CC S.A.",
        NúmeroCódigo: "060",
        "Nome Extenso": "CONFIDENCE SOCIEDADE CORRETORA DE CAMBIO S.A.",
      },
      {
        "Nome Reduzido": "BCO DO EST. DO PA S.A.",
        NúmeroCódigo: "037",
        "Nome Extenso": "Banco do Estado do Pará S.A.",
      },
      {
        "Nome Reduzido": "VIA CERTA FINANCIADORA S.A. - CFI",
        NúmeroCódigo: "411",
        "Nome Extenso": "Via Certa Financiadora S.A. - Crédito, Financiamento e Investimentos",
      },
      {
        "Nome Reduzido": "ZEMA CFI S/A",
        NúmeroCódigo: "359",
        "Nome Extenso": "ZEMA CRÉDITO, FINANCIAMENTO E INVESTIMENTO S/A",
      },
      {
        "Nome Reduzido": "CASA CREDITO S.A. SCM",
        NúmeroCódigo: "159",
        "Nome Extenso": "Casa do Crédito S.A. Sociedade de Crédito ao Microempreendedor",
      },
      {
        "Nome Reduzido": "COOPCENTRAL AILOS",
        NúmeroCódigo: "085",
        "Nome Extenso": "Cooperativa Central de Crédito - Ailos",
      },
      {
        "Nome Reduzido": "COOP CREDITAG - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "400",
        "Nome Extenso": "COOPERATIVA DE CRÉDITO, POUPANÇA E SERVIÇOS FINANCEIROS - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "PLANNER SOCIEDADE DE CRÉDITO DIRETO",
        NúmeroCódigo: "410",
        "Nome Extenso": "PLANNER SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "RPW S.A. SCFI",
        NúmeroCódigo: "548",
        "Nome Extenso": "RPW S/A SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "BCO BBI S.A.",
        NúmeroCódigo: "036",
        "Nome Extenso": "Banco Bradesco BBI S.A.",
      },
      {
        "Nome Reduzido": "PICPAY INVEST",
        NúmeroCódigo: "469",
        "Nome Extenso": "PICPAY INVEST DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA",
      },
      {
        "Nome Reduzido": "BCO BRADESCO FINANC. S.A.",
        NúmeroCódigo: "394",
        "Nome Extenso": "Banco Bradesco Financiamentos S.A.",
      },
      {
        "Nome Reduzido": "BCO DO NORDESTE DO BRASIL S.A.",
        NúmeroCódigo: "004",
        "Nome Extenso": "Banco do Nordeste do Brasil S.A.",
      },
      {
        "Nome Reduzido": "HEDGE INVESTMENTS DTVM LTDA.",
        NúmeroCódigo: "458",
        "Nome Extenso": "HEDGE INVESTMENTS DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "BOC BRASIL",
        NúmeroCódigo: "320",
        "Nome Extenso": "BANK OF CHINA (BRASIL) BANCO MÚLTIPLO S/A",
      },
      {
        "Nome Reduzido": "LECCA CFI S.A.",
        NúmeroCódigo: "105",
        "Nome Extenso": "Lecca Crédito, Financiamento e Investimento S/A",
      },
      {
        "Nome Reduzido": "BCO KDB BRASIL S.A.",
        NúmeroCódigo: "076",
        "Nome Extenso": "Banco KDB do Brasil S.A.",
      },
      {
        "Nome Reduzido": "BANCO TOPÁZIO S.A.",
        NúmeroCódigo: "082",
        "Nome Extenso": "BANCO TOPÁZIO S.A.",
      },
      {
        "Nome Reduzido": "HSCM SCMEPP LTDA.",
        NúmeroCódigo: "312",
        "Nome Extenso": "HSCM - SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LTDA.",
      },
      {
        "Nome Reduzido": "VALOR S/A SCFI",
        NúmeroCódigo: "195",
        "Nome Extenso": "VALOR S/A SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "POLOCRED SCMEPP LTDA.",
        NúmeroCódigo: "093",
        "Nome Extenso": "PÓLOCRED SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LTDA.",
      },
      {
        "Nome Reduzido": "CCR DE IBIAM",
        NúmeroCódigo: "391",
        "Nome Extenso": "COOPERATIVA DE CREDITO RURAL DE IBIAM - SULCREDI/IBIAM",
      },
      {
        "Nome Reduzido": "COOP SULCREDI AMPLEA",
        NúmeroCódigo: "273",
        "Nome Extenso": "COOPERATIVA DE CREDITO SULCREDI AMPLEA",
      },
      {
        "Nome Reduzido": "BCO CSF S.A.",
        NúmeroCódigo: "368",
        "Nome Extenso": "Banco CSF S.A.",
      },
      {
        "Nome Reduzido": "CCR DO AGRESTE ALAGOANO - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "673",
        "Nome Extenso": "COOPERATIVA DE CRÉDITO RURAL DO AGRESTE ALAGOANO - COOPERAGRE - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "PAGSEGURO INTERNET IP S.A.",
        NúmeroCódigo: "290",
        "Nome Extenso": "PAGSEGURO INTERNET INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "MONEYCORP BCO DE CÂMBIO S.A.",
        NúmeroCódigo: "259",
        "Nome Extenso": "MONEYCORP BANCO DE CÂMBIO S.A.",
      },
      {
        "Nome Reduzido": "F D GOLD DTVM LTDA",
        NúmeroCódigo: "395",
        "Nome Extenso": "F.D'GOLD - DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "EFÍ S.A. - IP",
        NúmeroCódigo: "364",
        "Nome Extenso": "EFÍ S.A. - INSTITUIÇÃO DE PAGAMENTO",
      },
      {
        "Nome Reduzido": "ICAP DO BRASIL CTVM LTDA.",
        NúmeroCódigo: "157",
        "Nome Extenso": "ICAP do Brasil Corretora de Títulos e Valores Mobiliários Ltda.",
      },
      {
        "Nome Reduzido": "SOCRED SA - SCMEPP",
        NúmeroCódigo: "183",
        "Nome Extenso": "SOCRED S.A. - SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE",
      },
      {
        "Nome Reduzido": "STATE STREET BR S.A. BCO COMERCIAL",
        NúmeroCódigo: "014",
        "Nome Extenso": "STATE STREET BRASIL S.A. - BANCO COMERCIAL",
      },
      {
        "Nome Reduzido": "CARUANA SCFI",
        NúmeroCódigo: "130",
        "Nome Extenso": "CARUANA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "MIDWAY S.A. - SCFI",
        NúmeroCódigo: "358",
        "Nome Extenso": "MIDWAY S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "CODEPE CVC S.A.",
        NúmeroCódigo: "127",
        "Nome Extenso": "Codepe Corretora de Valores e Câmbio S.A.",
      },
      {
        "Nome Reduzido": "PICPAY BANK - BANCO MÚLTIPLO S.A",
        NúmeroCódigo: "079",
        "Nome Extenso": "PICPAY BANK - BANCO MÚLTIPLO S.A",
      },
      {
        "Nome Reduzido": "MASTER BI S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "141",
        "Nome Extenso": "BANCO MASTER DE INVESTIMENTO S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "BANCOSEGURO S.A.",
        NúmeroCódigo: "081",
        "Nome Extenso": "BancoSeguro S.A.",
      },
      {
        "Nome Reduzido": "BCO YAMAHA MOTOR S.A.",
        NúmeroCódigo: "475",
        "Nome Extenso": "Banco Yamaha Motor do Brasil S.A.",
      },
      {
        "Nome Reduzido": "CRESOL CONFEDERAÇÃO",
        NúmeroCódigo: "133",
        "Nome Extenso": "CONFEDERAÇÃO NACIONAL DAS COOPERATIVAS CENTRAIS DE CRÉDITO E ECONOMIA FAMILIAR E SOLIDÁRIA - CRESOL CONFEDERAÇÃO",
      },
      {
        "Nome Reduzido": "GETNET IP",
        NúmeroCódigo: "703",
        "Nome Extenso": "GETNET ADQUIRÊNCIA E SERVIÇOS PARA MEIOS DE PAGAMENTO S.A. INSTITUIÇÃO DE PAGAMENTO",
      },
      {
        "Nome Reduzido": "MERCADO PAGO IP LTDA.",
        NúmeroCódigo: "323",
        "Nome Extenso": "MERCADO PAGO INSTITUIÇÃO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "AF DESENVOLVE SP S.A.",
        NúmeroCódigo: "577",
        "Nome Extenso": "DESENVOLVE SP - AGÊNCIA DE FOMENTO DO ESTADO DE SÃO PAULO S.A.",
      },
      {
        "Nome Reduzido": "BCO AGIBANK S.A.",
        NúmeroCódigo: "121",
        "Nome Extenso": "Banco Agibank S.A.",
      },
      {
        "Nome Reduzido": "BCO DA CHINA BRASIL S.A.",
        NúmeroCódigo: "083",
        "Nome Extenso": "Banco da China Brasil S.A.",
      },
      {
        "Nome Reduzido": "ATTRUS IP S/A",
        NúmeroCódigo: "787",
        "Nome Extenso": "ATTRUS INSTITUIÇÃO DE PAGAMENTO S/A",
      },
      {
        "Nome Reduzido": "GET MONEY CC LTDA.",
        NúmeroCódigo: "138",
        "Nome Extenso": "GET MONEY SOCIEDADE CORRETORA DE CÂMBIO S.A.",
      },
      {
        "Nome Reduzido": "BCO BANDEPE S.A.",
        NúmeroCódigo: "024",
        "Nome Extenso": "Banco Bandepe S.A.",
      },
      {
        "Nome Reduzido": "GLOBAL SCM LTDA",
        NúmeroCódigo: "384",
        "Nome Extenso": "GLOBAL FINANÇAS SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LTDA.",
      },
      {
        "Nome Reduzido": "NEON FINANCEIRA - SCFI S.A.",
        NúmeroCódigo: "426",
        "Nome Extenso": "NEON FINANCEIRA - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A",
      },
      {
        "Nome Reduzido": "MERCADO BITCOIN IP LTDA",
        NúmeroCódigo: "576",
        "Nome Extenso": "MERCADO BITCOIN INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "BSN",
        NúmeroCódigo: "670",
        "Nome Extenso": "BSN PAGAMENTOS INSTITUIÇÃO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "OM DTVM LTDA",
        NúmeroCódigo: "319",
        "Nome Extenso": "OM DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA",
      },
      {
        "Nome Reduzido": "BMP SCMEPP LTDA - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "274",
        "Nome Extenso": "BMP SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E A EMPRESA DE PEQUENO PORTE LTDA. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "BANCO TRAVELEX S.A.",
        NúmeroCódigo: "095",
        "Nome Extenso": "BANCO TRAVELEX S.A.",
      },
      {
        "Nome Reduzido": "BANCO FINAXIS",
        NúmeroCódigo: "094",
        "Nome Extenso": "Banco Finaxis S.A.",
      },
      {
        "Nome Reduzido": "GAZINCRED S.A. SCFI",
        NúmeroCódigo: "478",
        "Nome Extenso": "GAZINCRED S.A. SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "BCO SENFF S.A.",
        NúmeroCódigo: "276",
        "Nome Extenso": "BANCO SENFF S.A.",
      },
      {
        "Nome Reduzido": "SAFETYPAY BRASIL IP LTDA",
        NúmeroCódigo: "780",
        "Nome Extenso": "SAFETYPAY BRASIL INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "MIRAE ASSET (BRASIL) CCTVM LTDA.",
        NúmeroCódigo: "447",
        "Nome Extenso": "MIRAE ASSET (BRASIL) CORRETORA DE CÂMBIO, TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "CONTA PRONTA IP - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "569",
        "Nome Extenso": "CONTA PRONTA INSTITUICAO DE PAGAMENTO LTDA - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "BIZ IP LTDA.",
        NúmeroCódigo: "686",
        "Nome Extenso": "BIZ INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO DO EST. DE SE S.A.",
        NúmeroCódigo: "047",
        "Nome Extenso": "Banco do Estado de Sergipe S.A.",
      },
      {
        "Nome Reduzido": "EBURY BCO DE CÂMBIO S.A.",
        NúmeroCódigo: "144",
        "Nome Extenso": "EBURY BANCO DE CÂMBIO S.A.",
      },
      {
        "Nome Reduzido": "ACESSO SOLUÇÕES DE PAGAMENTO S.A. - INSTITUIÇÃO DE PAGAMENTO",
        NúmeroCódigo: "332",
        "Nome Extenso": "ACESSO SOLUÇÕES DE PAGAMENTO S.A. - INSTITUIÇÃO DE PAGAMENTO",
      },
      {
        "Nome Reduzido": "FITS IP",
        NúmeroCódigo: "450",
        "Nome Extenso": "FITS INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "BR PARTNERS BI",
        NúmeroCódigo: "126",
        "Nome Extenso": "BR Partners Banco de Investimento S.A.",
      },
      {
        "Nome Reduzido": "DOCK IP S.A.",
        NúmeroCódigo: "301",
        "Nome Extenso": "DOCK INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "APEX GROUP DTVM",
        NúmeroCódigo: "173",
        "Nome Extenso": "APEX GROUP DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "OSLO CAPITAL DTVM SA",
        NúmeroCódigo: "331",
        "Nome Extenso": "OSLO CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A",
      },
      {
        "Nome Reduzido": "BCO WESTERN UNION",
        NúmeroCódigo: "119",
        "Nome Extenso": "Banco Western Union do Brasil S.A.",
      },
      {
        "Nome Reduzido": "MAGALUPAY",
        NúmeroCódigo: "396",
        "Nome Extenso": "MAGALUPAY INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "CELCOIN IP S.A.",
        NúmeroCódigo: "509",
        "Nome Extenso": "CELCOIN INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "PARANA BCO S.A.",
        NúmeroCódigo: "254",
        "Nome Extenso": "PARANÁ BANCO S.A.",
      },
      {
        "Nome Reduzido": "BARI CIA HIPOTECÁRIA",
        NúmeroCódigo: "268",
        "Nome Extenso": "BARI COMPANHIA HIPOTECÁRIA",
      },
      {
        "Nome Reduzido": "IUGU IP S.A.",
        NúmeroCódigo: "401",
        "Nome Extenso": "IUGU INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO BOCOM BBM S.A.",
        NúmeroCódigo: "107",
        "Nome Extenso": "Banco Bocom BBM S.A.",
      },
      {
        "Nome Reduzido": "BANCO BESA S.A.",
        NúmeroCódigo: "334",
        "Nome Extenso": "BANCO BESA S.A.",
      },
      {
        "Nome Reduzido": "SOCIAL BANK S/A",
        NúmeroCódigo: "412",
        "Nome Extenso": "SOCIAL BANK BANCO MÚLTIPLO S/A",
      },
      {
        "Nome Reduzido": "BCO WOORI BANK DO BRASIL S.A.",
        NúmeroCódigo: "124",
        "Nome Extenso": "Banco Woori Bank do Brasil S.A.",
      },
      {
        "Nome Reduzido": "FACTA S.A. CFI",
        NúmeroCódigo: "149",
        "Nome Extenso": "Facta Financeira S.A. - Crédito Financiamento e Investimento",
      },
      {
        "Nome Reduzido": "STONE IP S.A.",
        NúmeroCódigo: "197",
        "Nome Extenso": "STONE INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "ID CTVM",
        NúmeroCódigo: "439",
        "Nome Extenso": "ID CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "BK IP S.A.",
        NúmeroCódigo: "690",
        "Nome Extenso": "BK INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "BROKER BRASIL CC LTDA.",
        NúmeroCódigo: "142",
        "Nome Extenso": "Broker Brasil Corretora de Câmbio Ltda.",
      },
      {
        "Nome Reduzido": "PINBANK IP",
        NúmeroCódigo: "529",
        "Nome Extenso": "PINBANK BRASIL INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO NACIONAL",
        NúmeroCódigo: "415",
        "Nome Extenso": "BANCO NACIONAL S.A.",
      },
      {
        "Nome Reduzido": "BCO MERCANTIL DO BRASIL S.A.",
        NúmeroCódigo: "389",
        "Nome Extenso": "Banco Mercantil do Brasil S.A.",
      },
      {
        "Nome Reduzido": "BCO TRIANGULO S.A.",
        NúmeroCódigo: "634",
        "Nome Extenso": "BANCO TRIANGULO S.A.",
      },
      {
        "Nome Reduzido": "ICBC DO BRASIL BM S.A.",
        NúmeroCódigo: "132",
        "Nome Extenso": "ICBC do Brasil Banco Múltiplo S.A.",
      },
      {
        "Nome Reduzido": "PINPAG IP S.A.",
        NúmeroCódigo: "784",
        "Nome Extenso": "PINPAG INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "VIPS CC S.A.",
        NúmeroCódigo: "298",
        "Nome Extenso": "VIPS CORRETORA DE CÂMBIO S.A.",
      },
      {
        "Nome Reduzido": "BMS SCD S.A.",
        NúmeroCódigo: "377",
        "Nome Extenso": "BMS SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "CREFAZ SCMEPP SA",
        NúmeroCódigo: "321",
        "Nome Extenso": "CREFAZ SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E A EMPRESA DE PEQUENO PORTE S.A.",
      },
      {
        "Nome Reduzido": "CLOUDWALK IP S.A.",
        NúmeroCódigo: "542",
        "Nome Extenso": "CLOUDWALK INSTITUIÇÃO DE PAGAMENTO E SERVIÇOS S.A.",
      },
      {
        "Nome Reduzido": "NU PAGAMENTOS - IP",
        NúmeroCódigo: "260",
        "Nome Extenso": "NU PAGAMENTOS S.A. - INSTITUIÇÃO DE PAGAMENTO",
      },
      {
        "Nome Reduzido": "OXY CH",
        NúmeroCódigo: "573",
        "Nome Extenso": "OXY COMPANHIA HIPOTECÁRIA",
      },
      {
        "Nome Reduzido": "CDC SCD S.A.",
        NúmeroCódigo: "470",
        "Nome Extenso": "CDC SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "UBS BB BI S.A.",
        NúmeroCódigo: "129",
        "Nome Extenso": "UBS BB BANCO DE INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "AZIMUT BRASIL DTVM LTDA",
        NúmeroCódigo: "562",
        "Nome Extenso": "AZIMUT BRASIL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA",
      },
      {
        "Nome Reduzido": "BRAZA BANK S.A. BCO DE CÂMBIO",
        NúmeroCódigo: "128",
        "Nome Extenso": "BRAZA BANK S.A. BANCO DE CÂMBIO",
      },
      {
        "Nome Reduzido": "LAMARA SCD S.A.",
        NúmeroCódigo: "416",
        "Nome Extenso": "LAMARA SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "IFOOD PAGO IP",
        NúmeroCódigo: "595",
        "Nome Extenso": "IFOOD PAGO INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "ASAAS IP S.A.",
        NúmeroCódigo: "461",
        "Nome Extenso": "ASAAS GESTÃO FINANCEIRA INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "STARK BANK S.A. - IP",
        NúmeroCódigo: "665",
        "Nome Extenso": "STARK BANK S.A. - INSTITUICAO DE PAGAMENTO",
      },
      {
        "Nome Reduzido": "UNIDA DTVM LTDA",
        NúmeroCódigo: "194",
        "Nome Extenso": "UNIDA DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "SUDACRED SCD S.A.",
        NúmeroCódigo: "538",
        "Nome Extenso": "SUDACRED SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "AVANCARD PROVER IP LTDA",
        NúmeroCódigo: "588",
        "Nome Extenso": "AVANCARD PROVER INSTITUIÇÃO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "BECKER FINANCEIRA SA - CFI",
        NúmeroCódigo: "768",
        "Nome Extenso": "BECKER FINANCEIRA S.A. - CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "PAY4FUN IP S.A.",
        NúmeroCódigo: "561",
        "Nome Extenso": "PAY4FUN INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "NEON PAGAMENTOS S.A. IP",
        NúmeroCódigo: "536",
        "Nome Extenso": "NEON PAGAMENTOS S.A. - INSTITUIÇÃO DE PAGAMENTO",
      },
      {
        "Nome Reduzido": "EBANX IP LTDA.",
        NúmeroCódigo: "383",
        "Nome Extenso": "EBANX INSTITUICAO DE PAGAMENTOS LTDA.",
      },
      {
        "Nome Reduzido": "CARTOS SCD S.A.",
        NúmeroCódigo: "324",
        "Nome Extenso": "CARTOS SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "MAG IP LTDA.",
        NúmeroCódigo: "560",
        "Nome Extenso": "MAG INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "SRM BANK",
        NúmeroCódigo: "533",
        "Nome Extenso": "SRM BANK INSTITUIÇÃO DE PAGAMENTO S/A",
      },
      {
        "Nome Reduzido": "VORTX DTVM LTDA.",
        NúmeroCódigo: "310",
        "Nome Extenso": "VORTX DISTRIBUIDORA DE TITULOS E VALORES MOBILIARIOS LTDA.",
      },
      {
        "Nome Reduzido": "PICPAY",
        NúmeroCódigo: "380",
        "Nome Extenso": "PICPAY INSTITUIçãO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "FLAGSHIP IP LTDA",
        NúmeroCódigo: "566",
        "Nome Extenso": "FLAGSHIP INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "CERC S.A.",
        NúmeroCódigo: "n/a",
        "Nome Extenso": "CERC S.A.",
      },
      {
        "Nome Reduzido": "WILL FINANCEIRA S.A.CFI - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "280",
        "Nome Extenso": "WILL FINANCEIRA S.A. CRÉDITO, FINANCIAMENTO E INVESTIMENTO - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "GUITTA CC LTDA",
        NúmeroCódigo: "146",
        "Nome Extenso": "GUITTA CORRETORA DE CAMBIO LTDA.",
      },
      {
        "Nome Reduzido": "99PAY IP S.A.",
        NúmeroCódigo: "769",
        "Nome Extenso": "99PAY INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "DLOCAL BRASIL IP S.A.",
        NúmeroCódigo: "803",
        "Nome Extenso": "DLOCAL BRASIL INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "PAGARE IP S.A.",
        NúmeroCódigo: "651",
        "Nome Extenso": "PAGARE INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "ZERO IP",
        NúmeroCódigo: "671",
        "Nome Extenso": "ZERO INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "TYCOON TECHNOLOGY IIP S.A",
        NúmeroCódigo: "685",
        "Nome Extenso": "TYCOON TECHNOLOGY INSTITUICAO DE PAGAMENTO S.A",
      },
      {
        "Nome Reduzido": "TRANSFEERA IP S.A.",
        NúmeroCódigo: "593",
        "Nome Extenso": "TRANSFEERA INSTITUIÇÃO DE PAGAMENTO S.A",
      },
      {
        "Nome Reduzido": "BANCO DIGIO",
        NúmeroCódigo: "335",
        "Nome Extenso": "Banco Digio S.A.",
      },
      {
        "Nome Reduzido": "AL5 S.A. SCFI",
        NúmeroCódigo: "349",
        "Nome Extenso": "AL5 S.A. SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "CRED.UFES",
        NúmeroCódigo: "427",
        "Nome Extenso": "COOPERATIVA DE CRÉDITO DOS SERVIDORES DA UNIVERSIDADE FEDERAL DO ESPIRITO SANTO",
      },
      {
        "Nome Reduzido": "REALIZE SCFI S.A.",
        NúmeroCódigo: "374",
        "Nome Extenso": "REALIZE SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "BPY CCTVM S.A.",
        NúmeroCódigo: "271",
        "Nome Extenso": "BPY CORRETORA DE CÂMBIO, TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "HINOVA PAY IP S.A.",
        NúmeroCódigo: "674",
        "Nome Extenso": "HINOVA PAY INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO BANESTES S.A.",
        NúmeroCódigo: "021",
        "Nome Extenso": "BANESTES S.A. BANCO DO ESTADO DO ESPIRITO SANTO",
      },
      {
        "Nome Reduzido": "BCO ABC BRASIL S.A.",
        NúmeroCódigo: "246",
        "Nome Extenso": "Banco ABC Brasil S.A.",
      },
      {
        "Nome Reduzido": "GALAPAGOS DTVM S.A.",
        NúmeroCódigo: "292",
        "Nome Extenso": "GALAPAGOS CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "Balcão B3",
        NúmeroCódigo: "0",
        "Nome Extenso": "Sistema do Balcão B3",
      },
      {
        "Nome Reduzido": "BCO STONEX S.A.",
        NúmeroCódigo: "554",
        "Nome Extenso": "BANCO STONEX S.A.",
      },
      {
        "Nome Reduzido": "CIP SA C3",
        NúmeroCódigo: "n/a",
        "Nome Extenso": "CIP S.A",
      },
      {
        "Nome Reduzido": "Scotiabank Brasil",
        NúmeroCódigo: "751",
        "Nome Extenso": "Scotiabank Brasil S.A. Banco Múltiplo",
      },
      {
        "Nome Reduzido": "SANTANDER CTVM S.A.",
        NúmeroCódigo: "352",
        "Nome Extenso": "SANTANDER CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "BANCO BTG PACTUAL S.A.",
        NúmeroCódigo: "208",
        "Nome Extenso": "Banco BTG Pactual S.A.",
      },
      {
        "Nome Reduzido": "CSDBR",
        NúmeroCódigo: "n/a",
        "Nome Extenso": "CSD CENTRAL DE SERVICOS DE REGISTRO E DEPOSITO AOS MERCADOS FINANCEIRO E DE CAPITAIS S.A.",
      },
      {
        "Nome Reduzido": "BRASIL CASH IP S.A.",
        NúmeroCódigo: "683",
        "Nome Extenso": "BRASIL CASH INSTITUICAO DE PAGAMENTO S.A",
      },
      {
        "Nome Reduzido": "NU FINANCEIRA S.A. CFI",
        NúmeroCódigo: "386",
        "Nome Extenso": "NU FINANCEIRA S.A. - Sociedade de Crédito, Financiamento e Investimento",
      },
      {
        "Nome Reduzido": "CASAS BAHIA PAY IP LTDA.",
        NúmeroCódigo: "675",
        "Nome Extenso": "CASAS BAHIA PAY INSTITUIÇÃO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "PAGPRIME IP",
        NúmeroCódigo: "557",
        "Nome Extenso": "PAGPRIME INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "OKTO IP",
        NúmeroCódigo: "546",
        "Nome Extenso": "OKTO INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO CLASSICO S.A.",
        NúmeroCódigo: "241",
        "Nome Extenso": "BANCO CLASSICO S.A.",
      },
      {
        "Nome Reduzido": "SWAP IP S.A.",
        NúmeroCódigo: "783",
        "Nome Extenso": "SWAP INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "IDEAL CTVM S.A.",
        NúmeroCódigo: "398",
        "Nome Extenso": "IDEAL CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "BCO C6 S.A.",
        NúmeroCódigo: "336",
        "Nome Extenso": "Banco C6 S.A.",
      },
      {
        "Nome Reduzido": "BCO GUANABARA S.A.",
        NúmeroCódigo: "612",
        "Nome Extenso": "Banco Guanabara S.A.",
      },
      {
        "Nome Reduzido": "BCO INDUSTRIAL DO BRASIL S.A.",
        NúmeroCódigo: "604",
        "Nome Extenso": "Banco Industrial do Brasil S.A.",
      },
      {
        "Nome Reduzido": "BCO UBS BRASIL",
        NúmeroCódigo: "505",
        "Nome Extenso": "BANCO UBS (BRASIL) S.A.",
      },
      {
        "Nome Reduzido": "BEETELLER IP LTDA.",
        NúmeroCódigo: "550",
        "Nome Extenso": "BEETELLER INSTITUIÇÃO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "UZZIPAY IP S.A.",
        NúmeroCódigo: "552",
        "Nome Extenso": "UZZIPAY INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "MÊNTORE IP S.A.",
        NúmeroCódigo: "804",
        "Nome Extenso": "MÊNTORE INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "QI SCD S.A.",
        NúmeroCódigo: "329",
        "Nome Extenso": "QI Sociedade de Crédito Direto S.A.",
      },
      {
        "Nome Reduzido": "FAIR SOCIEDADE CC",
        NúmeroCódigo: "196",
        "Nome Extenso": "FAIR SOCIEDADE CORRETORA DE CÂMBIO S.A.",
      },
      {
        "Nome Reduzido": "WE PAY OUT IP LTDA.",
        NúmeroCódigo: "662",
        "Nome Extenso": "WE PAY OUT INSTITUICAO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "EFEX IP",
        NúmeroCódigo: "693",
        "Nome Extenso": "EFEX INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "CREDITAS SCD",
        NúmeroCódigo: "342",
        "Nome Extenso": "Creditas Sociedade de Crédito Direto S.A.",
      },
      {
        "Nome Reduzido": "MERCANTIL FINANCEIRA",
        NúmeroCódigo: "567",
        "Nome Extenso": "MERCANTIL FINANCEIRA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO.",
      },
      {
        "Nome Reduzido": "BCO LA NACION ARGENTINA",
        NúmeroCódigo: "300",
        "Nome Extenso": "Banco de la Nacion Argentina",
      },
      {
        "Nome Reduzido": "CITIBANK N.A.",
        NúmeroCódigo: "477",
        "Nome Extenso": "Citibank N.A.",
      },
      {
        "Nome Reduzido": "BCO CEDULA S.A.",
        NúmeroCódigo: "266",
        "Nome Extenso": "BANCO CEDULA S.A.",
      },
      {
        "Nome Reduzido": "BCO BRADESCO BERJ S.A.",
        NúmeroCódigo: "122",
        "Nome Extenso": "Banco Bradesco BERJ S.A.",
      },
      {
        "Nome Reduzido": "BCO J.P. MORGAN S.A.",
        NúmeroCódigo: "376",
        "Nome Extenso": "BANCO J.P. MORGAN S.A.",
      },
      {
        "Nome Reduzido": "BCO XP S.A.",
        NúmeroCódigo: "348",
        "Nome Extenso": "Banco XP S.A.",
      },
      {
        "Nome Reduzido": "BCO CAIXA GERAL BRASIL S.A.",
        NúmeroCódigo: "473",
        "Nome Extenso": "Banco Caixa Geral - Brasil S.A.",
      },
      {
        "Nome Reduzido": "BCO CITIBANK S.A.",
        NúmeroCódigo: "745",
        "Nome Extenso": "Banco Citibank S.A.",
      },
      {
        "Nome Reduzido": "BCO INDUSCRED DE INVESTIM. S/A",
        NúmeroCódigo: "708",
        "Nome Extenso": "BANCO INDUSCRED DE INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO RODOBENS S.A.",
        NúmeroCódigo: "120",
        "Nome Extenso": "BANCO RODOBENS S.A.",
      },
      {
        "Nome Reduzido": "GOWD IP LTDA.",
        NúmeroCódigo: "677",
        "Nome Extenso": "GOWD INSTITUIÇÃO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "BCO FATOR S.A.",
        NúmeroCódigo: "265",
        "Nome Extenso": "Banco Fator S.A.",
      },
      {
        "Nome Reduzido": "BNDES",
        NúmeroCódigo: "007",
        "Nome Extenso": "BANCO NACIONAL DE DESENVOLVIMENTO ECONOMICO E SOCIAL",
      },
      {
        "Nome Reduzido": "ATIVA S.A. INVESTIMENTOS CCTVM",
        NúmeroCódigo: "188",
        "Nome Extenso": "ATIVA INVESTIMENTOS S.A. CORRETORA DE TÍTULOS, CÂMBIO E VALORES",
      },
      {
        "Nome Reduzido": "BGC LIQUIDEZ DTVM LTDA",
        NúmeroCódigo: "134",
        "Nome Extenso": "BGC LIQUIDEZ DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA",
      },
      {
        "Nome Reduzido": "BANCO MASTER MÚLTIPLO - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "719",
        "Nome Extenso": "BANCO MASTER MÚLTIPLO S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "MASTER S/A CCTVM - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "467",
        "Nome Extenso": "MASTER S/A CORRETORA DE CÂMBIO, TÍTULOS E VALORES MOBILIÁRIOS - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "BANCO MASTER - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "243",
        "Nome Extenso": "BANCO MASTER S/A - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "MOVA SEP S.A.",
        NúmeroCódigo: "774",
        "Nome Extenso": "MOVA SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A.",
      },
      {
        "Nome Reduzido": "LISTO SCD S.A.",
        NúmeroCódigo: "397",
        "Nome Extenso": "LISTO SOCIEDADE DE CREDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "HAITONG BI DO BRASIL S.A.",
        NúmeroCódigo: "078",
        "Nome Extenso": "Haitong Banco de Investimento do Brasil S.A.",
      },
      {
        "Nome Reduzido": "EMCASH SERV FINANC SEP S.A.",
        NúmeroCódigo: "760",
        "Nome Extenso": "EMCASH SERVIÇOS FINANCEIROS SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A.",
      },
      {
        "Nome Reduzido": "ÓTIMO SCD S.A.",
        NúmeroCódigo: "355",
        "Nome Extenso": "ÓTIMO SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "BMP SCD S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "531",
        "Nome Extenso": "BMP SOCIEDADE DE CRÉDITO DIRETO S.A - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "PAGME IP LTDA",
        NúmeroCódigo: "660",
        "Nome Extenso": "PAGME INSTITUIÇÃO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "ISSUER IP LTDA.",
        NúmeroCódigo: "597",
        "Nome Extenso": "ISSUER INSTITUICAO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "CBSF DTVM -EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "528",
        "Nome Extenso": "CBSF DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.- EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "ONEKEY PAYMENTS IP S.A.",
        NúmeroCódigo: "659",
        "Nome Extenso": "ONEKEY PAYMENTS INSTITUICAO DE PAGAMENTO SA",
      },
      {
        "Nome Reduzido": "INCO SEP S.A.",
        NúmeroCódigo: "687",
        "Nome Extenso": "INCO SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A.",
      },
      {
        "Nome Reduzido": "DUFRIO CFI S.A.",
        NúmeroCódigo: "676",
        "Nome Extenso": "DUFRIO FINANCEIRA, CRÉDITO, FINANCIAMENTO E INVESTIMENTOS S.A.",
      },
      {
        "Nome Reduzido": "BEES IP LTDA.",
        NúmeroCódigo: "695",
        "Nome Extenso": "BEES INSTITUICAO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "PLANTAE CFI",
        NúmeroCódigo: "445",
        "Nome Extenso": "PLANTAE S.A. - CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "PROTOTYPE IP S.A.",
        NúmeroCódigo: "788",
        "Nome Extenso": "PROTOTYPE INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "Z1 IP LTDA.",
        NúmeroCódigo: "586",
        "Nome Extenso": "Z1 INSTITUIÇÃO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "UP.P SEP S.A.",
        NúmeroCódigo: "373",
        "Nome Extenso": "UP.P SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A.",
      },
      {
        "Nome Reduzido": "OLIVEIRA TRUST DTVM S.A.",
        NúmeroCódigo: "111",
        "Nome Extenso": "OLIVEIRA TRUST DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIARIOS S.A.",
      },
      {
        "Nome Reduzido": "FINVEST DTVM",
        NúmeroCódigo: "512",
        "Nome Extenso": "FINVEST DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "AGORACRED S/A SCFI",
        NúmeroCódigo: "599",
        "Nome Extenso": "AGORACRED S/A SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "PLACARPAY S.A - SCFI",
        NúmeroCódigo: "516",
        "Nome Extenso": "PLACARPAY S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "BONUSPAGO SCD S.A.",
        NúmeroCódigo: "408",
        "Nome Extenso": "BONUSPAGO SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "PAY IP S.A.",
        NúmeroCódigo: "679",
        "Nome Extenso": "PAY INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "APEX DTVM",
        NúmeroCódigo: "484",
        "Nome Extenso": "APEX DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "COBUCCIO S.A. SCFI",
        NúmeroCódigo: "402",
        "Nome Extenso": "COBUCCIO S/A - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTOS",
      },
      {
        "Nome Reduzido": "SCFI EFÍ S.A.",
        NúmeroCódigo: "507",
        "Nome Extenso": "SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO EFÍ S.A.",
      },
      {
        "Nome Reduzido": "SUMUP SCFI S.A",
        NúmeroCódigo: "404",
        "Nome Extenso": "SUMUP SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "ZIPDIN SCD S.A.",
        NúmeroCódigo: "418",
        "Nome Extenso": "ZIPDIN SOLUÇÕES DIGITAIS SOCIEDADE DE CRÉDITO DIRETO S/A",
      },
      {
        "Nome Reduzido": "SMART SOLUTIONS GROUP IP LTDA",
        NúmeroCódigo: "615",
        "Nome Extenso": "SMART SOLUTIONS GROUP INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "LEND SCD S.A.",
        NúmeroCódigo: "414",
        "Nome Extenso": "LEND SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "DM",
        NúmeroCódigo: "449",
        "Nome Extenso": "DM SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "FIDD DTVM LTDA.",
        NúmeroCódigo: "587",
        "Nome Extenso": "FIDD DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "MERCADO CRÉDITO SCFI S.A.",
        NúmeroCódigo: "518",
        "Nome Extenso": "MERCADO CRÉDITO SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "ACCREDITO SCD S.A.",
        NúmeroCódigo: "406",
        "Nome Extenso": "ACCREDITO - SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "PAGSMILE IP LTDA.",
        NúmeroCódigo: "765",
        "Nome Extenso": "PAGSMILE INSTITUIÇÃO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "CORA SCFI",
        NúmeroCódigo: "403",
        "Nome Extenso": "CORA SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "NUMBRS SCD S.A.",
        NúmeroCódigo: "419",
        "Nome Extenso": "NUMBRS SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "DELFINANCE SCD S.A.",
        NúmeroCódigo: "435",
        "Nome Extenso": "DELFINANCE SOCIEDADE DE CREDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "V3 IP S.A.",
        NúmeroCódigo: "770",
        "Nome Extenso": "V3 INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO DES. DE MG S.A.",
        NúmeroCódigo: "805",
        "Nome Extenso": "BANCO DE DESENVOLVIMENTO DE MINAS GERAIS S.A.-BDMG",
      },
      {
        "Nome Reduzido": "MULTICRED SCD S.A.",
        NúmeroCódigo: "544",
        "Nome Extenso": "MULTICRED SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "CC LAR CREDI",
        NúmeroCódigo: "421",
        "Nome Extenso": "LAR COOPERATIVA DE CRÉDITO - LAR CREDI",
      },
      {
        "Nome Reduzido": "OCTA SCD S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "443",
        "Nome Extenso": "OCTA SOCIEDADE DE CRÉDITO DIRETO S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "OPEA SCD",
        NúmeroCódigo: "535",
        "Nome Extenso": "OPEA SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "UY3 SCD S/A",
        NúmeroCódigo: "457",
        "Nome Extenso": "UY3 SOCIEDADE DE CRÉDITO DIRETO S/A",
      },
      {
        "Nome Reduzido": "CREDSYSTEM SCD S.A.",
        NúmeroCódigo: "428",
        "Nome Extenso": "CREDSYSTEM SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "HEMERA DTVM LTDA.",
        NúmeroCódigo: "448",
        "Nome Extenso": "HEMERA DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "CREDIFIT SCD S.A.",
        NúmeroCódigo: "452",
        "Nome Extenso": "CREDIFIT SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "CACTVS IP S.A.",
        NúmeroCódigo: "596",
        "Nome Extenso": "CACTVS INSTITUICAO DE PAGAMENTO S.A",
      },
      {
        "Nome Reduzido": "FFCRED SCD S.A.",
        NúmeroCódigo: "510",
        "Nome Extenso": "FFCRED SOCIEDADE DE CRÉDITO DIRETO S.A..",
      },
      {
        "Nome Reduzido": "STARK SCD S.A.",
        NúmeroCódigo: "462",
        "Nome Extenso": "STARK SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "CAPITAL CONSIG SCD S.A.",
        NúmeroCódigo: "465",
        "Nome Extenso": "CAPITAL CONSIG SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "GIRO - SCD S/A",
        NúmeroCódigo: "636",
        "Nome Extenso": "GIRO - SOCIEDADE DE CRÉDITO DIRETO S/A",
      },
      {
        "Nome Reduzido": "PROTEGE CASH",
        NúmeroCódigo: "563",
        "Nome Extenso": "PROTEGE CASH INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "SAYGO CC S.A.",
        NúmeroCódigo: "556",
        "Nome Extenso": "SAYGO SOCIEDADE CORRETORA DE CÂMBIO S.A.",
      },
      {
        "Nome Reduzido": "FOURTRADE COR. DE CAMBIO LTDA",
        NúmeroCódigo: "305",
        "Nome Extenso": "FOURTRADE CORRETORA DE CÂMBIO LTDA.",
      },
      {
        "Nome Reduzido": "AZUMI DTVM",
        NúmeroCódigo: "463",
        "Nome Extenso": "AZUMI DISTRIBUIDORA DE TíTULOS E VALORES MOBILIáRIOS LTDA.",
      },
      {
        "Nome Reduzido": "REPASSES FINANCEIROS E SOLUCOES TECNOLOGICAS IP S.A.",
        NúmeroCódigo: "590",
        "Nome Extenso": "REPASSES FINANCEIROS E SOLUCOES TECNOLOGICAS INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "J17 - SCD S/A",
        NúmeroCódigo: "451",
        "Nome Extenso": "J17 - SOCIEDADE DE CRÉDITO DIRETO S/A",
      },
      {
        "Nome Reduzido": "TRINUS SCD S.A.",
        NúmeroCódigo: "444",
        "Nome Extenso": "TRINUS SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "LIONS TRUST DTVM",
        NúmeroCódigo: "519",
        "Nome Extenso": "LIONS TRUST DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "RENDIMENTO SCD",
        NúmeroCódigo: "808",
        "Nome Extenso": "RENDIMENTO SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "MÉRITO DTVM LTDA.",
        NúmeroCódigo: "454",
        "Nome Extenso": "MÉRITO DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "UNAVANTI SCD S/A",
        NúmeroCódigo: "460",
        "Nome Extenso": "UNAVANTI SOCIEDADE DE CRÉDITO DIRETO S/A",
      },
      {
        "Nome Reduzido": "RJI",
        NúmeroCódigo: "506",
        "Nome Extenso": "RJI CORRETORA DE TITULOS E VALORES MOBILIARIOS LTDA",
      },
      {
        "Nome Reduzido": "ARTTA SCD",
        NúmeroCódigo: "482",
        "Nome Extenso": "ARTTA SOCIEDADE DE CRÉDITO DIRETO S.A",
      },
      {
        "Nome Reduzido": "BNY MELLON BCO S.A.",
        NúmeroCódigo: "017",
        "Nome Extenso": "BNY Mellon Banco S.A.",
      },
      {
        "Nome Reduzido": "BANSUR JM SCD S.A.",
        NúmeroCódigo: "759",
        "Nome Extenso": "BANSUR JM SOCIEDADE DE CRÉDITO DIRETO S/A",
      },
      {
        "Nome Reduzido": "PEFISA S.A. - C.F.I.",
        NúmeroCódigo: "174",
        "Nome Extenso": "PEFISA S.A. - CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "SUPERLÓGICA SCD S.A.",
        NúmeroCódigo: "481",
        "Nome Extenso": "SUPERLÓGICA SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "KIKAI SCD S.A.",
        NúmeroCódigo: "688",
        "Nome Extenso": "KIKAI SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "PEAK SEP S.A.",
        NúmeroCódigo: "521",
        "Nome Extenso": "PEAK SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A.",
      },
      {
        "Nome Reduzido": "BR-CAPITAL DTVM S.A.",
        NúmeroCódigo: "433",
        "Nome Extenso": "BR-CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "BCO LA PROVINCIA B AIRES BCE",
        NúmeroCódigo: "495",
        "Nome Extenso": "Banco de La Provincia de Buenos Aires",
      },
      {
        "Nome Reduzido": "HR DIGITAL SCD",
        NúmeroCódigo: "523",
        "Nome Extenso": "HR DIGITAL - SOCIEDADE DE CRÉDITO DIRETO S/A",
      },
      {
        "Nome Reduzido": "ATUAL CC LTDA",
        NúmeroCódigo: "794",
        "Nome Extenso": "ATUAL SOCIEDADE CORRETORA DE CÂMBIO LTDA",
      },
      {
        "Nome Reduzido": "ATICCA SCD S.A.",
        NúmeroCódigo: "527",
        "Nome Extenso": "ATICCA - SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "ONCRED - SCD S.A.",
        NúmeroCódigo: "776",
        "Nome Extenso": "ONCRED - SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "FESTOR IP LTDA.",
        NúmeroCódigo: "704",
        "Nome Extenso": "FESTOR INSTITUIÇÃO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "MAGNUM SCD",
        NúmeroCódigo: "511",
        "Nome Extenso": "MAGNUM SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "SOMAPAY SCD S.A.",
        NúmeroCódigo: "520",
        "Nome Extenso": "SOMAPAY SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "ATF SCD S.A.",
        NúmeroCódigo: "513",
        "Nome Extenso": "ATF SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "ACTUAL DTVM S.A.",
        NúmeroCódigo: "663",
        "Nome Extenso": "ACTUAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "NIXFIN SCD",
        NúmeroCódigo: "792",
        "Nome Extenso": "NIXFIN SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "JM SCC LTDA",
        NúmeroCódigo: "697",
        "Nome Extenso": "JM SOCIEDADE CORRETORA DE CÂMBIO LTDA.",
      },
      {
        "Nome Reduzido": "BANCO GENIAL",
        NúmeroCódigo: "125",
        "Nome Extenso": "BANCO GENIAL S.A.",
      },
      {
        "Nome Reduzido": "BBVA BRASIL BI S.A.",
        NúmeroCódigo: "496",
        "Nome Extenso": "BBVA BRASIL BANCO DE INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "BNK DIGITAL SCD S.A.",
        NúmeroCódigo: "547",
        "Nome Extenso": "BNK DIGITAL SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "MAPS IP LTDA.",
        NúmeroCódigo: "592",
        "Nome Extenso": "INSTITUIÇÃO DE PAGAMENTOS MAPS LTDA.",
      },
      {
        "Nome Reduzido": "FIDEM SCD S/A",
        NúmeroCódigo: "678",
        "Nome Extenso": "FIDEM SOCIEDADE DE CRÉDITO DIRETO S/A",
      },
      {
        "Nome Reduzido": "FUTURO SCD",
        NúmeroCódigo: "532",
        "Nome Extenso": "FUTURO SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "SELECT CREDIT SCMEPP LTDA.",
        NúmeroCódigo: "537",
        "Nome Extenso": "SELECT CREDIT SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LTDA.",
      },
      {
        "Nome Reduzido": "WNT CAPITAL DTVM",
        NúmeroCódigo: "524",
        "Nome Extenso": "WNT CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "IDEA MAKER IP LTDA",
        NúmeroCódigo: "476",
        "Nome Extenso": "IDEA MAKER INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "MONETARIE SCD",
        NúmeroCódigo: "526",
        "Nome Extenso": "MONETARIE SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "MONERY IP S.A.",
        NúmeroCódigo: "682",
        "Nome Extenso": "MONERY INSTITUICAO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "JPMORGAN CHASE BANK",
        NúmeroCódigo: "488",
        "Nome Extenso": "JPMorgan Chase Bank, National Association",
      },
      {
        "Nome Reduzido": "TRANSFERO IP LTDA.",
        NúmeroCódigo: "669",
        "Nome Extenso": "TRANSFERO INSTITUICAO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "CONTAAZUL IP LTDA.",
        NúmeroCódigo: "775",
        "Nome Extenso": "CONTAAZUL INSTITUICAO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "RED SCD S.A.",
        NúmeroCódigo: "522",
        "Nome Extenso": "RED SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "SER FINANCE SCD S.A.",
        NúmeroCódigo: "530",
        "Nome Extenso": "SER FINANCE SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "DGBK CREDIT S.A. - SOCIEDADE DE CRÉDITO DIRETO.",
        NúmeroCódigo: "575",
        "Nome Extenso": "DGBK CREDIT S.A. - SOCIEDADE DE CRÉDITO DIRETO.",
      },
      {
        "Nome Reduzido": "CELCOIN SCD",
        NúmeroCódigo: "668",
        "Nome Extenso": "CELCOIN SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "ASA SCFI S.A.",
        NúmeroCódigo: "594",
        "Nome Extenso": "ASA SOCIEDADE DE CRÉDITO FINANCIAMENTO E INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "PERCAPITAL SCD S.A.",
        NúmeroCódigo: "553",
        "Nome Extenso": "PERCAPITAL SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "A55 SCD S.A.",
        NúmeroCódigo: "574",
        "Nome Extenso": "A55 SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "ASAAS CFI S.A",
        NúmeroCódigo: "796",
        "Nome Extenso": "ASAAS SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO ANDBANK S.A.",
        NúmeroCódigo: "065",
        "Nome Extenso": "Banco AndBank (Brasil) S.A.",
      },
      {
        "Nome Reduzido": "VERT DTVM LTDA.",
        NúmeroCódigo: "551",
        "Nome Extenso": "VERT DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA",
      },
      {
        "Nome Reduzido": "KANASTRA CFI",
        NúmeroCódigo: "559",
        "Nome Extenso": "KANASTRA FINANCEIRA S.A, CREDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "QUADRA SCD",
        NúmeroCódigo: "579",
        "Nome Extenso": "QUADRA SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "TRIO IP LTDA.",
        NúmeroCódigo: "619",
        "Nome Extenso": "TRIO INSTITUICAO DE PAGAMENTO LTDA.",
      },
      {
        "Nome Reduzido": "LOAN BRASIL SCD S.A.",
        NúmeroCódigo: "696",
        "Nome Extenso": "LOAN BRASIL SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "MONTE BRAVO CTVM S.A.",
        NúmeroCódigo: "571",
        "Nome Extenso": "MONTE BRAVO CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "LEVYCAM CCV LTDA",
        NúmeroCódigo: "145",
        "Nome Extenso": "LEVYCAM - CORRETORA DE CAMBIO E VALORES LTDA.",
      },
      {
        "Nome Reduzido": "BANCO BMG CONSIGNADO S.A.",
        NúmeroCódigo: "250",
        "Nome Extenso": "BANCO BMG CONSIGNADO S.A.",
      },
      {
        "Nome Reduzido": "KONECT SCD S/A",
        NúmeroCódigo: "598",
        "Nome Extenso": "KONECT SOCIEDADE DE CRÉDITO DIRETO S/A",
      },
      {
        "Nome Reduzido": "MT IP S.A.",
        NúmeroCódigo: "681",
        "Nome Extenso": "MT INSTITUICAO DE PAGAMENTO SA",
      },
      {
        "Nome Reduzido": "SETHI SCD SA",
        NúmeroCódigo: "585",
        "Nome Extenso": "SETHI SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "INTEGRAÇÃO DE CRÉDITO E COBRANÇA SCD",
        NúmeroCódigo: "701",
        "Nome Extenso": "INTEGRAÇÃO DE CRÉDITO E COBRANÇA SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "G5 SCD SA",
        NúmeroCódigo: "589",
        "Nome Extenso": "G5 SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "REVOLUT SCD S.A.",
        NúmeroCódigo: "620",
        "Nome Extenso": "REVOLUT SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "ALL IN CRED SCD S.A.",
        NúmeroCódigo: "572",
        "Nome Extenso": "ALL IN CRED SOCIEDADE DE CREDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "BANCO TRATON BRASIL S.A.",
        NúmeroCódigo: "795",
        "Nome Extenso": "BANCO TRATON BRASIL S.A.",
      },
      {
        "Nome Reduzido": "AWX BRASIL IP LTDA.",
        NúmeroCódigo: "786",
        "Nome Extenso": "AWX BRASIL INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "SANTS SCD S.A.",
        NúmeroCódigo: "614",
        "Nome Extenso": "SANTS SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "Z-ON SCD S.A.",
        NúmeroCódigo: "632",
        "Nome Extenso": "Z-ON SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "LB PAY IP LTDA",
        NúmeroCódigo: "766",
        "Nome Extenso": "LB PAY INSTITUIÇÃO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "LA FINTECA IP LTDA",
        NúmeroCódigo: "785",
        "Nome Extenso": "LA FINTECA INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "STONE CFI S.A.",
        NúmeroCódigo: "672",
        "Nome Extenso": "STONE SOCIEDADE DE CREDITO, FINANCIAMENTO E INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO HSBC S.A.",
        NúmeroCódigo: "269",
        "Nome Extenso": "BANCO HSBC S.A.",
      },
      {
        "Nome Reduzido": "CONTA SIMPLES SCD S.A.",
        NúmeroCódigo: "023",
        "Nome Extenso": "CONTA SIMPLES SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "MW IP LTDA. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "700",
        "Nome Extenso": "MW INSTITUICAO DE PAGAMENTO LTDA - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "URBANO S.A. SCFI",
        NúmeroCódigo: "761",
        "Nome Extenso": "URBANO S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "KIWIFY IP",
        NúmeroCódigo: "773",
        "Nome Extenso": "KIWIFY INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "MAX IP",
        NúmeroCódigo: "790",
        "Nome Extenso": "MAX INSTITUIÇÃO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "BCO ARBI S.A.",
        NúmeroCódigo: "213",
        "Nome Extenso": "Banco Arbi S.A.",
      },
      {
        "Nome Reduzido": "Câmara B3",
        NúmeroCódigo: "0",
        "Nome Extenso": "Câmara B3",
      },
      {
        "Nome Reduzido": "321 SCD S.A.",
        NúmeroCódigo: "644",
        "Nome Extenso": "321 SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "WOOVI IP LTDA.",
        NúmeroCódigo: "694",
        "Nome Extenso": "WOOVI INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "INTESA SANPAOLO BRASIL S.A. BM",
        NúmeroCódigo: "139",
        "Nome Extenso": "Intesa Sanpaolo Brasil S.A. - Banco Múltiplo",
      },
      {
        "Nome Reduzido": "FREEX SCC S.A.",
        NúmeroCódigo: "661",
        "Nome Extenso": "FREEX SOCIEDADE CORRETORA DE CÂMBIO S.A.",
      },
      {
        "Nome Reduzido": "DELTA GLOBAL SCD S.A.",
        NúmeroCódigo: "680",
        "Nome Extenso": "DELTA GLOBAL SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "VUE IP S.A.",
        NúmeroCódigo: "763",
        "Nome Extenso": "VUE INSTITUIÇÃO DE PAGAMENTO S.A.",
      },
      {
        "Nome Reduzido": "ZYDI",
        NúmeroCódigo: "692",
        "Nome Extenso": "ZYDI SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "HARMOS S.A. - SCFI",
        NúmeroCódigo: "684",
        "Nome Extenso": "HARMOS S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "APUSDIGITAL IP LTDA.",
        NúmeroCódigo: "789",
        "Nome Extenso": "APUSDIGITAL INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "WX IP LTDA.",
        NúmeroCódigo: "771",
        "Nome Extenso": "WX INSTITUICAO DE PAGAMENTO LTDA",
      },
      {
        "Nome Reduzido": "BCO TRICURY S.A.",
        NúmeroCódigo: "018",
        "Nome Extenso": "Banco Tricury S.A.",
      },
      {
        "Nome Reduzido": "BASE DTVM",
        NúmeroCódigo: "781",
        "Nome Extenso": "BASE DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA.",
      },
      {
        "Nome Reduzido": "BCO SAFRA S.A.",
        NúmeroCódigo: "422",
        "Nome Extenso": "Banco Safra S.A.",
      },
      {
        "Nome Reduzido": "BIT SCD S.A.",
        NúmeroCódigo: "698",
        "Nome Extenso": "BIT SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "BANCO LETSBANK S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "630",
        "Nome Extenso": "BANCO LETSBANK S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "BCO FIBRA S.A.",
        NúmeroCódigo: "224",
        "Nome Extenso": "Banco Fibra S.A.",
      },
      {
        "Nome Reduzido": "PB SCD",
        NúmeroCódigo: "778",
        "Nome Extenso": "PB SOCIEDADE DE CREDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "BCO VOLKSWAGEN S.A",
        NúmeroCódigo: "393",
        "Nome Extenso": "Banco Volkswagen S.A.",
      },
      {
        "Nome Reduzido": "BCO LUSO BRASILEIRO S.A.",
        NúmeroCódigo: "600",
        "Nome Extenso": "Banco Luso Brasileiro S.A.",
      },
      {
        "Nome Reduzido": "BCO GM S.A.",
        NúmeroCódigo: "390",
        "Nome Extenso": "BANCO GM S.A.",
      },
      {
        "Nome Reduzido": "BANCO PAN",
        NúmeroCódigo: "623",
        "Nome Extenso": "Banco Pan S.A.",
      },
      {
        "Nome Reduzido": "99PAY SCFI",
        NúmeroCódigo: "810",
        "Nome Extenso": "99PAY SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "BFC SCD S.A.",
        NúmeroCódigo: "699",
        "Nome Extenso": "BFC SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "BCO VOTORANTIM S.A.",
        NúmeroCódigo: "655",
        "Nome Extenso": "Banco Votorantim S.A.",
      },
      {
        "Nome Reduzido": "BCO ITAUBANK S.A.",
        NúmeroCódigo: "479",
        "Nome Extenso": "Banco ItauBank S.A.",
      },
      {
        "Nome Reduzido": "BCO MUFG BRASIL S.A.",
        NúmeroCódigo: "456",
        "Nome Extenso": "Banco MUFG Brasil S.A.",
      },
      {
        "Nome Reduzido": "BCO SUMITOMO MITSUI BRASIL S.A.",
        NúmeroCódigo: "464",
        "Nome Extenso": "Banco Sumitomo Mitsui Brasileiro S.A.",
      },
      {
        "Nome Reduzido": "ITAÚ UNIBANCO S.A.",
        NúmeroCódigo: "341",
        "Nome Extenso": "ITAÚ UNIBANCO S.A.",
      },
      {
        "Nome Reduzido": "BCO BRADESCO S.A.",
        NúmeroCódigo: "237",
        "Nome Extenso": "Banco Bradesco S.A.",
      },
      {
        "Nome Reduzido": "BCO MERCEDES-BENZ S.A.",
        NúmeroCódigo: "381",
        "Nome Extenso": "BANCO MERCEDES-BENZ DO BRASIL S.A.",
      },
      {
        "Nome Reduzido": "OMNI BANCO S.A.",
        NúmeroCódigo: "613",
        "Nome Extenso": "Omni Banco S.A.",
      },
      {
        "Nome Reduzido": "BCO SOFISA S.A.",
        NúmeroCódigo: "637",
        "Nome Extenso": "BANCO SOFISA S.A.",
      },
      {
        "Nome Reduzido": "Câmbio B3",
        NúmeroCódigo: "0",
        "Nome Extenso": "Câmara de Câmbio B3",
      },
      {
        "Nome Reduzido": "MAGALUPAY SCFI S.A.",
        NúmeroCódigo: "793",
        "Nome Extenso": "MAGALUPAY - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "BM PLENO S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "653",
        "Nome Extenso": "BANCO PLENO S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "BCO CREFISA S.A.",
        NúmeroCódigo: "069",
        "Nome Extenso": "Banco Crefisa S.A.",
      },
      {
        "Nome Reduzido": "BCO MIZUHO S.A.",
        NúmeroCódigo: "370",
        "Nome Extenso": "Banco Mizuho do Brasil S.A.",
      },
      {
        "Nome Reduzido": "BANCO INVESTCRED UNIBANCO S.A.",
        NúmeroCódigo: "249",
        "Nome Extenso": "Banco Investcred Unibanco S.A.",
      },
      {
        "Nome Reduzido": "BCO BMG S.A.",
        NúmeroCódigo: "318",
        "Nome Extenso": "Banco BMG S.A.",
      },
      {
        "Nome Reduzido": "BCO C6 CONSIG",
        NúmeroCódigo: "626",
        "Nome Extenso": "BANCO C6 CONSIGNADO S.A.",
      },
      {
        "Nome Reduzido": "AVENUE SECURITIES BI S.A.",
        NúmeroCódigo: "508",
        "Nome Extenso": "AVENUE SECURITIES BANCO DE INVESTIMENTO S.A.",
      },
      {
        "Nome Reduzido": "BCO SOCIETE GENERALE BRASIL",
        NúmeroCódigo: "366",
        "Nome Extenso": "BANCO SOCIETE GENERALE BRASIL S.A.",
      },
      {
        "Nome Reduzido": "NEON CTVM S.A.",
        NúmeroCódigo: "113",
        "Nome Extenso": "NEON CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "TULLETT PREBON BRASIL CVC LTDA",
        NúmeroCódigo: "131",
        "Nome Extenso": "TULLETT PREBON BRASIL CORRETORA DE VALORES E CÂMBIO LTDA",
      },
      {
        "Nome Reduzido": "UBS (BRASIL) CORRETORA DE VALORES S.A.",
        NúmeroCódigo: "011",
        "Nome Extenso": "UBS (BRASIL) CORRETORA DE VALORES S.A.",
      },
      {
        "Nome Reduzido": "BCO PAULISTA S.A.",
        NúmeroCódigo: "611",
        "Nome Extenso": "Banco Paulista S.A.",
      },
      {
        "Nome Reduzido": "BOFA MERRILL LYNCH BM S.A.",
        NúmeroCódigo: "755",
        "Nome Extenso": "Bank of America Merrill Lynch Banco Múltiplo S.A.",
      },
      {
        "Nome Reduzido": "CREDISAN CC",
        NúmeroCódigo: "089",
        "Nome Extenso": "CREDISAN COOPERATIVA DE CRÉDITO",
      },
      {
        "Nome Reduzido": "BCO PINE S.A.",
        NúmeroCódigo: "643",
        "Nome Extenso": "Banco Pine S.A.",
      },
      {
        "Nome Reduzido": "NU INVESTIMENTOS S.A. - CTVM",
        NúmeroCódigo: "140",
        "Nome Extenso": "NU INVESTIMENTOS S.A. - CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS",
      },
      {
        "Nome Reduzido": "BCO DAYCOVAL S.A",
        NúmeroCódigo: "707",
        "Nome Extenso": "Banco Daycoval S.A.",
      },
      {
        "Nome Reduzido": "CAROL DTVM LTDA.",
        NúmeroCódigo: "288",
        "Nome Extenso": "CAROL DISTRIBUIDORA DE TITULOS E VALORES MOBILIARIOS LTDA.",
      },
      {
        "Nome Reduzido": "QORE",
        NúmeroCódigo: "767",
        "Nome Extenso": "QORE DISTRIBUIDORA DE TITULOS E VALORES MOBILIÁRIOS LTDA",
      },
      {
        "Nome Reduzido": "QI CTVM S.A.",
        NúmeroCódigo: "363",
        "Nome Extenso": "QI CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "WARREN RENA DTVM",
        NúmeroCódigo: "101",
        "Nome Extenso": "WARREN RENA DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA",
      },
      {
        "Nome Reduzido": "DEUTSCHE BANK S.A.BCO ALEMAO",
        NúmeroCódigo: "487",
        "Nome Extenso": "DEUTSCHE BANK S.A. - BANCO ALEMAO",
      },
      {
        "Nome Reduzido": "BANCO BMG SOLUÇÕES FINANCEIRAS S.A.",
        NúmeroCódigo: "233",
        "Nome Extenso": "BANCO BMG SOLUÇÕES FINANCEIRAS S.A.",
      },
      {
        "Nome Reduzido": "MULTIPLIKE FINANCEIRA S.A. SCFI",
        NúmeroCódigo: "791",
        "Nome Extenso": "MULTIPLIKE FINANCEIRA S.A. SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO",
      },
      {
        "Nome Reduzido": "ANKOR CFI S.A.",
        NúmeroCódigo: "564",
        "Nome Extenso": "ANKOR CAPITAL - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S/A",
      },
      {
        "Nome Reduzido": "GUARDIAN SCD S.A.",
        NúmeroCódigo: "807",
        "Nome Extenso": "GUARDIAN SOCIEDADE DE CRÉDITO DIRETO S.A.",
      },
      {
        "Nome Reduzido": "TRUSTEE DTVM LTDA. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
        NúmeroCódigo: "438",
        "Nome Extenso": "TRUSTEE DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA. - EM LIQUIDAÇÃO EXTRAJUDICIAL",
      },
      {
        "Nome Reduzido": "BINANCE BRASIL",
        NúmeroCódigo: "365",
        "Nome Extenso": "BINANCE BRASIL CORRETORA DE CÂMBIO E VALORES MOBILIÁRIOS S.A.",
      },
      {
        "Nome Reduzido": "BCO RENDIMENTO S.A.",
        NúmeroCódigo: "633",
        "Nome Extenso": "Banco Rendimento S.A.",
      },
      {
        "Nome Reduzido": "BCO BS2 S.A.",
        NúmeroCódigo: "218",
        "Nome Extenso": "Banco BS2 S.A.",
      },
      {
        "Nome Reduzido": "LASTRO RDV DTVM LTDA",
        NúmeroCódigo: "293",
        "Nome Extenso": "Lastro RDV Distribuidora de Títulos e Valores Mobiliários Ltda.",
      },
      {
        "Nome Reduzido": "EXIM SCC",
        NúmeroCódigo: "514",
        "Nome Extenso": "EXIM SOCIEDADE CORRETORA DE CÂMBIO LTDA",
      },
      {
        "Nome Reduzido": "BT CC LTDA.",
        NúmeroCódigo: "080",
        "Nome Extenso": "BT CORRETORA DE CÂMBIO LTDA.",
      },
      {
        "Nome Reduzido": "ÁGORA CTVM S.A.",
        NúmeroCódigo: "565",
        "Nome Extenso": "ÁGORA CORRETORA DE TITULOS E VALORES MOBILIARIOS S.A.",
      },
      {
        "Nome Reduzido": "NOVO BCO CONTINENTAL S.A. - BM",
        NúmeroCódigo: "753",
        "Nome Extenso": "Novo Banco Continental S.A. - Banco Múltiplo",
      },
      {
        "Nome Reduzido": "BCO CRÉDIT AGRICOLE BR S.A.",
        NúmeroCódigo: "222",
        "Nome Extenso": "BANCO CRÉDIT AGRICOLE BRASIL S.A.",
      },
      {
        "Nome Reduzido": "CCR COOPAVEL",
        NúmeroCódigo: "281",
        "Nome Extenso": "Cooperativa de Crédito Rural Coopavel",
      },
      {
        "Nome Reduzido": "BANCO SISTEMA",
        NúmeroCódigo: "754",
        "Nome Extenso": "Banco Sistema S.A.",
      },
      {
        "Nome Reduzido": "BCO VR S.A.",
        NúmeroCódigo: "610",
        "Nome Extenso": "Banco VR S.A.",
      },
      {
        "Nome Reduzido": "OURIBANK S.A.",
        NúmeroCódigo: "712",
        "Nome Extenso": "OURIBANK S.A. BANCO MÚLTIPLO",
      },
      {
        "Nome Reduzido": "CREDICOAMO",
        NúmeroCódigo: "010",
        "Nome Extenso": "CREDICOAMO CREDITO RURAL COOPERATIVA",
      },
      {
        "Nome Reduzido": "COOP CREDI&GENTE",
        NúmeroCódigo: "440",
        "Nome Extenso": "CREDI&GENTE - COOPERATIVA DE CRÉDITO E INVESTIMENTOS",
      },
      {
        "Nome Reduzido": "RB INVESTIMENTOS DTVM LTDA.",
        NúmeroCódigo: "283",
        "Nome Extenso": "RB INVESTIMENTOS DISTRIBUIDORA DE TITULOS E VALORES MOBILIARIOS LIMITADA",
      },
      {
        "Nome Reduzido": "BCO SANTANDER (BRASIL) S.A.",
        NúmeroCódigo: "033",
        "Nome Extenso": "BANCO SANTANDER (BRASIL) S.A.",
      },
      {
        "Nome Reduzido": "DM SCFI",
        NúmeroCódigo: "646",
        "Nome Extenso": "DM SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A",
      },
      {
        "Nome Reduzido": "BANCO JOHN DEERE S.A.",
        NúmeroCódigo: "217",
        "Nome Extenso": "Banco John Deere S.A.",
      },
      {
        "Nome Reduzido": "BCO DO ESTADO DO RS S.A.",
        NúmeroCódigo: "041",
        "Nome Extenso": "Banco do Estado do Rio Grande do Sul S.A.",
      },
      {
        "Nome Reduzido": "COOPCRECE",
        NúmeroCódigo: "543",
        "Nome Extenso": "COOPERATIVA DE ECONOMIA E CRÉDITO MÚTUO DOS ELETRICITÁRIOS E DOS TRABALHADORES DAS EMPRESAS DO SETOR DE ENERGIA - COOPCRECE",
      },
      {
        "Nome Reduzido": "BCO DIGIMAIS S.A.",
        NúmeroCódigo: "654",
        "Nome Extenso": "BANCO DIGIMAIS S.A.",
      },
      {
        "Nome Reduzido": "BANCO ORIGINAL",
        NúmeroCódigo: "212",
        "Nome Extenso": "Banco Original S.A.",
      },
      {
        "Nome Reduzido": "EFX CC LTDA.",
        NúmeroCódigo: "289",
        "Nome Extenso": "EFX CORRETORA DE CÂMBIO LTDA.",
      },
    ];
  }
}
