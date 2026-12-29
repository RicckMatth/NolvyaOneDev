# Nolvya One

Workspace web do Nolvya One: landing page animada, login por e-mail, editor visual nativo, IDE de código e presets.

## Supabase já configurado

O setup inicial usa as tabelas `nolvya_entitlements` e `nolvya_projects`, sem exigir alterações de outras tabelas.

- RLS está habilitado nas duas tabelas.
- O plano gratuito salva no navegador e neste dispositivo.
- O banco aceita projetos só para usuários com `cloud_storage_enabled = true`.
- A permissão fica na tabela privada `nolvya_entitlements`; usuários não podem conceder acesso a si mesmos.

O arquivo [supabase/schema.sql](supabase/schema.sql) registra o schema inicial. A migração versionada de segurança na pasta `supabase/` deve ser verificada no ambiente de destino; sem ela a sincronização em nuvem é pausada e os dados locais são preservados. Para ativar armazenamento depois de confirmar um pagamento, um administrador pode executar no SQL Editor do Supabase:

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
- Workspace com presets, editor visual nativo, código HTML/CSS/JS, páginas, camadas, mídia, exportação e árvore de arquivos do projeto. A IDE profissional oferece CodeMirror e prévia em janela independente.
- Projetos gratuitos locais; armazenamento em nuvem por conta quando habilitado na tabela de permissões.
- Em projetos normais, somente HTML/CSS/JS gera arquivos neste momento. Next.js, Node.js, Python e PHP são opções em breve; eles não são gerados automaticamente.
- Projetos locais e cópias GitHub são dois fluxos distintos. O Nolvya não executa servidores dentro do navegador.

## Integração GitHub (implementação atual)

1. Entre no Studio e use **Clonar GitHub** ou **Integrações → GitHub**; autorize a integração configurada.
2. Escolha repositório e branch autorizados. A cópia de trabalho registra a árvore no commit-base; arquivos de texto elegíveis são baixados quando abertos.
3. Edite e salve localmente. Revise o diff e confirme a publicação de um commit na branch escolhida; o servidor exige permissão e commit-base atual. Atualize a branch se outra pessoa alterar os mesmos arquivos.
4. Em **Executar projeto**, a ferramenta identifica configurações e pode preparar uma proposta para GitHub Codespaces. A execução só ocorre em um ambiente externo autorizado; não é um deploy de produção e recursos do GitHub podem ter custos.

Configure no servidor Vercel `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `GITHUB_TOKEN_ENCRYPTION_KEY` e, quando utilizado, `GITHUB_APP_SLUG`. A autorização utiliza a API do GitHub e tokens criptografados no servidor. Não exponha segredos no frontend. Consulte [a configuração GitHub](docs/github-integration.md) e [as cópias de trabalho e Codespaces](docs/github-workspaces.md). A clonagem não inclui arquivos protegidos, segredos ou edição de binários; eles permanecem no repositório remoto.

## Arquivos e versões no Studio

Os projetos antigos continuam lendo `code`, `css`, `js` e `visualPages`. A árvore `fileTree` registra os caminhos, pastas e arquivos adicionais dentro do mesmo JSON, sem migração SQL. Os três arquivos-base vinculados ao editor visual mantêm seu conteúdo original mesmo quando são movidos. Pastas são virtuais e podem estar vazias. Referências relativas devem ser revisadas após mover/renomear arquivos. A árvore não mostra rotas de servidor fictícias.

O explorador permite criação, exclusão confirmada, alteração de caminhos, busca no conteúdo de arquivos de texto e renomeação de projetos. **Mais opções → Importar ZIP** cria um projeto separado, preservando originais; arquivos texto UTF-8 e binários são mantidos. ZIP comum armazenado/DEFLATE, máximo de 300 entradas e 2 MiB descompactados; são recusados travessia de caminho, colisões, links simbólicos, ZIP criptografado e dados corrompidos. Os binários ficam disponíveis no ZIP, sem edição. O ZIP de arquivos é uma cópia bruta; Exportar HTML mantém a exportação visual tradicional. Não importe segredos que não deseja armazenar na conta.

A prévia renderiza HTML, CSS, JavaScript clássico e recursos locais de imagem/mídia vinculados. Não há servidor, bundler, importação ES modules nem resolução completa de pacotes. Para ZIP, nenhum acesso externo é permitido por política de conteúdo; se um recurso de rede for bloqueado, a prévia interativa mostra um aviso e registra o detalhe no console. O console mostra logs e erros com localização quando disponibilizada pelo navegador; em scripts externos/HTML normalizado a linha pode estar indisponível ou aproximada. O iframe continua sem `allow-same-origin`.

O histórico de versões completas mantém até 12 snapshots e 1 MiB total, com comparação por arquivo. O diário separado de operações grava inversos de criação, movimentação, renomeação, escrita agrupada e exclusão; não exige snapshot completo para projetos de até 2 MiB. Excluir preserva os bytes removidos; desfazer e refazer são acessíveis em Histórico de versões e persistem ao reabrir. Cada pilha conserva até 12 operações, com orçamento combinado de 3 MiB e retenção do inverso mais recente. Operações antigas podem sair ao atingir o limite. Projetos maiores que o orçamento de snapshots devem usar o histórico de operações e exportar ZIP para backups integrais. A cota física do navegador ainda vale: falhas de gravação são informadas e os dados em memória podem ser baixados. A migração para IndexedDB está apenas [proposta](docs/indexeddb-proposta.md).

Essas operações de árvore, ZIP e histórico são para o editor Código dos projetos do Studio. A IDE profissional continua especializada nos três arquivos-base de cada página visual. Cópias GitHub continuam com o fluxo específico de revisão de arquivos e histórico de commits, não são modificadas pelo importador ZIP.
- O armazenamento em nuvem e as telas de pagamento não estão conectados a um processador de cobrança.

## Licenças

Avisos das bibliotecas incluídas em `licenses/` e `public/THIRD_PARTY_NOTICES.txt`.
