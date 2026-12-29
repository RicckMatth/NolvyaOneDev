# Proposta de migração local para IndexedDB — NÃO implementada

Objetivo: retirar conteúdo de projetos, histórico e arquivos binários da cota pequena e síncrona do localStorage sem quebrar o formato atual de projetos ou a autenticação. Esta é uma proposta para aprovação; nenhum código de IndexedDB, migração SQL, execução externa ou configuração de produção faz parte desta revisão.

## Modelo sugerido

- Banco local versionado `nolvya-studio`, separado por **ID da conta** em todas as chaves. O namespace da conta vem da sessão verificada; nunca de campos fornecidos pelo projeto.
- Stores: `projects` (metadados e conteúdo compatível com code/css/js/visualPages/fileTree), `files` (conteúdo por projeto/caminho, blobs para binários), `versions` (revisões e deltas do histórico/undo), `cloudState` (versão/hash, conflitos e tombstones), `recoveries` (cópias imutáveis de JSON corrompido e exclusões remotas), `journal` (operações pendentes) e `migrations` (origem, versão, contagem e checksums). Identidade de cada registro inclui a conta. Deduplicação de conteúdo, se adotada, deve ser isolada por conta.
- Uma transação readwrite abrange projeto, arquivos, histórico, versão e diário para cada operação; registros correlatos não ficam parcialmente gravados. Leituras e escritas assíncronas; blobs não são convertidos para base64 sem necessidade.
- Manter o JSON transmitido ao Supabase e o compare-and-swap por versão no primeiro ciclo. Não mudar o schema remoto nem subir uma recuperação automaticamente. Sessão/autenticação ficam como hoje; tokens não entram no novo banco de projetos.

## Migração em duas fases

1. Antes de qualquer mudança, abrir com recurso desativado por padrão. Exportação integral e relatório de diagnóstico: espaço disponível, versão do navegador, contagens e estado das chaves da conta.
2. Após aprovação, adquirir bloqueio exclusivo por conta, impedir gravações simultâneas/aba antiga (sinalização por BroadcastChannel e verificação de geração; sem bloqueio seguro, não migrar). Suspender sincronização até finalizar. Ler a chave legada `nolvya.projects.<id>`, estado `.safe-v2`, diário `.journal.*` e recuperações `.recovery.*`. Usar a semântica existente de recuperação/merge, não simplesmente sobrescrever uma chave pela outra. Guardar os bytes brutos de dados inválidos.
3. Copiar para stores novos em uma transação/etapa preparada. Preservar IDs, bytes (inclusive binários, BOM e arquivos vazios), timestamps, páginas, presets, metadados GitHub, histórico de operações, cópias recuperáveis, versões remotas e tombstones. Gerar SHA-256 de cada conteúdo/manifesta e comparar com leitura posterior do IndexedDB.
4. Somente se todo o conjunto conferir, gravar marcador de migração concluída (conta, versão, data, hashes, geração); depois trocar o adaptador de armazenamento. Se houver cota, erro, aba concorrente, transação abortada ou navegador incompatível, manter o localStorage intacto, informar falha e não ativar IDB.
5. **Não apagar as chaves antigas automaticamente.** Mantê-las como backup somente-leitura e expor download. Nova edição passa ao único adaptador IDB; bloquear clientes antigos enquanto marcador indicar nova geração, ou oferecer fluxo de reconciliação explícito. Não fazer dual-write silencioso.
6. Rollback nunca significa voltar para um snapshot antigo e perder trabalho novo. Parar escritas, exportar estado IDB atual mais diário e recuperar diferenças. Só então, mediante confirmação, reconstruir localStorage se couber na cota ou fornecer exportação íntegra para outro dispositivo. Remoção definitiva das chaves antigas é outra aprovação, depois de backup verificado.

## Cotas, riscos e aceitação

- Usar estimativa de armazenamento e, com consentimento quando necessário, tentar persistência; o navegador ainda pode negar ou apagar dados. IndexedDB amplia o espaço útil, não substitui backup externo nem garante armazenamento infinito. Arquivos/notas permanecem locais e sem criptografia no perfil, tal como hoje.
- Definir limites de projeto e retenção por conta, nunca apagar o último ponto de recuperação sem aviso. Quota insuficiente deve abortar antes da troca de adaptador e permitir exportação.
- Testar Chromium desktop e móvel e, depois, navegador físico Android: legado válido/JSON inválido, conta isolada, diário pendente, concorrência entre abas/cliente antigo, versões conflitantes e exclusões remotas, arquivos UTF-8/binários grandes, reabertura byte a byte, quota/transaction abort, interrupção durante a migração, idempotência e rollback preservando alterações posteriores.
- Liberação gradual: primeiro fixture/mocks; depois fluxo piloto em cópia de dados sintéticos de 1–10 MiB; por fim opt-in de uma conta, com backup e revisão. **Nenhum passo de implementação ou migração nesta entrega.**

