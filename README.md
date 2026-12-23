# Nolvya One

Workspace web do Nolvya One: landing page animada, login por e-mail, editor visual GrapesJS, edição de código e presets.

## Supabase já configurado

O schema foi aplicado ao projeto Supabase existente. Ele adiciona as tabelas `nolvya_entitlements` e `nolvya_projects`, sem modificar as 26 tabelas anteriores.

- RLS está habilitado nas duas tabelas.
- O plano gratuito salva no navegador e neste dispositivo.
- O banco aceita projetos só para usuários com `cloud_storage_enabled = true`.
- A permissão fica na tabela privada `nolvya_entitlements`; usuários não podem conceder acesso a si mesmos.

O arquivo [supabase/schema.sql](supabase/schema.sql) registra o schema usado. Para ativar armazenamento depois de confirmar um pagamento, um administrador pode executar no SQL Editor do Supabase:

```sql
insert into public.nolvya_entitlements (user_id, cloud_storage_enabled, plan)
select id, true, 'pro'
from auth.users
where lower(email) = lower('EMAIL_DO_USUARIO')
on conflict (user_id) do update
set cloud_storage_enabled = true, plan = 'pro', updated_at = now();
```

O fluxo de cobrança ainda não está integrado; não ative permissões com base apenas em metadados editáveis pelo usuário.

## Publicar no Vercel

1. Importe `RicckMatth/NolvyaOneDev` no Vercel e mantenha o diretório raiz como `.`.
2. Em **Project Settings → Environment Variables**, adicione:
   - `SUPABASE_URL` — URL do projeto Supabase.
   - `SUPABASE_PUBLISHABLE_KEY` — chave pública publishable (ou `SUPABASE_ANON_KEY` para a chave legada).
3. Faça um novo deploy para carregar as variáveis.
4. No Supabase, em **Authentication → URL Configuration**, defina o domínio do Vercel como **Site URL** e adicione `https://SEU-DOMINIO/login.html` em **Redirect URLs**.
5. Em **Authentication → Providers → Email**, habilite e configure o provedor de e-mail.

O arquivo `.env.example` mostra os nomes das variáveis. Não publique nem configure a chave `service_role` como chave do navegador.

## Recursos e limites

- Landing page com efeitos de entrada e rolagem; respeita movimento reduzido.
- Cadastro, confirmação por e-mail, login, recuperação de senha e renovação de sessão.
- Workspace com busca, presets e editor visual baseado em GrapesJS, editor HTML/CSS/JS, páginas, camadas, mídia e exportação.
- Projetos gratuitos locais; armazenamento em nuvem por conta quando habilitado na tabela de permissões.
- As abas de back-end e GitHub ainda são demonstrações de interface. Não executam servidores nem autorizam repositórios.
- O armazenamento em nuvem e as telas de pagamento não estão conectados a um processador de cobrança.

## Licenças

Avisos das bibliotecas incluídas em `licenses/` e `public/THIRD_PARTY_NOTICES.txt`.

## Geração, login social e publicação

Consulte [Configuração dos fluxos de produto](docs/product-setup.md) para habilitar a IA, os provedores sociais e o SQL de publicação. Os textos jurídicos são minutas para revisão. A publicação por link exige armazenamento em nuvem habilitado e não integra cobrança automática.
