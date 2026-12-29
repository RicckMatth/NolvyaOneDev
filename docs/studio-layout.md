# Workspace de programação

O Studio usa uma preferência de aparência própria; trocar o tema não modifica a apresentação nem o acesso. A página Projetos mostra a biblioteca e a busca antes do resumo. No editor, a seta volta aos projetos e **Mais opções → Navegação do workspace** mantém acesso às outras áreas.

Em Código, os botões **Arquivos / Código / Prévia** controlam os painéis do desktop. Arraste os divisores ou use Tab para focalizá-los, depois ←/→ (Shift para passos maiores; Home/End para os limites). Sempre há pelo menos um painel aberto. A prévia ao lado mostra HTML/CSS sem executar scripts nem carregar recursos externos. A aba **Prévia** continua interativa. No celular, Visual, Arquivos, Código e Prévia dividem uma barra e usam a tela individualmente. Mais opções contém exportação, formatação, integrações e aparência.

## Reproduzir

Com as dependências do repositório e o Chromium do Playwright instalados:

```sh
node --test tests/*.test.cjs
node scripts/check-studio-layout.cjs public /tmp/capturas after
```

Para comparar com uma cópia intacta, passe o diretório `public` da revisão inicial e o rótulo `antes` em vez de `after`. `CHROMIUM_PATH` escolhe um binário existente; `AXE_PATH` pode apontar para uma cópia local de `axe-core/axe.min.js` para verificar os temas e o editor. O teste abre `studio.html` no Chromium, com três projetos fictícios, sessão local simulada e os módulos reais do editor. Não usa contas, serviços nem projetos de produção. Captura Projetos e Código com 1366×768 e 390×844 a 1×.
