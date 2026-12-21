# Cópias de trabalho do GitHub

Na tela Projetos, selecione **Clonar GitHub**. Conecte a conta e instale a GitHub App nos repositórios desejados. Escolha o repositório e a branch. A cópia aparece em Projetos e pode ser reaberta depois.

A cópia guarda a árvore da branch e carrega arquivos de texto sob demanda. O histórico Git completo e a pasta .git não são baixados. Binários, links e submódulos permanecem preservados no GitHub. O editor suporta arquivos UTF-8 de até 1 MB, com até 2 MB de alterações por commit. Árvores acima de 12.000 entradas ou truncadas pela API são recusadas.

Use **Revisar commit** para conferir as alterações e informar a mensagem. A publicação exige permissão de escrita na GitHub App e no repositório. Regras de proteção da branch e permissões adicionais do GitHub continuam em vigor. O sistema não força atualizações.

**Atualizar branch** preserva alterações locais quando os arquivos correspondentes não mudaram remotamente. Em caso de conflito, copie suas alterações antes de revertê-las e atualizar. Nenhum commit é feito automaticamente.

Os dados seguem o armazenamento do workspace, local ou em nuvem conforme a conta. Considere a política de privacidade antes de importar código privado. Arquivos de credenciais e conteúdos com padrões conhecidos de segredos são bloqueados. O detector não identifica todo segredo possível.

A IDE edita arquivos e cria commits pela API do GitHub. O código de servidor não roda dentro do Nolvya. Para projetos compatíveis, o painel Executar projeto prepara um ambiente separado no GitHub Codespaces.

## Executar no GitHub Codespaces

Em **Executar projeto**, consulte os ambientes da branch publicada. A porta sugerida é 3000 e pode ser alterada. Para projetos PHP com `public/index.php`, **Preparar configuração PHP** adiciona arquivos em `.devcontainer/` à cópia de trabalho. Revise e publique o commit na branch desejada antes de criar o ambiente. A opção de MySQL usa `database/schema.sql` na inicialização de um banco de teste vazio. Confira o SQL e a configuração de conexão do projeto antes de iniciar. As credenciais incluídas no Compose são descartáveis e exclusivas desse ambiente de desenvolvimento.

Para projetos Node.js e Python, o painel também oferece configurações iniciais para npm start, Vite, Flask e FastAPI/Uvicorn. As dependências e o comando escolhido precisam corresponder ao projeto. Python usa um ambiente virtual e a entrada informada, como app:app.

### Verificação antes de criar o ambiente

Para Node.js, o painel lê o `package.json` e identifica scripts de servidor (`dev`, `start`, `serve` e variantes), gerenciadores e arquivos de lock. Scripts de teste e build não são sugeridos como servidores. A preparação automática atual atende npm. Projetos com pnpm, Yarn, Bun ou locks conflitantes precisam de configuração própria. Aplicações Vercel com funções e sem script de servidor precisam configurar um ambiente compatível com o runtime da plataforma.

O painel exige uma configuração padrão em `.devcontainer/devcontainer.json` ou `.devcontainer.json` já publicada para criar um ambiente. O servidor confere a presença do arquivo e se o commit da branch ainda corresponde à cópia aberta. Essa verificação não garante que o comando, as dependências ou a porta funcionem. Revise a configuração antes de publicá-la. Instalações de dependências podem executar código do repositório no Codespace.

A configuração inicial do ambiente deve estar publicada antes da execução. Para alterações posteriores em arquivos existentes, consulte a sincronização ao vivo. O GitHub recebe a branch para criar o ambiente e pode cobrá-lo conforme uso e armazenamento. Pare o ambiente quando terminar. Não publique segredos no código. A sincronização opcional de arquivos existentes está descrita em [Sincronização ao vivo](live-sync.md).

A configuração PHP instala PHP 8.3, extensões PDO MySQL e mbstring e Composer. Se houver `composer.json`, instala dependências sem executar scripts do Composer. Projetos que exigem scripts, outras extensões, rotas especiais ou variáveis diferentes precisam de ajustes no devcontainer. O servidor PHP embutido é destinado a desenvolvimento. O log fica em `/tmp/nolvya-php.log`.

Informe apenas os nomes dos segredos recomendados. Cadastre os valores em **Settings → Codespaces** do repositório ou na conta GitHub com acesso ao repositório. Reinicie o Codespace após alterar segredos. O Nolvya não solicita nem armazena esses valores. Confira também se a aplicação lê as variáveis de ambiente correspondentes.

Para gerenciar ambientes pela API, configure as permissões de repositório da GitHub App assim:

- **Codespaces: Read and write** para consultar e criar ambientes.
- **Codespaces metadata: Read-only** para carregar as máquinas disponíveis.
- **Codespaces lifecycle admin: Read and write** para iniciar e parar ambientes existentes.
- **Contents: Read and write** para revisar e publicar os arquivos de configuração no repositório.
- **Metadata: Read-only** continua habilitada como permissão básica do GitHub.

Depois de salvar, aprove a atualização da instalação para que as novas permissões entrem em vigor e reconecte a conta GitHub no Nolvya. A conta precisa ter acesso ao Codespaces e pode gerar custos. O painel exige seleção de máquina e confirmação antes da criação. O tempo de inatividade solicitado é de 30 minutos. O GitHub aplica as regras e preços da conta.

A prévia usa a porta encaminhada do Codespace. A porta permanece privada por padrão. Alguns navegadores bloqueiam a autenticação do GitHub em quadros incorporados. Use **Abrir prévia em nova aba** nesses casos. A execução usa o código da branch publicada, e as alterações no editor do Nolvya precisam ser publicadas para chegar ao ambiente. Alterações feitas diretamente no Codespace têm seu próprio estado Git e precisam ser enviadas ao GitHub para aparecer no Nolvya.

Referências oficiais

- https://docs.github.com/en/rest/codespaces/codespaces
- https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace
- https://docs.github.com/en/codespaces/setting-up-your-project-for-codespaces/configuring-dev-containers/specifying-recommended-secrets-for-a-repository

