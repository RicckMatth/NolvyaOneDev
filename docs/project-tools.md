# Ferramentas do projeto

Abra **Ferramentas** no editor visual ou na cópia de trabalho do GitHub.

## Recuperação e versões

O navegador guarda uma cópia recente e até 12 versões por projeto no IndexedDB. Versões automáticas são espaçadas por pelo menos um minuto. Use **Criar versão agora** para guardar um ponto manual. Projetos gratuitos têm recuperação local ativada por padrão. Para projetos em nuvem, ative a cópia local em **Histórico** se quiser mantê-la neste dispositivo. Cada cópia tem limite de 2 MB. Limpar os dados do navegador remove as cópias. Elas não substituem backups do GitHub ou do banco.

Ao reabrir um projeto, uma cópia local mais recente pode ser oferecida para recuperação. A restauração de uma cópia GitHub exige a mesma revisão base. Versões são separadas por conta e projeto no navegador. Desativar a recuperação interrompe novas cópias.

## Diagnóstico e publicação

O diagnóstico verifica arquivos HTML e JavaScript disponíveis no editor. Em cópias GitHub, são analisados os arquivos carregados ou editados. A validação JavaScript é limitada pela política do navegador e pela sintaxe de módulos. A lista de publicação orienta a revisão de credenciais, banco, HTTPS e testes em ambiente de teste. Ela não publica nem testa um servidor remoto.

## Construtor de back-end

Em **Back-end** ou em **Ferramentas**, crie uma tabela com campos de texto, número e booleano. Escolha Node.js, Python ou PHP. O gerador produz uma API local com SQLite, consultas parametrizadas e autenticação por token compartilhado. É possível baixar o ZIP ou adicionar os arquivos a uma cópia GitHub. Para projetos locais, o back-end gerado fica associado ao projeto e pode ser baixado pelo construtor.

Siga o README incluído no ZIP para configurar o token e executar. Node requer versão 22.13 ou superior, Python requer sqlite3 e PHP requer PDO SQLite. O teste smoke cria e remove um registro no banco local. O modelo é destinado a desenvolvimento local. Para produção, implemente autenticação individual, autorização, HTTPS, migrações, limites de requisição e backups.

## Alterações do Codespace

Execute primeiro `supabase/sync-setup.sql` e depois `supabase/sync-incoming.sql` no SQL Editor do projeto correto. Atualize o deploy e reinicie o agente no Codespace com o comando da nova sessão. Alterações de arquivos rastreados chegam para revisão. Compare as versões e escolha qual manter. Arquivos novos, excluídos, links, segredos e arquivos acima do limite não são sincronizados ao vivo. Não publique segredos. Veja também o guia de sincronização.
