# Especificação de Segurança Firestore (Security Spec)

## 1. Invariantes de Dados
1. **Isolamento Multi-Haras (Tenant Isolation):** Nenhum registro em `/haras/{harasId}/*` pode ser lido ou gravado por usuários que não sejam o proprietário (`ownerId`) nem membros ativos listados no Haras (`/haras/{harasId}`).
2. **Integridade de Identidade:** `ownerId` em um Haras ou subcoleção deve corresponder ao `ownerId` do Haras pai e nunca pode ser alterado após a criação (`incoming().ownerId == existing().ownerId`).
3. **Isolamento de PII:** Perfis de usuário em `/users/{userId}` contêm e-mail e dados pessoais e só podem ser acessados pelo próprio titular (`request.auth.uid == userId`).
4. **Limites Volumétricos e de Tipo:** Todos os IDs seguem `^[a-zA-Z0-9_\-]+$` com tamanho máximo de 128 caracteres; strings e arrays (`memberUids <= 25`, `sharedWithUids <= 25`, `awards <= 30`) possuem limites rígidos; timestamps `createdAt` e `updatedAt` usam `request.time`.
5. **Prevenção de Campos Fantasmas:** Toda criação valida `keys().hasAll(...) && keys().hasOnly(...)` e toda atualização valida `affectedKeys().hasOnly(...)` + `isValid[Entity](incoming())`.
6. **Convites de Equipe:** Códigos aleatórios de alta entropia permitem apenas consulta direta, nunca listagem; só o proprietário pode criá-los, e o resgate verificado é atômico, de uso único, válido por até 7 dias e limitado aos papéis não proprietários.

## 2. Payloads "Dirty Dozen" (Testes de Rejeição Obrigatória)
1. **Shadow Field Injection (Haras):** Criar Haras incluindo campo não permitido `isSuperAdmin: true`.
2. **Owner Spoofing (Horse):** Criar cavalo definindo `ownerId` de outro usuário.
3. **ID Poisoning:** Tentar gravar documento em `/haras/id_com_espaco_ou_1kb.../horses/h1`.
4. **Unverified Email Write:** Usuário com `email_verified: false` tentando criar um cavalo.
5. **Cross-Tenant List Scraping:** Usuário B tentando `list` em `/haras/harasA/horses` sem pertencer a `sharedWithUids` ou `ownerId`.
6. **PII Leak (Users):** Usuário A tentando `get` em `/users/userB`.
7. **Immutable Owner Tampering:** Membro tentando alterar `ownerId` em `update` de `/haras/harasA`.
8. **Role Escalation:** Tratador tentando atualizar seu próprio papel em `/haras/harasA/members/tratadorUid` para `Proprietario`.
9. **Oversized String DoW:** Criar cavalo com `notes` de 5000 caracteres (> 1000).
10. **Array Overflow:** Criar Haras com `memberUids` contendo 30 elementos (> 25).
11. **Timestamp Forgery:** Criar registro financeiro com `createdAt` no passado em vez de `request.time`.
12. **Type Poisoning on Update:** Atualizar `salePrice` de um cavalo para string `"mil reais"` em vez de number.
13. **Invitation Enumeration:** Tentar `list` em `/teamInvites`.
14. **Invitation Ownership Spoofing:** Criar convite para um Haras que não pertence ao usuário.
15. **Invitation Replay:** Resgatar novamente um código já utilizado ou expirado.
16. **Untrusted Member Creation:** Criar um membro ativo sem um código válido associado ao mesmo Haras.
17. **Invitation Role Escalation:** Criar um convite com o papel `Proprietario`.
18. **Invalid Competition Judge Count:** Criar evento com `judgeCount` não inteiro ou fora do intervalo permitido.
19. **Cross-Haras Sharing:** Criar um registro com `sharedWithUids` contendo um UID ausente de `haras.memberUids`.
20. **Member Share Grant:** Membro comum tenta alterar `sharedWithUids` de cavalo para incluir terceiro.
21. **Removed Member Read:** Usuário removido tenta ler registro legado que ainda contém seu UID em `sharedWithUids`.
22. **Horse Profile Flag Type:** Criar ficha com `alive` ou `blocked` fora do tipo booleano.
23. **Atomic Member Revocation:** Recusar exclusão isolada do documento do membro e revogar acesso somente quando o UID também é removido do Haras na mesma transação.

## 3. Invariantes de Cloud Storage
1. Arquivos em `/haras/{harasId}/documents/{fileName}` só podem ser lidos pelo proprietário ou por um UID atualmente presente em `haras/{harasId}.memberUids`; criação também exige e-mail verificado.
2. Criações aceitam apenas PDF, JPEG, PNG ou WebP de até 5 MiB; atualizações e exclusões são negadas.

## 4. Casos de Emulator para Cloud Storage
1. Membro atual pode enviar e ler uma foto do cavalo, e enviar PDF na mesma pasta de documentos.
2. MIME não permitido e arquivo acima de 5 MiB são rejeitados.
3. Usuário não associado e usuário não autenticado não podem enviar nem ler arquivos do Haras.

## 5. Persistência local sem Cloud Storage
1. Fotos novas de cavalos são comprimidas e guardadas no IndexedDB do navegador, limitadas a 10 MiB de arquivo original e 1 MiB após compressão.
2. Fotos locais são associadas ao Haras e ao cavalo, não são enviadas ao Firebase nem sincronizadas com outros membros; falhas de quota devem ser informadas.
3. Anexos de documentos ficam desabilitados no modo conectado enquanto Cloud Storage não estiver configurado; no Modo Demonstração, o anexo é temporário e não sincroniza.
4. `storage.rules` permanece preparada e testada no Emulator, mas não publicada; nenhum bucket ou mudança de faturamento foi criado.
