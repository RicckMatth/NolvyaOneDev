# Cópias de trabalho do GitHub

Na tela Projetos, selecione **Clonar GitHub**. Conecte a conta e instale a GitHub App nos repositórios desejados. Escolha o repositório e a branch. A cópia aparece em Projetos e pode ser reaberta depois.

A cópia guarda a árvore da branch e carrega arquivos de texto sob demanda. O histórico Git completo e a pasta .git não são baixados. Binários, links e submódulos permanecem preservados no GitHub. O editor suporta arquivos UTF-8 de até 1 MB, com até 2 MB de alterações por commit. Árvores acima de 12.000 entradas ou truncadas pela API são recusadas.

Use **Revisar commit** para conferir as alterações e informar a mensagem. A publicação exige permissão de escrita na GitHub App e no repositório. Regras de proteção da branch e permissões adicionais do GitHub continuam em vigor. O sistema não força atualizações.

**Atualizar branch** preserva alterações locais quando os arquivos correspondentes não mudaram remotamente. Em caso de conflito, copie suas alterações antes de revertê-las e atualizar. Nenhum commit é feito automaticamente.

Os dados seguem o armazenamento do workspace, local ou em nuvem conforme a conta. Considere a política de privacidade antes de importar código privado. Arquivos de credenciais e conteúdos com padrões conhecidos de segredos são bloqueados. O detector não identifica todo segredo possível.

A IDE edita arquivos e cria commits pela API do GitHub. Ela não executa código, comandos Git ou instalações de dependências.
