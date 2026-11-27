# Especificação de Segurança Firestore (Security Spec)

## 1. Invariantes de Dados
1. **Isolamento Multi-Haras (Tenant Isolation):** Nenhum registro em `/haras/{harasId}/*` pode ser lido ou gravado por usuários que não sejam o proprietário (`ownerId`) nem membros ativos listados no Haras (`/haras/{harasId}`).
2. **Integridade de Identidade:** `ownerId` em um Haras ou subcoleção deve corresponder ao `ownerId` do Haras pai e nunca pode ser alterado após a criação (`incoming().ownerId == existing().ownerId`).
3. **Isolamento de PII:** Perfis de usuário em `/users/{userId}` contêm e-mail e dados pessoais e só podem ser acessados pelo próprio titular (`request.auth.uid == userId`).
4. **Limites Volumétricos e de Tipo:** Todos os IDs seguem `^[a-zA-Z0-9_\-]+$` com tamanho máximo de 128 caracteres; strings e arrays (`memberUids <= 25`, `sharedWithUids <= 25`, `awards <= 30`) possuem limites rígidos; timestamps `createdAt` e `updatedAt` usam `request.time`.
5. **Prevenção de Campos Fantasmas:** Toda criação valida `keys().hasAll(...) && keys().hasOnly(...)` e toda atualização valida `affectedKeys().hasOnly(...)` + `isValid[Entity](incoming())`.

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
