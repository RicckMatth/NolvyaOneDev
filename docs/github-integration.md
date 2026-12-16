# Integração GitHub no Nolvya One

## Situação atual

O cartão GitHub do workspace é demonstrativo. O editor salva os arquivos no projeto e sincroniza a prévia. Ainda não existe autorização GitHub nem envio de commits pelo aplicativo.

## Proposta

1. Registrar uma GitHub App com acesso apenas aos repositórios escolhidos. Solicitar Contents: read/write e a permissão necessária para pull requests se essa opção for habilitada.
2. Implementar autorização no servidor da Vercel, com callback, validação de state, sessão vinculada ao usuário Nolvya e tokens de usuário de curta duração. Guardar credenciais criptografadas no servidor. A chave privada e o segredo da aplicação ficam nas variáveis de ambiente da Vercel.
3. Permitir selecionar repositório e branch. Ler a referência e os arquivos atuais, guardar o SHA base e exibir o diff dos arquivos modificados.
4. Ao confirmar Publicar, criar uma árvore baseada na árvore existente e um commit com o SHA base como pai. Atualizar a branch sem force. Se a branch mudou, interromper e oferecer comparação e reconciliação.
5. Preferir uma branch de trabalho e abrir pull request. Mostrar o link do commit ou PR, o estado do envio e a opção de desconectar.

## Cuidados

- Validar no servidor a sessão Nolvya, a associação do usuário à conexão e o repositório autorizado em cada operação.
- Nunca colocar tokens no JavaScript entregue ao navegador, no localStorage ou nos arquivos exportados.
- Enviar somente arquivos do projeto aprovados. Excluir segredos e arquivos de ambiente, respeitar exclusões explícitas e não apagar arquivos remotos fora da seleção.
- Preservar mudanças de terceiros, registrar operações e tratar limites da API, expiração, revogação e proteção de branches.
- Evitar commits a cada tecla. A prévia pode continuar ao vivo e a publicação ocorrer após revisão. Uma sincronização automática opcional pode ser oferecida depois, com consentimento e intervalo definido.

## Referências

- https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/best-practices-for-creating-a-github-app
- https://docs.github.com/en/rest/git/trees
- https://docs.github.com/en/rest/git/commits
- https://docs.github.com/en/rest/git/refs
