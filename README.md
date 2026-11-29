# Chamados TI | Central de serviços

Sistema de chamados com dois ambientes responsivos, React, API REST em Node.js e SQLite.

## Ambientes

- **Portal do solicitante** (`/#solicitante`): catálogo de serviços, abertura de chamados, protocolo, acompanhamento de status, histórico, solução e informações complementares.
- **Área técnica** (`/#tecnico`): indicadores, fila de atendimento, filtros, prioridade, histórico, edição, comentários públicos, transições de status, solução e exportação CSV.

O mesmo repositório de dados alimenta os dois ambientes. Na demonstração, os dados ficam em localStorage; abas da mesma origem recebem eventos de armazenamento. Na versão com API, ambos consultam a fila a cada cinco segundos e ao receber foco. O acompanhamento do solicitante usa protocolos criados no navegador atual, não uma identidade autenticada.

**Atenção:** trata-se de uma demonstração de interface e fluxo. Não há autenticação, autorização por perfil ou isolamento de dados no servidor. A API local fornece a lista de chamados e permite operações sem login. Não exponha a API nem utilize dados reais ou confidenciais. Antes de implantar em empresa, implemente autenticação, autorização no backend, escopo por solicitante, auditoria, segurança de sessão, backup e política de dados. Comentários atuais são públicos para quem acompanha o protocolo; não há notas privadas.

## Executar

Requer Node.js 24 ou superior.

```bash
npm ci
npm run dev
```

Abra a URL mostrada pelo Vite. A página inicial é o portal; use o botão Área técnica para alternar.

Para usar a API e SQLite:

```bash
npm run dev:full
```

Abra http://127.0.0.1:5173. O banco é criado em `data/chamados.sqlite`. A API escuta no loopback por padrão.

`npm test` executa os testes existentes da API e das regras; `npm run build` gera o site.

## Roteiro de validação dos dois ambientes

1. Abra o portal e a área técnica em abas diferentes da mesma origem.
2. Crie um chamado pelo catálogo de serviços e anote o protocolo.
3. Confirme que o chamado aparece na fila técnica sem recarregar manualmente.
4. Inicie o atendimento, adicione uma atualização pública e registre a solução.
5. Confirme as mudanças e a solução no portal do solicitante.
6. Envie uma informação complementar enquanto o chamado estiver pendente e confira o histórico técnico.
7. Valide os filtros, relatórios, CSV, diálogos e navegação por teclado.
8. Repita no modo API, em telas estreitas e com conexão interrompida.

[Site publicado](https://wesleyttiago.github.io/chamados-ti/) · [Roteiro de estudo](docs/estudo.md)

## Dashboard e evolução empresarial

A visão geral técnica inclui fila de atenção, volume pendente, antiguidade, aberturas e eventos de resolução dos últimos sete dias, pendências por categoria e estado de sincronização. [Requisitos e arquitetura empresarial](docs/arquitetura-empresarial.md).
