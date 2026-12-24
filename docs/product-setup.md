# Configuração dos fluxos de produto

## Vercel

Em **Project Settings → Environment Variables**, mantenha `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` (ou `SUPABASE_ANON_KEY`). Configure `APP_URL` com a origem pública exata, por exemplo `https://nolvyaonedev.vercel.app`. Para geração real, configure `OPENAI_API_KEY` como segredo do servidor. `OPENAI_MODEL` é opcional e usa `gpt-4.1-mini` por padrão. Não use prefixos públicos para a chave de IA. Faça novo deploy depois de alterar as variáveis. A API tem custos de uso conforme a conta OpenAI.

## Supabase

1. Mantenha o schema existente. Execute `supabase/product-features.sql` no SQL Editor do projeto correto após `supabase/schema.sql`. O novo script adiciona cota diária de 10 gerações por usuário e publicação de páginas. Não apaga projetos.
2. Em **Authentication → URL Configuration**, configure **Site URL** com a origem pública e inclua `https://nolvyaonedev.vercel.app/login.html` nas Redirect URLs. Para uma prévia, inclua a origem exata dessa prévia com `/login.html` e configure também `APP_URL` no ambiente correspondente.
3. Em **Authentication → Providers → Email**, habilite e configure o envio de e-mail. Defina a senha mínima em pelo menos 8 caracteres. A opção de confirmação de e-mail determina se o usuário recebe o link ou entra diretamente.
4. Em **Authentication → Providers → Google** e **GitHub**, habilite cada provedor e informe o Client ID e o Client Secret do respectivo provedor. No Google Cloud crie um cliente OAuth de aplicativo web. No GitHub crie uma OAuth App para login. Use como callback autorizado a URL exibida pelo Supabase, normalmente `https://<project-ref>.supabase.co/auth/v1/callback`. A GitHub App usada para repositórios é uma integração separada.
5. Configure SMTP apropriado antes de abrir cadastros ao público e revise as opções de proteção contra abuso no Supabase.

## Planos e publicação

A publicação exige `cloud_storage_enabled = true` em `nolvya_entitlements`, seguindo o processo administrativo já documentado no README. Não há cobrança automática. A publicação cria um snapshot público de uma página com até 1 MB e executa o código em iframe isolado. Recursos externos e formulários têm restrições. Publicar novamente substitui o snapshot mantendo o link. Despublicar remove o acesso ao link.

## Segurança e revisão

Os textos em `public/termos.html` e `public/privacidade.html` são minutas. Complete responsável, contatos, retenção, direitos e condições comerciais com revisão jurídica antes de uso definitivo. O aceite é registrado em metadados de conta, que não constituem trilha de auditoria imutável. O endpoint do Nolvya valida cadastro no servidor. O Supabase Auth também expõe sua própria API pública. Para impedir cadastros diretos fora do Nolvya, avalie uma política ou hook de cadastro no projeto Supabase, considerando outros aplicativos que o compartilham. Não altere triggers de auth.users sem avaliar o impacto.

A geração envia a descrição e, em ajustes, o código atual à OpenAI. Não inclua segredos ou dados pessoais desnecessários. A cota limita solicitações por conta e não substitui proteção contra criação abusiva de contas nem controles de gastos do provedor.

## Testes

`npm test` executa testes de validação, autenticação da interface e integração simulada. Para os testes de navegador, execute `npx playwright install chromium` e `npm run test:e2e`. É possível definir `CHROMIUM_PATH` para um executável instalado. A suíte usa Supabase, IA e publicação simulados, sem criar contas reais ou consumir créditos. Teste também os provedores e um projeto de teste no ambiente de prévia antes de ativar em produção.
