# Guia de criação e editor

A tela Projetos oferece criação guiada, biblioteca de presets, conexão com GitHub e acesso à criação manual. A criação guiada escolhe uma estrutura pelo objetivo, pede nome e aparência e apresenta uma revisão antes de salvar. Para quem ainda está explorando, as opções por objetivo e o reconhecimento de palavras em português ajudam a escolher um ponto de partida.

O guia do editor visual sugere ações compatíveis com a página e o elemento selecionado. É possível adicionar seções, criar uma página com link, ajustar o tamanho do texto, configurar links HTTPS e aplicar um efeito de destaque. Cada ação é revisada antes de ser aplicada e participa do histórico de desfazer do canvas. O guia usa regras locais e não envia mensagens a serviços de IA.

## Limites

O reconhecimento usa palavras e padrões conhecidos. Pedidos fora desse conjunto recebem orientação para selecionar uma ação disponível. A criação guiada de aplicativo produz um protótipo visual em HTML e CSS. Recursos de servidor precisam ser implementados separadamente. Projetos com várias páginas podem ser exportados em ZIP, seguindo o comportamento existente do Studio.

## Verificação

Execute `npm test` para os testes de lógica. Para o teste de navegador, instale o Chromium do Playwright com `npx playwright install chromium` e execute `node tests/e2e/guide.cjs`. É possível usar um Chromium instalado com a variável `CHROMIUM_PATH`. O teste usa autenticação simulada e armazenamento local, sem alterar contas ou projetos reais.
