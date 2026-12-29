# Proteção dos dados e sessões

## Funcionamento

- O navegador mantém o conteúdo legado e uma cópia recuperável de JSON inválido. O aviso oferece download do conteúdo bruto. Os arquivos de recuperação também ficam disponíveis no Guia do workspace.
- O estado local usa uma chave separada por conta. Abas compatíveis com Web Locks serializam gravações e fazem uma mesclagem de três vias. Alterações divergentes são preservadas como cópias. Um diário permite recuperar edições durante o fechamento da aba.
- Ao conectar a nuvem, projetos exclusivos de cada origem são mantidos. Versões divergentes na primeira mesclagem são preservadas como cópias. Se a versão remota mudou e o hash local ainda corresponde à base, o cliente adota a remota sem cópia. Uma exclusão remota confirmada pela listagem remove a versão local limpa e guarda uma recuperação no mesmo estado local; quando o local foi editado, preserva-o e pede resolução. Conflitos posteriores exigem uma decisão no workspace. A opção de manter versões preserva a edição local como cópia e mantém a versão atual da nuvem. Uma exclusão em conflito mantém a versão remota quando resolvida dessa forma.
- Cada gravação ou exclusão usa a versão opaca emitida pelo banco. A função SQL só modifica a linha se a versão esperada ainda corresponde à versão atual. O cliente nunca infere exclusões pela ausência de linhas.
- Uma resposta perdida pode ser recuperada comparando o conteúdo remoto com a edição enviada. Falhas de rede mantêm os dados locais e oferecem nova tentativa. Um erro de configuração ou de banco não invalida a sessão.
- A sessão é compartilhada entre abas da mesma origem. A renovação usa Web Locks quando disponível. A identidade do token é conferida antes de chamadas ao banco para impedir que uma aba antiga envie dados para outra conta.

## Recuperações de exclusões remotas

O painel **Projetos recuperáveis** permite baixar o JSON integral ou restaurar com um novo identificador, sem recriar automaticamente o ID excluído. O arquivo recuperável fica somente no dispositivo; sincronizar o projeto novo exige a ação explícita de restaurar. O backup não é enviado pelo sincronizador. Se a gravação local falhar, a versão local anterior permanece disponível. A recuperação está sujeita à cota do navegador.

## Migração manual

O arquivo separado é `supabase/migrations/202612280001_project_versions.sql`. Ele **não é executado pelo aplicativo**. Faça backup do banco e revise o SQL antes de aplicá-lo no projeto Supabase correto. O esquema base de `supabase/schema.sql` deve existir.

O aplicativo atualizado pausa a sincronização se a coluna ou a função da migração não existir. Projetos locais continuam disponíveis. Depois da aplicação manual, use **Workspace pessoal** para tentar sincronizar novamente. Clientes antigos perderão permissão de escrita após a migração. Feche ou atualize abas antigas antes de voltar a editar. Até a migração ser aplicada, clientes antigos ainda podem escrever pelo caminho antigo. Não conceda escrita direta à tabela para contornar a migração.

## Riscos e limites

- Tokens de acesso e renovação ficam em `localStorage` para compartilhar a sessão entre abas e mantê-la após fechar o navegador. Uma falha de XSS, extensão maliciosa ou pessoa com acesso ao perfil do navegador pode ler os tokens. Use HTTPS, uma política CSP restritiva, revisão de dependências e um perfil de navegador protegido. Em um ambiente que exija maior isolamento, prefira um servidor intermediário com cookies `HttpOnly`, `Secure` e `SameSite`, com proteção CSRF.
- Se o armazenamento persistente for bloqueado, o cliente tenta usar `sessionStorage` somente para a aba. Nesse caso, o compartilhamento e o encerramento entre abas podem não funcionar. Se ambos forem bloqueados, o login informa a falha.
- Sair encerra a sessão local e solicita revogação da sessão atual no Supabase. Se a rede falhar, a revogação remota pode não ocorrer. Tokens de acesso já emitidos podem continuar válidos até expirar. Saia também do perfil do navegador em dispositivos compartilhados.
- Projetos e cópias de recuperação são armazenados sem criptografia no navegador e podem conter código ou segredos. Downloads também podem conter esses dados. Limpar os dados do navegador, usar modo privado ou esgotar a cota pode impedir a recuperação. Mantenha backups externos e não coloque credenciais nos projetos.
- Sem Web Locks, a nuvem fica desabilitada para evitar gravações locais concorrentes inseguras. O diário local é mantido para recuperação e pode consumir espaço. Use um navegador moderno em HTTPS para sincronizar.
- A função SQL usa `SECURITY DEFINER`, valida a identidade e a habilitação de nuvem e mantém a leitura sujeita às políticas RLS existentes. A credencial `service_role` deve permanecer somente no servidor. Administradores com acesso direto ao banco continuam capazes de modificar ou excluir dados.

## Evolução futura de armazenamento

[A proposta de IndexedDB](indexeddb-proposta.md) é somente um plano; não foi implementada.
