# Serviços: botão "Cadastrar Serviços Base" (design curto)

## Por quê

Montar a árvore Categoria → Grupo → Serviço à mão no painel é lento. O arquivo
`backend/src/@modules/servicos/categorias/seed-service-catalog.json` traz um
catálogo pronto (10 categorias, 79 grupos, 294 serviços, 58 deles inativos).
Um botão na tela de Categorias cadastra esse catálogo para a empresa.

## Decidido com o usuário

- **Abordagem A, só acrescentar.** Compara pelo nome, sem diferenciar
  maiúsculas, dentro do mesmo pai (categoria na empresa, grupo na categoria,
  serviço no grupo). O que já existe fica como está: nome, ordem, ativo e
  imagem. Apertar o botão de novo não muda nada.
- Recusada a abordagem B (o arquivo sobrescreve ordem e ativo dos existentes),
  porque desfaria ajustes feitos no painel.

## Decisões minhas (aprovadas junto com a A)

- Só admin usa (`exigirAdmin`), como a exclusão. O botão só aparece para admin.
- Itens inativos no arquivo entram inativos (`isActive`); a ordem vem de `sortOrder`.
- Categoria nova entra sem ícone e sem imagem.
- Serviço novo em grupo que já existia segue a ligação automática
  (`ligarAQuemTemOGrupo`), igual a criar pelo painel.
- Tudo numa transação: ou entra o catálogo inteiro, ou nada.
- Concorrência: `INSERT … ON CONFLICT DO NOTHING` nos índices únicos de
  `lower(nome)`; quem perde a corrida reaproveita a linha que já existe.
- Os campos `id`, `code`, `slug` e `description` do arquivo são ignorados
  (as tabelas não têm onde guardar).
- O arquivo vai para o git e é lido com `import` de JSON, como `municipios.json`.

## Contrato

`POST /servicos/painel/catalogo-base` (admin) →
`{ success, data: { categorias, grupos, servicos, existentes, ligados } }`,
onde os três primeiros contam o que foi criado, `existentes` conta os itens
do arquivo que já existiam e `ligados` as marcações criadas pela ligação automática.

Painel: botão "Cadastrar Serviços Base" no topo da tela de Categorias; pede
confirmação, mostra "Importados: X categorias, Y grupos, Z serviços (N já existiam)"
e recarrega a árvore.

## Testes

- O arquivo real passa na validação e bate com as contagens do `metadata`.
- Banco vazio: cria tudo, com inativos inativos e ordem do arquivo.
- Segunda vez: cria zero, `existentes` = total.
- Existente com outra caixa ("assistência TÉCNICA") é reaproveitado e não muda nome, ordem nem ativo.
- Serviço novo em grupo existente liga o prestador que tinha o grupo todo.
- Catálogo inválido (nome vazio) é recusado antes de gravar.
