# GitHub no Nolvya One

## O que está disponível

Na IDE profissional, abra **GitHub → Gerenciar e publicar**. A aba Integrações do projeto também abre o painel. Depois de conectar, escolha um repositório, uma branch existente e, opcionalmente, uma pasta. Revise o conteúdo anterior e o novo de cada arquivo antes de confirmar o commit. O link do commit aparece ao concluir.

A publicação inclui o HTML, CSS e JavaScript da página inicial e das páginas adicionais do editor. Imagens de presets locais são incorporadas quando disponíveis. Arquivos remotos fora dessa seleção são preservados. O editor de back-end do Nolvya ainda é ilustrativo e seus arquivos não são publicados por este fluxo. Não há sincronização automática a cada tecla, importação do repositório nem criação de pull request nesta versão.

O servidor confere a revisão da branch antes de criar o commit e atualiza a referência sem force push. Se a branch mudou, revise novamente. Escolha preferencialmente uma branch de trabalho. Proteções de branch e permissões do GitHub continuam valendo. Não envie segredos no código. Há verificação de alguns formatos conhecidos, sem garantia de detectar todos.

## Configuração pelo administrador

1. No GitHub, abra **Settings → Developer settings → GitHub Apps → New GitHub App**. Use a página inicial `https://nolvyaonedev.vercel.app` e a callback exata `https://nolvyaonedev.vercel.app/api/github/callback`. Desative o webhook se não for usá-lo.
2. Em **Repository permissions**, conceda **Contents: Read and write**. Metadata é necessária e vem com leitura. Instale a aplicação nos repositórios desejados. Para uso por outras contas, permita instalações fora da conta proprietária conforme a configuração do GitHub App.
3. Na página da aplicação, copie o **Client ID** e gere um **Client secret**. O Client ID é diferente do App ID. Este fluxo usa autorização do usuário e não precisa de chave privada da GitHub App.
4. Em **Vercel → NolvyaOneDev → Settings → Environment Variables**, configure para Production:

   | Variável | Valor |
   | --- | --- |
   | `GITHUB_CLIENT_ID` | Client ID da GitHub App |
   | `GITHUB_CLIENT_SECRET` | Client secret da GitHub App |
   | `GITHUB_CALLBACK_URL` | `https://nolvyaonedev.vercel.app/api/github/callback` |
   | `GITHUB_TOKEN_ENCRYPTION_KEY` | Chave aleatória de 32 bytes em base64 |
   | `GITHUB_APP_SLUG` | Slug da aplicação no GitHub, opcional para exibir o link de instalação |

   Mantenha também `SUPABASE_URL` e `SUPABASE_ANON_KEY` ou `SUPABASE_PUBLISHABLE_KEY`, já usados no login. Gere a chave de criptografia localmente com `openssl rand -base64 32`. Guarde os segredos apenas nas variáveis de ambiente do servidor. Não use prefixo público para o secret ou a chave.
5. Faça um novo deploy após salvar as variáveis. Acesse o domínio de produção, entre no Nolvya, abra um projeto e conecte o GitHub. Se necessário, instale a App no repositório e clique em **Atualizar conexão**.

A URL de callback e a origem devem corresponder ao domínio utilizado. Para um domínio personalizado, altere também o cadastro no GitHub e faça novo deploy. A chave de criptografia deve permanecer estável. Se ela for trocada, os usuários precisarão reconectar.

## Segurança e limites

A autorização usa state e PKCE. Os tokens GitHub ficam em cookie criptografado, Secure e HttpOnly, vinculado ao usuário validado no Supabase. Os arquivos enviados são limitados a HTML/CSS/JS do projeto, 60 arquivos e 2 MB no total. A revisão recusa links simbólicos, arquivos binários e árvores truncadas. A desconexão remove a sessão local. Para revogar a autorização no GitHub, use as configurações de aplicações autorizadas da conta.

Documentação oficial

- https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app
- https://docs.github.com/en/rest/git/trees
- https://docs.github.com/en/rest/git/commits
- https://docs.github.com/en/rest/git/refs
