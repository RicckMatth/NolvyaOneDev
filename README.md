# Nolvya One

Workspace web do Nolvya One: landing page animada, cadastro e login por e-mail, editor visual GrapesJS, editor de código, presets e prévia responsiva.

## Publicar no Vercel

1. No Vercel, importe o repositório `RicckMatth/NolvyaOneDev`.
2. Mantenha o diretório raiz como `.`. O projeto é um site estático com uma função Node em `api/config.js`; não precisa de comando de build.
3. Crie um projeto Supabase e copie a URL do projeto e a chave pública `anon` (ou `publishable`).
4. Em **Vercel → Project Settings → Environment Variables**, adicione:
   - `SUPABASE_URL` — URL do seu projeto Supabase.
   - `SUPABASE_ANON_KEY` — chave pública `anon` ou `publishable`.
5. Faça um novo deploy para carregar as variáveis.
6. No Supabase, em **Authentication → URL Configuration**, defina o domínio do Vercel como **Site URL** e adicione `https://SEU-DOMINIO/login.html` à lista de **Redirect URLs**. Para desenvolvimento local com Vercel CLI, adicione também `http://localhost:3000/login.html`.
7. Em **Authentication → Providers → Email**, habilite o provedor de e-mail. Confirmação de e-mail e recuperação de senha retornam para `/login.html`.

Não coloque a chave `service_role` no Vercel como `SUPABASE_ANON_KEY`, no navegador ou no Git. O Nolvya usa somente a chave pública do Supabase; autenticação e políticas de acesso ficam a cargo do Supabase Auth.

## Armazenamento nesta versão

O login é real e protege a entrada no workspace. No plano gratuito, os projetos são salvos no `localStorage` do navegador e separados por usuário neste dispositivo. Limpar os dados do navegador ou trocar de computador não sincroniza os projetos. O salvamento em nuvem para planos pagos requer implementação de cobrança, limites e banco de dados e ainda não está ligado.

## O que é funcional hoje

- Landing page com efeitos de entrada, movimento e adaptação a telas menores; respeita a preferência do sistema por movimento reduzido.
- Login, cadastro, confirmação por e-mail, recuperação e redefinição de senha com Supabase Auth.
- Workspace com projetos, busca, ordenação, presets e persistência local por conta.
- Editor visual baseado em GrapesJS, edição de HTML/CSS/JavaScript, mídia, páginas, camadas, estilos e prévia.
- Exportação de página HTML e projetos com várias páginas em ZIP.

As telas de back-end e integração com GitHub ainda são demonstrações de interface. Elas não executam aplicações de servidor nem autorizam acesso a repositórios. Para publicar o site construído, exporte os arquivos e hospede-os separadamente.

## Licenças de terceiros

O editor inclui GrapesJS e dependências distribuídas junto com os respectivos avisos e licenças em `licenses/` e `public/THIRD_PARTY_NOTICES.txt`.
