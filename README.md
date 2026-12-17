<div align="center">

# kehila · קהילה

> **קהילה** — _congregação, comunidade, assembleia_  
> Palavra de origem hebraica que descreve um povo reunido com propósito.

---

**Kehila** é uma aplicação para gestão de igrejas e congregações,  
pensada para simplificar o dia a dia de líderes e equipes administrativas.

</div>

---

## Sobre o projeto

Kehila nasceu com o objetivo de centralizar e facilitar a gestão de comunidades religiosas, oferecendo ferramentas que ajudam líderes a se concentrarem no que realmente importa: as pessoas.

## Funcionalidades _(planejadas)_

- [ ] Cadastro de membros
- [ ] Gestão de células / grupos
- [ ] Controle de presença
- [ ] Comunicados e avisos
- [ ] Gestão financeira / dízimos
- [ ] Relatórios e dashboards
- [ ] Incrições para eventos

## Módulo Imóveis _(status)_

Gestão de imóveis para escritórios de contabilidade/imobiliárias. Checklist de funcionalidades
(detalhes em [`docs/backend/modulos/imoveis.md`](docs/backend/modulos/imoveis.md)):

- [x] 3. Reajuste anual do aluguel (percentual digitado, histórico no contrato)
- [~] 4. Boletos — **parcial**: há o lançamento mensal do aluguel, mas sem emissão de boleto
- [x] 5. Recebimentos, inadimplência, multas, juros e descontos (baixa manual e lista de atrasos)
- [x] 9. Documentação cadastral, fiscal e patrimonial (documentos do imóvel, da pessoa e do contrato, versões e controle de validade)

## Módulo Serviços _(status)_

Plataforma de intermediação entre clientes e prestadores de serviço, vendida como módulo por empresa
(primeira empresa: Untrampo). Detalhes em [`docs/backend/modulos/servicos.md`](docs/backend/modulos/servicos.md) e
[`docs/frontend/modulos/servicos.md`](docs/frontend/modulos/servicos.md). Etapa 1:

- [x] Login por código SMS e dispositivo confiável; cadastro rápido de cliente e prestador
- [x] Categorias, planos e aprovação de prestadores pelo painel da empresa
- [x] Pedido com foto, vídeo e áudio; avisos em ondas conforme o plano do prestador
- [x] Chat em tempo real (Socket.IO) entre cliente e prestadores interessados
- [x] Contratar, cancelar, finalizar, avaliar e ocorrência de "serviço não realizado"
- [x] App PWA próprio (`app-servicos/`) com marca por empresa
- [ ] Etapa 2: mensalidade do prestador via Asaas (Pix/cartão), tolerância e bloqueio
- [ ] Etapa 3: push notification e apps de loja (Capacitor)

## Tecnologias

> _A definir conforme o projeto avança._

## Documentação de desenvolvimento

Arquitetura, módulos (backend e frontend) e riscos conhecidos: [`docs/`](docs/README.md).

## Como executar

```bash
# Clone o repositório
git clone https://github.com/seu-usuario/kehila.git

# Acesse o diretório
cd kehila

# Instale as dependências
# (instruções a adicionar)
```

## Licença

Este projeto está sob a licença MIT. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.

---

<div align="center">
  Feito com propósito · kehila · קהילה
</div>
