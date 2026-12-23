# Sincronização ao vivo com Codespaces

A função envia alterações de arquivos existentes da cópia GitHub do Nolvya para a árvore de trabalho de um Codespace ativo. Não cria commits. O editor envia o conteúdo pelo servidor Nolvya e pelo Supabase até o agente buscá-lo. Use apenas com código que você tem autorização para processar nesses serviços.

## Configuração

1. No **SQL Editor** do projeto Supabase do Nolvya, execute `supabase/sync-setup.sql`. O script cria duas tabelas privadas com RLS e uma função de limpeza. Confira o projeto antes de executar.
2. No **Vercel → Project Settings → Environment Variables**, configure `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente em que vai testar. A segunda é a chave **service_role** legada do projeto, exclusiva do servidor. Marque-a como sensível. Nunca use prefixo público ou coloque a chave no código. Mantenha também as variáveis de autenticação Supabase e GitHub já configuradas.
3. Faça um novo deploy para carregar as variáveis.
4. A GitHub App precisa ter acesso ao repositório e permissões de Codespaces conforme [o guia de integração](github-workspaces.md). Autorize as alterações de permissões no GitHub se forem solicitadas.

## Usar

1. Abra a cópia do repositório no Nolvya. Em **Executar projeto**, inicie ou selecione um Codespace da mesma branch e revisão. Criar ou manter um Codespace pode gerar cobrança conforme o plano GitHub.
2. Na barra do editor, abra **Sincronização ao vivo**, escolha o Codespace ativo e clique em **Iniciar sincronização**.
3. No terminal do Codespace, entre na pasta do repositório e execute o comando mostrado. Cole o token temporário quando solicitado. A entrada fica oculta. O comando requer Linux, Git, curl e Python 3. O token vale por até duas horas. Não o compartilhe.
4. Edite arquivos existentes no Nolvya. O agente verifica o conteúdo local antes de substituir o arquivo. Se houver conflito, confira e resolva no Codespace antes de retomar. Use o recarregamento ou o servidor de desenvolvimento do projeto para visualizar as mudanças.
5. Ao terminar, clique em **Encerrar sessão** e pressione Ctrl+C no terminal. Revise e publique o commit pelo Nolvya ou pelo GitHub quando quiser. As alterações já aplicadas permanecem no Codespace.

## Consultas e consumo

Quando não há alterações, o editor espaça as consultas gradualmente até 120 segundos. Uma edição antecipa a próxima consulta. O agente do Codespace espaça suas consultas até 45 segundos durante a ociosidade, então a primeira alteração pode levar até esse intervalo para chegar. Durante o processamento de um lote, o editor volta a consultar a cada 8 segundos. Reinicie o agente com o comando da versão atualizada para usar o novo intervalo.

## Limites e segurança

- A sincronização é do Nolvya para o Codespace. Alterações feitas no terminal não são importadas automaticamente.
- Somente arquivos de texto rastreados pelo Git, existentes e de até 128 KB são enviados. Arquivos novos, exclusões, links, configurações sensíveis e arquivos grandes ficam fora desse fluxo. Há limite de 10 arquivos e 512 KB por lote.
- O agente exige a mesma branch e revisão da sessão. Ao atualizar a branch ou publicar pelo Nolvya, a sessão é encerrada. Alinhe o Codespace à nova revisão antes de iniciar outra sessão, preservando primeiro alterações locais.
- O detector bloqueia alguns padrões conhecidos de credenciais e não cobre todos os segredos. Revise o código antes de sincronizar.
- O conteúdo de um lote é removido após a confirmação do agente. Sessões encerradas ou expiradas e seus lotes podem ser removidos depois de 24 horas executando `select public.nolvya_sync_prune();` como administrador. Configure uma rotina administrativa se precisar de limpeza automática.
- A sincronização não instala dependências, inicia servidores ou reinicia processos. Use ambientes de desenvolvimento confiáveis.

## Receber alterações do Codespace

Execute também `supabase/sync-incoming.sql` no mesmo projeto Supabase e atualize o deploy. Encerre a sessão anterior e inicie uma nova com o agente atualizado. Em **Sincronização ao vivo**, use **Revisar alterações do Codespace** para comparar o conteúdo. Escolha a versão do Codespace ou mantenha a do Nolvya. A segunda opção envia a versão do Nolvya na próxima sincronização, após confirmação. A atualização da branch também oferece revisão dos arquivos em conflito.

A recepção cobre arquivos de texto rastreados existentes na revisão base, de até 128 KB. Arquivos novos, excluídos, links e caminhos protegidos continuam fora do fluxo. A sincronização não cria commits. O conteúdo recebido passa pelo Supabase até a revisão ou a limpeza da sessão.
